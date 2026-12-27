using System;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Shell;

namespace Ondarco {
  /// <summary>
  /// The window of the setup: the logo, whose outer arc fills as the program is copied, what is happening, and one button. Its
  /// drawing is in Window.xaml, and what it does to the computer in Installation.cs.
  /// </summary>
  sealed class SetupWindow {
    readonly Installation installation;
    readonly bool hidden;
    public readonly Window Window;
    readonly TextBlock label, title, text, beside;
    readonly Button go;
    readonly FrameworkElement words;
    readonly Path played;
    readonly RotateTransform turn;
    readonly double length;
    CancellationTokenSource stop;

    public SetupWindow(Installation installation, bool hidden) {
      this.installation = installation;
      this.hidden = hidden;
      using (var page = typeof(SetupWindow).Assembly.GetManifestResourceStream("Window.xaml")) Window = (Window)XamlReader.Load(page);
      label = Find<TextBlock>("Label"); title = Find<TextBlock>("Heading"); text = Find<TextBlock>("Told"); beside = Find<TextBlock>("Beside");
      go = Find<Button>("Go"); words = Find<FrameworkElement>("Words"); played = Find<Path>("Played");
      turn = (RotateTransform)Find<Path>("Inner").RenderTransform;
      // Measured in widths of the line, as WPF measures dashes: one as long as the arc, which slides out of it.
      length = Length(played.Data) / played.StrokeThickness;
      played.StrokeDashArray = new DoubleCollection { length, length + 2 };
      Window.TaskbarItemInfo = new TaskbarItemInfo();
      Window.SourceInitialized += (sender, args) => Dress();
      Window.Closing += (sender, args) => {
        // Closed while it copies, it stops and leaves the computer as it was; and the window goes once it has.
        if (stop == null) return;
        stop.Cancel();
        args.Cancel = true;
      };
      go.Click += (sender, args) => Install();
      Find<Button>("Leave").Click += (sender, args) => Window.Close();
      Welcome();
    }

    T Find<T>(string name) where T : class { return (T)Window.FindName(name); }

    static double Length(Geometry line) {
      const int steps = 500;
      var path = PathGeometry.CreateFromGeometry(line);
      double length = 0;
      Point from, to, slope;
      path.GetPointAtFractionLength(0, out from, out slope);
      for (int step = 1; step <= steps; step++, from = to) {
        path.GetPointAtFractionLength((double)step / steps, out to, out slope);
        length += (to - from).Length;
      }
      return length;
    }

    [DllImport("dwmapi")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);

    /// <summary>The round corners of Windows 11, and a dark edge. Windows 10 does not know them, and leaves it square.</summary>
    void Dress() {
      const int darkEdge = 20, corners = 33;
      IntPtr handle = new WindowInteropHelper(Window).Handle;
      int yes = 1, round = 2;
      DwmSetWindowAttribute(handle, darkEdge, ref yes, sizeof(int));
      DwmSetWindowAttribute(handle, corners, ref round, sizeof(int));
    }

    void Welcome() {
      string newer = installation.Newer;
      label.Text = "VERSIÓN " + Installation.Version;
      title.Text = "Ondarco";
      text.Text = newer != null ? "En este PC hay una versión más nueva, la " + newer + ". Tu biblioteca se queda como está."
        : installation.Exists ? "Ya está en este PC. Se pone al día, y tu biblioteca y tus ajustes se quedan como están."
        : "Tu música, en este PC. Se instala solo para tu usuario y se abre al iniciar sesión, algo que puedes cambiar en Ajustes.";
      go.Content = newer != null ? "Instalar la " + Installation.Version : installation.Exists ? "Actualizar" : "Instalar";
      beside.Text = installation.Exists ? "" : Installation.Megabytes(installation.Size);
    }

