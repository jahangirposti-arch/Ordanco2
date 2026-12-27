using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32;

namespace Ondarco {
  /// <summary>Something that went wrong, told as whoever installs has to read it.</summary>
  sealed class Trouble : Exception {
    public Trouble(string message, Exception cause = null) : base(message, cause) { }
  }

  /// <summary>
  /// Puts the program this file carries in a folder, or brings the one that is there up to date. It is what desktop/install.mjs does
  /// from the code: in %LOCALAPPDATA%\Programs\Ondarco, without asking for the administrator, and without touching the library, which
  /// is in %APPDATA%\Ondarco. The first time, the app puts its shortcuts and asks Windows to open it with the session (main/settle.js).
  /// </summary>
  sealed class Installation {
    const string uninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Ondarco";
    static readonly TimeSpan patience = TimeSpan.FromSeconds(15);
    public static readonly string Version = Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>().InformationalVersion;

    readonly string folder;
    // Whether it is the one of this computer, which Windows lists and which is opened when it is ready, or only the program in a folder.
    readonly bool own;
    public readonly long Size;

    public Installation(string other) {
      own = other == null;
      folder = own ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Ondarco") : Path.GetFullPath(other).TrimEnd('\\');
      using (var archive = Archive()) Size = archive.Entries.Sum(entry => entry.Length);
    }

    string Program { get { return Path.Combine(folder, "Ondarco.exe"); } }
    public bool Exists { get { return File.Exists(Program); } }

    /// <summary>The version that is installed, when it is newer than this one.</summary>
    public string Newer {
      get {
        if (!own || !Exists) return null;
        using (var key = Registry.CurrentUser.OpenSubKey(uninstallKey)) {
          var installed = key == null ? null : key.GetValue("DisplayVersion") as string;
          Version there, here;
          return System.Version.TryParse(installed, out there) && System.Version.TryParse(Version, out here) && there > here ? installed : null;
        }
      }
    }

    static ZipArchive Archive() {
      return new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("ondarco.zip"), ZipArchiveMode.Read);
    }

    /// <summary>
    /// Everything is unpacked beside what is installed, which goes on playing until it is ready and is only then closed and replaced.
    /// Whatever goes wrong before that leaves the computer as it was. Gives the program, if it is opened.
    /// </summary>
    public Process Run(bool hidden, CancellationToken stop, Action<double, string> tell) {
      if (Environment.OSVersion.Version.Major < 10) throw new Trouble("Ondarco necesita Windows 10 o uno posterior.");
      bool first = !Exists;
      if (!own && Directory.Exists(folder) && Directory.EnumerateFileSystemEntries(folder).Any() && first) throw new Trouble("Esa carpeta ya tiene otras cosas: " + folder);
      string fresh = folder + ".new";
      try {
        // The engine is large and changes little: with the same one, only the app inside is replaced.
        bool whole = first || Mark() != MarkOfThis();
        Unpack(fresh, whole, stop, part => tell(part * .97, "Copiando el programa"));
        stop.ThrowIfCancellationRequested();
        if (!first) {
          tell(.97, "Cerrando la que está abierta");
          CloseOpenOne();
        }
        tell(.98, "Últimos ajustes");
        if (whole) Replace(folder, fresh);
        else {
          Replace(Path.Combine(folder, "resources", "app"), Path.Combine(fresh, "resources", "app"));
          File.Copy(Path.Combine(fresh, "uninstall.ps1"), Path.Combine(folder, "uninstall.ps1"), true);
        }
      } finally {
        Forget(fresh);
      }
      if (own) Register();
      tell(1, "Últimos ajustes");
      return own ? Process.Start(new ProcessStartInfo(Program, (first ? "--fresh " : "") + (hidden ? "--hidden" : "")) { WorkingDirectory = folder, UseShellExecute = false }) : null;
    }

    string Mark() {
      string path = Path.Combine(folder, "engine.txt");
      return File.Exists(path) ? File.ReadAllText(path) : null;
    }

    static string MarkOfThis() {
      using (var archive = Archive())
      using (var reader = new StreamReader(archive.GetEntry("engine.txt").Open())) return reader.ReadToEnd();
    }

    static void Unpack(string to, bool whole, CancellationToken stop, Action<double> tell) {
      if (Directory.Exists(to)) Directory.Delete(to, true);
      using (var archive = Archive()) {
        // A folder is an entry without a name.
        List<ZipArchiveEntry> entries = archive.Entries.Where(entry => entry.Name.Length > 0 && (whole || entry.FullName.StartsWith("resources/app/") || entry.FullName == "uninstall.ps1")).ToList();
        long all = entries.Sum(entry => entry.Length), done = 0;
        double told = 0;
        CheckRoom(to, all);
        var buffer = new byte[1 << 20];
        foreach (var entry in entries) {
          string path = Path.Combine(to, entry.FullName.Replace('/', '\\'));
          Directory.CreateDirectory(Path.GetDirectoryName(path));
          using (var from = entry.Open())
          using (var file = File.Create(path)) {
            for (int read; (read = from.Read(buffer, 0, buffer.Length)) > 0;) {
              stop.ThrowIfCancellationRequested();
              file.Write(buffer, 0, read);
              done += read;
              if ((double)done / all < told + .004) continue;
              told = (double)done / all;
              tell(told);
            }
          }
        }
      }
    }