    async void Install() {
      stop = new CancellationTokenSource();
      bool first = !installation.Exists;
      Say(first ? "INSTALANDO" : "ACTUALIZANDO", "0\u00A0%", "Copiando el programa", null);
      Play(0, 420);
      Turn(true);
      Window.TaskbarItemInfo.ProgressState = TaskbarItemProgressState.Normal;
      Process opened = null;
      string reason = null;
      bool left = false;
      try {
        var asked = stop.Token;
        opened = await Task.Run(() => installation.Run(hidden, asked, (part, step) => Window.Dispatcher.BeginInvoke(new Action(() => Advance(part, step)))));
      } catch (OperationCanceledException) {
        left = true;
      } catch (Exception error) {
        reason = Installation.Reason(error);
      }
      stop = null;
      if (left) {
        Window.Close();
        return;
      }
      Turn(false);
      if (reason != null) {
        Window.TaskbarItemInfo.ProgressState = TaskbarItemProgressState.Error;
        Say("NO SE HA INSTALADO", "Vaya", reason, "Reintentar");
        return;
      }
      Window.TaskbarItemInfo.ProgressState = TaskbarItemProgressState.None;
      Say("VERSIÓN " + Installation.Version, "Listo", opened == null ? "Ondarco está en la carpeta que has pedido." : "Abriendo Ondarco", null);
      // It stays until the window of the app is there to take its place.
      for (var waited = Stopwatch.StartNew(); waited.ElapsedMilliseconds < 1200 || opened != null && !hidden && !Seen(opened) && waited.Elapsed.TotalSeconds < 20;) await Task.Delay(120);
      Window.Close();
    }

    static bool Seen(Process program) {
      program.Refresh();
      return program.HasExited || program.MainWindowHandle != IntPtr.Zero;
    }

    void Advance(double part, string step) {
      if (stop == null) return;
      title.Text = Math.Floor(part * 100) + "\u00A0%";
      text.Text = step;
      Window.TaskbarItemInfo.ProgressValue = part;
      Play(part, 260);
    }

    /// <summary>Fills the outer arc of the logo up to a part of it, from wherever it is.</summary>
    void Play(double part, int time) {
      played.BeginAnimation(Shape.StrokeDashOffsetProperty, new DoubleAnimation(length * (1 - part), TimeSpan.FromMilliseconds(time)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } });
    }

    /// <summary>The inner arc goes round while it works, and then settles where the logo has it.</summary>
    void Turn(bool on) {
      double from = turn.Angle % 360;
      turn.BeginAnimation(RotateTransform.AngleProperty, on
        ? new DoubleAnimation(from, from + 360, TimeSpan.FromSeconds(2.8)) { RepeatBehavior = RepeatBehavior.Forever }
        : new DoubleAnimation(from, 360, TimeSpan.FromMilliseconds(400 + (360 - from) * 1.6)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } });
    }

    /// <summary>What the window says changes at once, and comes in softly. Without a button there is nothing to press.</summary>
    void Say(string small, string large, string sentence, string button) {
      label.Text = small;
      title.Text = large;
      text.Text = sentence;
      beside.Text = "";
      go.Visibility = button == null ? Visibility.Hidden : Visibility.Visible;
      if (button != null) {
        go.Content = button;
        go.Focus();
      }
      var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
      words.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(260)) { EasingFunction = ease });
      words.RenderTransform.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(8, 0, TimeSpan.FromMilliseconds(320)) { EasingFunction = ease });
    }
  }

  static class Setup {
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr window);

    /// <summary>
    /// --silent installs without a window, and leaves with 1 if it could not. --hidden opens Ondarco by the clock, without its window.
    /// --unpack=folder only leaves the program there: nothing else of the computer changes.
    /// </summary>
    [STAThread]
    static int Main(string[] options) {
      const string unpack = "--unpack=";
      string other = options.Where(option => option.StartsWith(unpack)).Select(option => option.Substring(unpack.Length)).FirstOrDefault();
      bool hidden = options.Contains("--hidden");
      if (options.Contains("--silent")) {
        try {
          new Installation(other).Run(hidden, CancellationToken.None, (part, step) => { });
          return 0;
        } catch (Exception error) {
          Console.Error.WriteLine(Installation.Reason(error));
          return 1;
        }
      }
      bool alone;
      using (new Mutex(true, "Ondarco.Setup", out alone)) {
        if (!alone) {
          // It was opened twice: the one that is there comes to the front.
          foreach (var twin in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName)) SetForegroundWindow(twin.MainWindowHandle);
          return 0;
        }
        return new Application().Run(new SetupWindow(new Installation(other), hidden).Window);
      }
    }
  }
}