    static void CheckRoom(string to, long needed) {
      string root = Path.GetPathRoot(to);
      if (root.StartsWith(@"\\")) return;
      long missing = needed + (100L << 20) - new DriveInfo(root).AvailableFreeSpace;
      if (missing > 0) throw new Trouble("Faltan " + Megabytes(missing) + " libres en el disco " + root.TrimEnd('\\') + " para instalar Ondarco.");
    }

    public static string Megabytes(long bytes) { return Math.Ceiling(bytes / 1e6) + " MB"; }

    /// <summary>Asks the one that is open to close, with the song and the second it is at written down, and waits until it has.</summary>
    void CloseOpenOne() {
      if (!Running()) return;
      using (var asking = Process.Start(new ProcessStartInfo(Program, "--quit") { UseShellExecute = false })) asking.WaitForExit((int)patience.TotalMilliseconds);
      for (var waited = Stopwatch.StartNew(); Running(); Thread.Sleep(200)) {
        if (waited.Elapsed > patience) throw new Trouble("Ondarco sigue abierto. Ciérralo desde su icono junto al reloj y vuelve a intentarlo.");
      }
    }

    /// <summary>Windows does not let anybody write in a program that is running.</summary>
    bool Running() {
      try {
        using (new FileStream(Program, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) return false;
      } catch (IOException) {
        return true;
      }
    }

    /// <summary>One folder takes the place of another, which comes back if it cannot be.</summary>
    static void Replace(string place, string with) {
      string before = place + ".old";
      if (Directory.Exists(before)) Directory.Delete(before, true);
      bool was = Directory.Exists(place);
      if (was) Move(place, before);
      try {
        Move(with, place);
      } catch {
        if (was) Directory.Move(before, place);
        throw;
      }
      Forget(before);
    }

    /// <summary>What has just been written is still being looked at by the antivirus, and cannot be moved until it ends.</summary>
    static void Move(string from, string to) {
      Directory.CreateDirectory(Path.GetDirectoryName(to));
      for (var waited = Stopwatch.StartNew(); ; Thread.Sleep(200)) {
        try {
          Directory.Move(from, to);
          return;
        } catch (IOException error) {
          if (waited.Elapsed > patience) throw new Trouble("Otro programa está usando la carpeta de Ondarco. Ciérralo y vuelve a intentarlo.", error);
        }
      }
    }

    /// <summary>What is left over goes now, or the next time.</summary>
    static void Forget(string path) {
      try {
        if (Directory.Exists(path)) Directory.Delete(path, true);
      } catch (IOException) {
      } catch (UnauthorizedAccessException) {
      }
    }

    [DllImport("shell32")] static extern void SHChangeNotify(int what, uint how, IntPtr one, IntPtr other);

    /// <summary>Windows lists it with the programs that are installed, and can take it off from there.</summary>
    void Register() {
      using (var key = Registry.CurrentUser.CreateSubKey(uninstallKey)) {
        key.SetValue("DisplayName", "Ondarco");
        key.SetValue("DisplayVersion", Version);
        key.SetValue("DisplayIcon", Program);
        key.SetValue("Publisher", "Ondarco");
        key.SetValue("InstallLocation", folder);
        key.SetValue("UninstallString", "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + Path.Combine(folder, "uninstall.ps1") + "\"");
        key.SetValue("NoModify", 1);
        key.SetValue("NoRepair", 1);
        key.SetValue("EstimatedSize", (int)(Size / 1024));
      }
      // Windows keeps the pictures it has seen of a program, and would go on with the one from before.
      SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
    }

    /// <summary>Why it was not installed, in a sentence.</summary>
    public static string Reason(Exception error) {
      if (error is Trouble) return error.Message;
      if (error is UnauthorizedAccessException) return "Windows no deja escribir en la carpeta de Ondarco. Puede ser el antivirus.";
      // The disk filled up meanwhile.
      if (error is IOException && (error.HResult & 0xFFFF) == 112) return "El disco se ha quedado sin espacio.";
      if (error is InvalidDataException) return "El instalador está incompleto. Vuelve a copiarlo o a descargarlo.";
      return "Windows ha dicho: " + error.Message;
    }
  }
}
