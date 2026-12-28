# Ondarco

Ondarco es un reproductor para iOS, Android y Windows con Expo SDK 58. Busca y reproduce en YouTube Music, MusicBrainz y Audius, guarda la biblioteca en SQLite en el dispositivo y también admite archivos locales y radio en directo.

## Ejecutar el proyecto

El APK actual es [artifacts/android/Ondarco.apk](artifacts/android/Ondarco.apk): Android ARM64 (teléfonos) y x86_64 (emuladores) desde API 24, firmado con la clave de publicación propia de `credentials/android/` (fuera del repositorio; guarda una copia: sin ella no podrás actualizar la app instalada). Los APK `FolioFM-*` de esa carpeta son compilaciones antiguas.

Para generar el APK en Windows:

1. Instala CMake 3.31.6 en el SDK de Android (`sdkmanager "cmake;3.31.6"` o Android Studio → SDK Manager → SDK Tools). Su ninja admite rutas largas; el CMake 3.22.1 por defecto falla con «ninja: error: mkdir» en una carpeta como `Documents\Folio FM`. El plugin [plugins/withLongPathNativeBuild.js](plugins/withLongPathNativeBuild.js) lo selecciona y deja los objetos nativos en `C:\vcx`.
2. `npm run android:apk`. Sube la versión, genera el proyecto nativo, compila y firma con `credentials\build-apk.ps1`, y deja el APK en `artifacts/android/Ondarco-<versión>.apk`.

**Versión**: cada APK o IPA lleva la suya ([scripts/bump-version.mjs](scripts/bump-version.mjs)). El APK suma 1 al último número de [app.json](app.json) (1.0.4 → 1.0.5) y lo deja guardado: inclúyelo en tu siguiente commit. El IPA de GitHub suma el número de la compilación a la versión del repositorio. Para pasar a 1.1.0 o 2.0.0, escríbelo a mano en `app.json`.

Usa Node 22.15 o posterior compatible con Expo. Desde este directorio ejecuta `npm ci` y `npm start`. Con Expo Go del SDK correspondiente puedes probar el catálogo, la biblioteca y el reproductor. Para probar servicios multimedia y módulos nativos de la app, compila con `npx expo run:android` o `npx expo run:ios` en un equipo con el SDK de Android o con macOS y Xcode, respectivamente. Sin Mac, GitHub Actions compila un IPA sin firmar para instalarlo en el iPhone con Sideloadly y un Apple ID gratuito: consulta [IOS_BUILD.md](IOS_BUILD.md).

Antes de compilar, `npm run lint`, `npm run typecheck` y `npm test` comprueban el código. El workflow [Checks](.github/workflows/checks.yml) los ejecuta en GitHub en cada push, junto con `npx expo install --check`.

## Ondarco en Windows

Tiene todo lo de la app del móvil y la misma biblioteca, con un diseño y unas funciones propias para ratón, teclado y pantallas anchas ([desktop/](desktop/), con Electron). Necesita las dependencias del proyecto (`npm ci`) y las suyas:

1. `cd desktop` y `npm install`. Descarga Electron (unos 160 MB).
2. `npm run install-app`. Prepara la app, la instala en `%LOCALAPPDATA%\Programs\Ondarco` sin pedir permisos de administrador y la abre. Repite este paso para actualizarla después de cambiar el código.

Para otro ordenador, o para tener la app en un solo archivo, `npm run setup` prepara el instalador en `desktop/dist/Ondarco-Setup-<versión>.exe` (unos 190 MB). Funciona en Windows 10 y 11 de 64 bits sin Node ni este código, no pide permisos de administrador y, si Ondarco ya está, lo pone al día sin tocar la biblioteca. Se hace con el compilador de .NET que trae Windows, así que no descarga nada. Como no está firmado, Windows puede avisar la primera vez que se abre un instalador llegado de otro equipo: **Más información → Ejecutar de todas formas**. La biblioteca no va dentro: se pasa con **Ajustes → Almacenamiento → Exportar mis datos**. Es demasiado grande para GitHub, y git no lo tiene en cuenta. Con `--silent` instala sin ventana.

La primera vez crea accesos directos en el escritorio y en el menú Inicio, hace que Windows la abra al iniciar sesión, oculta junto al reloj, y se queda con los enlaces `ondarco://`.

- **Minimizar o cerrar la ventana no para la música**: la app deja la barra de tareas y sigue junto al reloj. Desde su icono se abre, se maneja o se cierra del todo (**Salir**). En **Ajustes → Windows** se elige si al cerrar la ventana sigue ahí o se cierra, y si se abre con el equipo.
- **Ventana**: a la izquierda, las páginas de la app y tu biblioteca entera, con sus carpetas y un borde que se estira o se pliega con `Ctrl + B`. A la derecha, **Ahora suena** con la cola o la letra, y al pie un reproductor compacto que solo enseña lo que ese panel no tiene ya. Atrás y adelante están arriba, como en un navegador, para todas las páginas. En una ventana estrecha se ve como en un móvil.
- **Playlists, álbumes y artistas** se ven como en el móvil: su imagen llena la cabecera y se funde con una página de su mismo color.
- **Buscar o dar una orden** (`Ctrl + K` o el campo de arriba, el único de la ventana): encuentra canciones, playlists y ajustes, e `Intro` abre todos los resultados del catálogo. Los ánimos, los géneros y la radio están en **Explorar**. También hace lo que le escribas: «volumen 40», «parar la música en 30 minutos», «nueva playlist».
- **Elegir y arrastrar canciones**: con `Ctrl`, `Mayús` y las flechas, como los archivos. Se arrastran a una playlist, a **Biblioteca** para guardarlas en favoritos o a la cola, y dentro de una playlist para ordenarla. Las listas se ordenan pulsando sus columnas.
- **Soltar cosas en la ventana**: música, carpetas enteras, listas (`.m3u`, `.csv`, `.txt`), una imagen para la portada de una playlist, un enlace o la foto de un código QR. También se pueden pegar con `Ctrl + V`.
- **Disco flotante** (`Ctrl + Mayús + D`): un reproductor redondo y pequeño que se queda por encima de los demás programas. Se arrastra a cualquier sitio; el anillo de fuera es la canción y el de dentro, el volumen. Con doble clic vuelve la ventana y con clic derecho salen sus opciones.
- **Modo sala** (`Ctrl + Mayús + S`): lo que suena a pantalla completa, para leerlo desde lejos. Es el modo coche del móvil, para el PC.
- **Tu resumen** (en **Perfil**): tu año a ventana completa, en capítulos que se pasan con la rueda, las flechas o sus nombres. Las canciones suenan sin salir de él, y el último capítulo es una imagen para copiar en un chat o guardar.
- **Salida de audio**: Ondarco puede sonar por unos altavoces o auriculares distintos de los que usa Windows. Está en **Ajustes → Reproducción** y junto al volumen. Los vídeos de YouTube suenan siempre por la de Windows.
- **Portadas animadas**: la que suena y la que tiene el ratón encima se mueven, y la primera sigue los graves de la canción. Se quitan en **Ajustes → Apariencia**. Las animaciones dependen de **Ajustes → Accesibilidad**, aunque Windows tenga las suyas desactivadas.
- **Ratón y teclado**: **Ajustes → Ratón y teclado** dice qué hacen el clic y la rueda en una canción, y tiene la lista de atajos, que también sale con `F1`. Las teclas multimedia y los botones de la barra de tareas también funcionan.
- **La misma música que en el móvil**: **Ajustes → Sincronizar con el móvil** enseña un código QR y el móvil lo lee en **Ajustes → Sincronizar con el PC**. Está contado en [Sincronizar el móvil y el PC](#sincronizar-el-móvil-y-el-pc).
- **Desinstalar**: desde **Configuración → Aplicaciones** de Windows. La biblioteca se conserva en `%APPDATA%\Ondarco`.

El **visualizador** funciona aquí también con las canciones de YouTube.

Para probar cambios sin instalar: `npm run build` y `npm start` desde `desktop`. Con `npm start -- --data=C:\ruta` usa otra biblioteca.

## Estructura del proyecto

| Carpeta | Contenido |
| --- | --- |
| `src/app/` | Entrada de Expo, navegación y coordinación de la app |
| `src/screens/` | Inicio, búsqueda, biblioteca, perfil y fichas de catálogo |
| `src/components/` y `src/theme/` | Controles, carátulas, gestos y animaciones reutilizables. `theme/tokens.js` define colores, tipografía, espaciado, radios y movimiento |
| `src/catalog/` | Consultas y paginación, catálogo incluido e integraciones en `providers/` |
| `src/library/` | Favoritos, playlists, archivos locales, historial y recomendaciones |
| `src/playback/` | Motor de audio, cola, reproductor y minirreproductor |
| `src/desk/` | Lo que solo tiene la app de Windows: biblioteca lateral, panel, órdenes, selección y arrastre de canciones, disco flotante y salida de audio |
| `src/sync/` | La misma biblioteca en el móvil y en el PC. La parte del PC que espera al móvil está en `desktop/main/sync.js` |
| `assets/` | Audio, portadas e identidad de la app |
| `src/services/` | Clientes de MusicBrainz y YouTube (sin clave), identificación de grabaciones |
| `desktop/` | Versión para Windows: `main/` es el proceso de Electron (ventana, archivos, base de datos y red) y `bridge/` sustituye a los módulos nativos ([metro.config.js](metro.config.js)). Un archivo `x.web.js` sustituye a `x.js` solo en Windows |
| `modules/`, `tests/`, `docs/` y `artifacts/android/` | Módulos nativos, pruebas, documentación y APK archivados |

## Escuchar y organizar música

- **Navegación**: cada pestaña conserva su propia pila de pantallas, su posición de desplazamiento y su estado al cambiar de pestaña. Volver a tocar la pestaña activa regresa a su primera pantalla. Las fichas se cierran deslizando desde el borde izquierdo o con el botón Atrás de Android.
- **Inicio**, como el de Spotify e igual en iOS y Android, hecho solo con YouTube Music: chips de ánimo (Todo, Relax, Fiesta, Energía, Entrenamiento, Concentración, Dormir…) que cambian el contenido, **Tu onda** (un botón que pone música hecha con lo que escuchas y guardas, en tres modos: equilibrada, solo lo tuyo o por descubrir; [src/library/wave.js](src/library/wave.js)), continuar por donde ibas, accesos directos a lo que guardas y escuchas, canciones parecidas a la última, las estanterías de la portada de YouTube Music (selecciones rápidas en una rejilla que se desliza, canciones en tendencia), **Radios de tus artistas**, tus artistas, «Porque escuchaste…», novedades de tus artistas, **nuevos lanzamientos**, **listas de éxitos** (playlists y artistas del momento), **ánimos y géneros** (cada uno abre sus playlists), artistas parecidos y lo que escuchaste. La portada de lo que escuchas ilumina la parte superior ([src/library/useYouTubeMusicFeed.js](src/library/useYouTubeMusicFeed.js), [src/components/MusicShelves.js](src/components/MusicShelves.js)).
- **Buscar** consulta **YouTube Music** al escribir y confirmar canciones, álbumes o artistas, incluso al repetir una búsqueda. Sus álbumes abren su lista de canciones y sus artistas tienen **Popular**, **Discografía** y **Similares**. Cada canción suena directamente con su audio de YouTube, sin clave ni cuota, y se guarda en favoritos, playlists e historial como las de cualquier otro catálogo ([src/services/youtubeMusic.js](src/services/youtubeMusic.js)). Es la API web no oficial de YouTube Music: uso personal. Cada consulta muestra su propio estado de carga, error o resultados vacíos. Los filtros permiten cambiar a MusicBrainz, Audius o los archivos del dispositivo. Playlists y Radio conservan sus búsquedas especializadas.
- **Biblioteca** reúne playlists, favoritos, álbumes, artistas seguidos, historial y archivos en una lista virtualizada, con vista en cuadrícula o lista. Se ordena por lo último añadido, alfabéticamente o, en canciones y archivos, por **Más escuchadas**, según tu historial. Las preferencias se guardan. En **Archivos → Añadir archivos de audio** puedes importar FLAC, WAV, MP3, AAC o M4A. Ondarco lee el título, artista y carátula ID3 cuando están incrustados en un MP3 o AAC. Para borrar un archivo importado, abre sus opciones y elige **Eliminar del dispositivo**; **Perfil → Almacenamiento → Eliminar archivos importados** los borra todos. El archivo desaparece también de favoritos, playlists, historial y cola. Las canciones incluidas en la app no se pueden borrar.
- **Radio en directo**: la pestaña **Radio** de Buscar y la sección de Inicio muestran las emisoras más escuchadas de tu país, por géneros o por nombre. Son emisiones con licencia propia del directorio abierto [Radio Browser](https://www.radio-browser.info/). Ondarco solo lista emisoras con señal HTTPS verificada y web pública, y pide la dirección actual de la emisión cada vez que empieza a sonar. Las emisoras se pueden guardar en favoritos y playlists. En el reproductor, la barra de tiempo se sustituye por **En directo**.
- **Funciones de Spotify y Apple Music**:
  - **Hecho para ti** en Inicio: **Daylist** (cambia con la hora del día: un ánimo de YouTube Music mezclado con tu radio), **Descubrimiento semanal** (canciones que no has escuchado de artistas parecidos a los tuyos; cambia cada lunes) y **Radar de novedades** (lo último de los artistas que sigues y escuchas; cambia cada viernes). Se guardan en el dispositivo para que cada una sea la misma durante su periodo ([src/library/useAutoPlaylists.js](src/library/useAutoPlaylists.js)).
  - **Tu resumen** en Perfil: tu año a pantalla completa, en cinco capítulos que siguen al dedo, cada uno con los colores de su portada: las portadas del año en movimiento, tu tiempo con un gráfico (toca una barra para ver su mes o su día), tus artistas, tus canciones, que suenan sin salir de él, y una imagen para compartir. Lo que dicen los capítulos es lo mismo en el móvil y en el PC ([src/screens/RecapPages.js](src/screens/RecapPages.js)).
  - **Normalizar volumen** (Ajustes → Reproducción): baja las canciones que suenan más fuerte que el resto según el volumen que YouTube mide de cada una.
  - **Siguiente canción precargada**: unos 30 segundos antes del final, la siguiente de la cola se resuelve y se carga en pausa en un segundo reproductor, así que empieza al instante (al acabar o al pulsar Siguiente).
  - **Fundido entre canciones** de 3 a 12 segundos: la siguiente, ya cargada, sube en su reproductor mientras la que acaba sigue sonando en el suyo y baja; después los dos reproductores intercambian papeles.
  - **Sonido** (icono de ajustes bajo los controles del reproductor): **velocidad** de 0,5× a 2× sin cambiar el tono, fundido entre canciones y normalización del volumen. La velocidad vale para toda la cola y vuelve a 1× al cerrar la app; el fundido, la letra sincronizada y las estadísticas la tienen en cuenta. Las emisiones en directo y el reproductor de vídeo suenan siempre a su velocidad.
  - **Visualizador** (en **Sonido**, solo en iOS): barras, onda o círculo, movidos por el análisis real del audio que suena ([src/playback/spectrum.js](src/playback/spectrum.js)). Solo analiza mientras se ve y la música suena. Con Reducir movimiento no se muestra.
  - **Siguiente y anterior** en la pantalla de bloqueo, la notificación, los auriculares y el coche, con un parche de Expo Audio ([patches/expo-audio+58.0.12.patch](patches/expo-audio+58.0.12.patch)) que se aplica solo con `npm install`. «Anterior» reinicia la canción después de sus tres primeros segundos.
  - **Importar playlists** (Biblioteca → botón de descarga): pega un enlace de YouTube Music, YouTube o Spotify. Las de Spotify se leen de su página pública y cada canción se busca en YouTube Music con el mismo título, artista y duración ([src/services/playlistImport.js](src/services/playlistImport.js)).
  - **Guardar la cola como playlist**, **aleatorio inteligente** (botón del rayo en una playlist: tus canciones con una recomendación cada tres), **fijar arriba** en Biblioteca (mantén pulsada una playlist, un álbum o un artista) y **filtros por artista** en Favoritos.
  - **Copia de la biblioteca** (Ajustes → Cuenta → Tus datos): guarda en un archivo favoritos, playlists, álbumes, artistas, historial, estadísticas y ajustes, con los datos de cada canción, para restaurarlos al reinstalar o en otro dispositivo. En Android eliges la carpeta; en iPhone se abre el menú de compartir («Guardar en Archivos»). Guardarla y restaurarla no se conecta a nada, así que no gasta peticiones. Lleva también las portadas de las playlists y tu foto; la música importada se queda en el móvil ([src/library/libraryBackup.js](src/library/libraryBackup.js)).
- **Biblioteca de YouTube Music**: guarda álbumes y playlists de YouTube Music con el botón ⊕ de su ficha y sigue a sus artistas con **Seguir**; aparecen en Biblioteca (las playlists guardadas junto a las tuyas) y se conservan sin conexión. La ficha de artista tiene **Radio del artista**, y las opciones de cada canción, **Ir a la radio de la canción** e **Ir al álbum**. El reproductor muestra la **Letra** de YouTube Music (LyricFind) cuando existe.
- **Playlists** admiten nombre y descripción, portada elegida del dispositivo, generada con las carátulas o **diseñada en la app** (al crear la playlist, donde se ve antes de guardarla, o en su menú → **Diseñar portada**: quince estilos que se ven en pequeño con tus palabras y colores (carátulas, foto, reflejo, arco, aura, póster, vinilo, onda, arcos, formas, puntos, ilustración, degradado, icono y bloques), colores propios o de sus carátulas, la carátula que sale, icono, título y subtítulo, veintiuna letras en iPhone y doce en Android ([src/library/coverFaces.js](src/library/coverFaces.js)), con **Sorpréndeme** y **Otro dibujo**; se guarda como imagen, [src/library/CoverDesigner.js](src/library/CoverDesigner.js) y [src/library/CoverArt.js](src/library/CoverArt.js)), reproducción normal y aleatoria, **Ordenar canciones** arrastrando el asa, duplicar, añadir todo a la cola, compartir la lista de canciones con sus enlaces y eliminar.
- **Álbumes, artistas y mezclas** abren una ficha con portada, año, número de canciones y duración cuando el catálogo los ofrece, reproducción normal y aleatoria, añadir a la cola, guardar o seguir y compartir. Los artistas de Audius incluyen Popular, Discografía, Similares e Información.
- **Reproductor** se abre tocando o deslizando el minirreproductor hacia arriba. Deslizar el minirreproductor o la carátula hacia los lados cambia de canción. El fondo toma los colores de la portada desenfocada y la carátula se reduce al pausar. Incluye tiempo transcurrido y restante, **Aleatorio**, **Repetir todo** y **Repetir una**, favoritos, cola, información de la grabación, salida de audio, la fuente y el formato que suenan, y **Sonido**, la **Letra** (sincronizada línea a línea cuando existe, o el texto sin sincronizar) y el **Temporizador** (de 5 minutos a 1 hora y media, o al terminar la canción), que baja el volumen poco a poco antes de detener la música. La repetición se elige para la sesión y no se restaura al volver a abrir la app. **Cola** permite reordenar arrastrando, quitar canciones y vaciar lo que queda. Cuando quedan menos de dos canciones, **Recomendaciones en la cola** añade canciones marcadas como **Recomendada**: la radio de YouTube Music de la canción que suena (o de la misma canción encontrada en YouTube Music) y, si no responde, los éxitos del artista alternados con los de artistas parecidos que elige [Deezer](https://developers.deezer.com/api), confirmados en MusicBrainz (mismo título, un artista del crédito y duración compatible). **Añadir canciones parecidas** pide más. Se desactiva en **Ajustes → Reproducción**.
- **Opciones de canción**: mantén pulsada una canción o toca sus tres puntos para reproducirla a continuación, añadirla a la cola, a favoritos o a una playlist, ir al artista, compartirla, ver la información de la grabación, quitarla del historial, dejar de recibirla en recomendaciones (**No recomendar esta canción**) o, si es un archivo importado, eliminarla del dispositivo. La hoja se desplaza cuando las opciones no caben en la pantalla.
- **Cola por secciones**: **Siguiente en tu cola** (lo que añadiste tú, que suena antes que el resto), **Después** (lo que sigue de la playlist o el álbum) y **Recomendadas**. Cada sección se reordena por su cuenta, y Aleatorio solo mezcla «Después» ([src/playback/playbackQueue.js](src/playback/playbackQueue.js)).
- **Letra a pantalla completa**: en **Letra**, el botón de ampliar muestra la línea que suena grande en el centro, con la anterior y las dos siguientes. Si el archivo de LRCLIB trae el tiempo de cada palabra, las palabras se iluminan según suenan; si no, se ilumina la línea entera. La pantalla no se apaga mientras está abierta.
- **Modo coche**: el botón del coche del reproductor abre botones enormes para anterior, reproducir/pausa, siguiente y favoritos, con la pantalla siempre encendida ([src/playback/DriveMode.js](src/playback/DriveMode.js)).
- **Seguir donde lo dejaste**: las canciones de más de 20 minutos (mezclas, sesiones) vuelven al punto en que se quedaron si no se terminaron, con **Desde el principio** en el aviso ([src/playback/resumePoint.js](src/playback/resumePoint.js)).
- **Carpetas de playlists**: el botón de carpeta de Biblioteca → Playlists crea una; **Mover a una carpeta** en el menú de una playlist la guarda dentro. La carpeta reproduce todas sus canciones y se puede renombrar o eliminar (sus playlists se conservan). Las carpetas entran en las copias de seguridad.
- **Repetidas**: al añadir varias canciones se avisa de las que ya están en la playlist y no se duplican; **Quitar canciones repetidas** en el menú de la playlist las limpia, con Deshacer.
- **Bienvenida**: la primera vez, con la biblioteca vacía, pide un nombre (opcional), explica lo básico y ofrece buscar, añadir archivos o restaurar una copia ([src/screens/WelcomeScreen.js](src/screens/WelcomeScreen.js)).
- **Sin conexión**: Biblioteca lo avisa, las canciones que necesitan internet se atenúan y **Solo disponibles** deja las que suenan ([src/library/offline.js](src/library/offline.js)).
- **Errores**: si una pantalla falla, se sustituye por un aviso para reintentar, volver o compartir los detalles; el resto de la app sigue ([src/app/ErrorBoundary.js](src/app/ErrorBoundary.js)).
- **Buscar en tu biblioteca**: Canciones y Archivos tienen su propio buscador a partir de 6 canciones, como las playlists.
- **Historial por días**: Perfil → **Historial** agrupa lo escuchado en Hoy, Ayer, los días de la semana y fechas anteriores, con el tiempo de música de cada día. Cada canción aparece el último día que sonó.
- **Ampliar playlist**: al final de cada playlist tuya, **Canciones recomendadas** según las que tiene, para añadirlas con un toque; **Otras** pide más ([src/library/PlaylistSuggestions.js](src/library/PlaylistSuggestions.js)).
- **Tarjeta para compartir**: en las opciones de canción, **Compartir como imagen** crea una imagen de tamaño de historia con la portada, el título y los colores de la portada ([src/playback/SongCard.js](src/playback/SongCard.js)).
- **Calidad de audio** identifica los FLAC y WAV sin pérdida importados. El reproductor muestra **Sin pérdida** cuando carga ese formato. Puedes cambiar la calidad preferida en Perfil.
- **Liquid Glass**: en iOS 26 o posterior, la barra de pestañas, el minirreproductor, los botones redondos y los controles del reproductor usan el Liquid Glass real de Apple (refracción, brillos que siguen al movimiento, respuesta al tacto y materialización). En Android y en iOS anterior, una imitación con el mismo diseño y movimiento: desenfoque en vivo del contenido de detrás, velo translúcido, brillo especular en el borde superior y reflejo de lente en el inferior, y el cristal se hincha y brilla al pulsarlo. La pestaña abierta tiene encima una lente de cristal ([src/app/TabLens.js](src/app/TabLens.js)), en iOS 26 del propio sistema: al cambiar de pestaña se levanta de la barra, se estira hasta la otra como una gota y se posa, y enciende y agranda el icono por el que pasa. También se puede **arrastrar**, con vibración al pasar por cada una. Hay **un solo dock** para toda la app, el mismo en iOS y en Android ([src/app/FoldingDock.js](src/app/FoldingDock.js)). Al desplazarte hacia abajo la barra se recoge: el icono abierto absorbe a los demás y el minirreproductor baja a su lado, más pequeño, con un ligero rebote; al subir, o al tocar la pestaña abierta, vuelve entero, sin tener que llegar arriba del todo. Funciona en las cuatro pestañas y en las páginas que se abren desde ellas. Al entrar en Buscar, la barra se cierra en la pestaña de la que vienes y el círculo de la lupa se abre en el campo de búsqueda, con la misma lupa. El minirreproductor aparece saliendo de la barra. En iPhone las pantallas siguen siendo pestañas nativas, con la barra del sistema oculta ([src/app/NativeTabs.js](src/app/NativeTabs.js)). En horizontal y con letra muy grande el dock ocupa su propio sitio y no se recoge. Con Reducir transparencia o Aumentar contraste todas las superficies son opacas; con Reducir movimiento la lente no se arrastra ni se estira. En iPad, las ventanas amplias usan una barra lateral.
- **Diseño «Night studio»**: fondo negro tinta, texto casi blanco y un solo acento rojo coral para lo que actúa o suena. El resto del color lo pone la música: la portada de lo que escuchas, desenfocada, ilumina la parte superior de Inicio, Buscar, Biblioteca y Perfil, y el fondo del reproductor. Los títulos usan Bricolage Grotesque (SIL OFL); listas y controles, la tipografía del sistema. Se define en [src/theme/tokens.js](src/theme/tokens.js) y [src/components/AmbientLight.js](src/components/AmbientLight.js).
- **Logo** coral sobre negro tinta (y rojo coral sobre blanco en la variante clara) con variantes clara, oscura y tintada en iOS e icono adaptable en Android. El icono del sistema se actualiza al compilar e instalar la app.
- **Apariencia** se puede cambiar entre claro y oscuro con el botón de sol o luna de la cabecera. En **Perfil → Apariencia** puedes elegir Sistema, Claro, Oscuro o AMOLED. La elección se guarda en el dispositivo.
- **Pantalla completa**: el contenido y la luz de la portada llegan bajo la barra de estado y la barra de navegación; cada pantalla empieza debajo del reloj, un fundido mantiene legible la barra de estado y el dock se aparta del indicador de inicio.
- **Abrir y cerrar «En reproducción»**: la página sale del minirreproductor como una tarjeta y vuelve a él ([src/playback/PlayerSheet.js](src/playback/PlayerSheet.js)). Se cierra deslizando hacia abajo desde cualquier parte, con la barra de arriba como asa (tocarla también cierra): la tarjeta sigue al dedo con la app detrás y, al soltarla, conserva su velocidad mientras la portada vuela a la del minirreproductor. Si no se llega lejos ni rápido, vuelve a su sitio. Con **Reducir movimiento** se desvanece.
- **Portada animada**: mientras suena la música, una cámara lenta se acerca, se desplaza y gira sobre la portada, con un recorrido propio para cada canción, y una luz suave la cruza; la portada enmarcada se inclina además en perspectiva y la de la canción siguiente entra desenfocada y se enfoca ([src/playback/coverMotion.js](src/playback/coverMotion.js)). No sigue al sonido ni lo aparenta. Al pausar vuelve a su sitio, y con **Reducir movimiento** no se mueve.
- **Movimiento**: las animaciones usan transformaciones y opacidad en el hilo de interfaz. Con Reducir movimiento del sistema, o con **Perfil → Accesibilidad → Reducir movimiento**, los deslizamientos y escalados se sustituyen por fundidos.
- **Perfil**, iluminado por tu canción más escuchada: tu foto dentro de un aro de rayos, uno por cada uno de los últimos 60 días, 52 semanas o 12 meses, tan largo como lo que escuchaste entonces (toca un rayo, o deja el dedo sobre ellos y dales la vuelta, para ver cuánto fue; en el PC, pasa el puntero), con tu nombre, tu tiempo de escucha, tus reproducciones y tus artistas, **Tu resumen** y **Compartir**. Debajo, **tus artistas** más escuchados con sus fotos, y tus canciones, álbumes y géneros. En el móvil acaba con las puertas a tus playlists, favoritas, artistas seguidos e historial, y el botón de arriba abre **Ajustes**. En el PC el aro va en el centro, el resumen es la portada de tu canción más escuchada, y los artistas son una fila que se abre bajo el puntero. Las emisoras de radio suman tiempo de escucha pero no cuentan como canciones ni artistas. Está en [src/screens/ProfileScreen.js](src/screens/ProfileScreen.js), [src/components/ListeningHalo.js](src/components/ListeningHalo.js) y [src/components/ArtistWall.js](src/components/ArtistWall.js).
- **Ajustes** tiene un apartado para cada tema, que se abre en su propia pantalla:
  - **Cuenta y perfil**: nombre, foto de perfil elegida del dispositivo y exportación de tus datos.
  - **Apariencia**: Sistema, Claro, Oscuro o AMOLED, y fondo del reproductor según la portada.
  - **Reproducción**: reproducción automática, reanudar la cola al abrir la app y mostrar u ocultar canciones no disponibles.
  - **Calidad de audio y datos**: calidad para Wi‑Fi y para datos móviles por separado, y **Ahorro de datos** (calidad estándar, portadas pequeñas y sin precarga con datos móviles).
  - **Biblioteca**: secciones visibles, vista en cuadrícula o lista y orden.
  - **Privacidad**: **Sesión privada** durante seis horas, guardar historial, canciones ocultas de las recomendaciones, borrado del historial de búsqueda y de escucha, y **Borrar todos mis datos**, que deja la app como recién instalada.
  - **Accesibilidad**: reducir movimiento y vibración.
  - **Sincronizar con el PC** (o con el móvil, en Windows): la misma biblioteca en los dos, con un código QR.
  - **Almacenamiento**: espacio usado, eliminar archivos importados y vaciar las cachés.
  - **Fuentes de música** y **Acerca de**: estado de cada catálogo, versión, créditos y enlaces legales.

## Sincronizar el móvil y el PC

Tiene lo mismo en los dos: playlists con su orden y su portada, carpetas, favoritos, álbumes y artistas guardados, archivos de música importados, historial, estadísticas, nombre y foto. Los ajustes son de cada dispositivo.

1. En el PC, **Ajustes → Sincronizar con el móvil**. Si Windows pregunta por la red, pulsa **Permitir**.
2. En el móvil, en la misma Wi‑Fi, **Ajustes → Sincronizar con el PC → Escanear el código**. iOS pide permiso para la cámara y para la red local.

La primera vez se junta lo que hay en los dos y no se borra nada; dos playlists con el mismo nombre y casi las mismas canciones quedan en una. Después, cada cambio pasa al otro en unos segundos mientras Ondarco esté abierta en los dos (en el PC basta con que esté junto al reloj), también lo que se borra. Lo que se hizo por separado se une al volver a verse.

- **Sin internet ni servidores**: el PC espera en el puerto 47613 y solo mientras se ve el código o hay un móvil enlazado. Cada mensaje va cifrado con AES‑256‑GCM con una clave que solo viaja en el código, así que otro aparato de la misma red no puede leerlos ni entrar. **Dejar de sincronizar** en el PC cambia la clave.
- **Cómo se une**: el móvil guarda lo que los dos tenían la última vez y lo compara con lo que tiene cada uno ([src/sync/merge.js](src/sync/merge.js)). Si se corta a mitad, la siguiente vez sigue desde ahí, también con un archivo a medias ([src/sync/exchange.js](src/sync/exchange.js)).
- **Redes de invitados**: muchas no dejan que los aparatos se vean entre sí, y ahí no funciona.
- El móvil solo sincroniza con la app delante: iOS no deja hacerlo en segundo plano.

## Catálogo y privacidad

| Fuente en Buscar | Qué se puede escuchar |
| --- | --- |
| YouTube Music | Canciones, álbumes, artistas y playlists, con su audio en AAC. Es la fuente principal. |
| MusicBrainz | Fichas de grabaciones, álbumes y artistas; cada grabación suena con la misma canción encontrada en YouTube. |
| Audius | Canciones y novedades que sus artistas habilitan para streaming público. Audius ofrece MP3 de hasta 320 kb/s. [Calidad de Audius](https://help.audius.co/product/supported-files) |
| Radio | Emisoras de radio en directo con su propia licencia de emisión, desde el directorio abierto Radio Browser. Solo señales HTTPS verificadas de emisoras con web pública. [Radio Browser](https://api.radio-browser.info/) |

Wikimedia Commons (Clásica), Jamendo e iTunes ya no forman parte de la app. Las canciones que guardaste de esos catálogos aparecen como **Catálogo retirado**.

Ondarco excluye de los catálogos los remixes, ediciones y avances identificados por los metadatos. En Audius consulta en paralelo los datos y el acceso de la pista, prepara los datos de la siguiente cuando se acerca el final y abre el audio completo firmado cuando la API lo ofrece. El servicio de streaming habitual queda disponible como respaldo. Las portadas y los metadatos de Audius se consultan para la sesión. La biblioteca conserva los identificadores guardados, el orden de las playlists, la posición y los eventos de escucha. [API de Audius](https://docs.audius.co/api/)


### MusicBrainz y Cover Art Archive

MusicBrainz funciona sin clave. Buscar consulta su servicio de nuevo para cada búsqueda de usuario. Las fichas de grabaciones, artistas y álbumes incluyen sus MBID, créditos y portadas. Las portadas del reproductor y de las fichas usan variantes de hasta 1200 px cuando están disponibles. Las consultas comparten una cola y respetan los límites del servicio. [Cover Art Archive](https://musicbrainz.org/doc/Cover_Art_Archive/API)

MusicBrainz pide que el User-Agent identifique la app y, si es posible, incluya un contacto. Ondarco envía `Velason/<versión> ( fm.folio.listener )`. Para añadir un correo o una URL HTTPS pública del mantenedor, define `EXPO_PUBLIC_MUSICBRAINZ_CONTACT` antes de iniciar Metro o compilar. [API de MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API) · [Límites de la API](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)

### Configurar la reproducción de YouTube

No hace falta ninguna clave ni hay cuota diaria: todo sale de **YouTube Music** a través de su API interna, como su web: la búsqueda, el catálogo y el audio de cada canción. Las grabaciones de **MusicBrainz** y las recomendaciones de otros catálogos se buscan en YouTube Music entre sus **canciones y sus vídeos a la vez**. Primero va la canción con el mismo título, un artista del crédito y una duración compatible (±10 s), que es el audio oficial. Después, los vídeos y canciones que pasan las mismas comprobaciones de título, crédito, duración y edición. Si no hay ninguno, repite la búsqueda solo con el título, para dar con canciones acreditadas de otra forma ([src/services/youtubeMusic.js](src/services/youtubeMusic.js)). Sin cuota, el único freno es el de YouTube si recibe muchísimas consultas seguidas: entonces la app avisa de que YouTube Music está limitando las consultas.

Para pedir a YouTube lo mínimo ([src/services/youtubeAudio.js](src/services/youtubeAudio.js)):
- **Un cliente cada vez**: se pregunta primero a VISIONOS; ANDROID_VR e IOS solo si el anterior falla o tarda más de 1,5 s, y el primero que responde bien es el que suena.
- **Enlaces guardados**, también entre aperturas de la app: el enlace de cada canción se reutiliza hasta poco antes de que caduque (unas 6 horas). Si se comprobó en la última media hora en la misma red, suena al instante sin ninguna petición; si no, solo se comprueba el enlace, sin preguntar a YouTube. Si ya no abre (por ejemplo, al cambiar de Wi-Fi a datos), la app lo olvida y pide uno nuevo antes de recurrir al vídeo.
- **Misma identidad**: la identidad de visitante que asigna YouTube se guarda entre aperturas, así que YouTube ve siempre el mismo dispositivo que vuelve, como un navegador con su cookie ([src/services/youtubeSession.js](src/services/youtubeSession.js)).
- **Sin ráfagas**: todas las peticiones a YouTube pasan por un regulador ([src/services/youtubeGate.js](src/services/youtubeGate.js)): como máximo dos a la vez y, si hay más esperando, cada una sale tras una pausa aleatoria de 0,1 a 0,4 s. Una petición suelta sale al momento y el audio pasa delante de todo, así que al escuchar no se nota; importar playlists grandes va algo más lento.
- **Pausa también en el catálogo**: si YouTube Music responde «demasiadas peticiones», la app deja de consultarlo 2 minutos (5 y 10 si se repite) y las pantallas siguen mostrando lo que tenían.
- **Inicio guardado en el móvil**: Inicio, las páginas de YouTube Music, las búsquedas recientes y las letras se guardan en el dispositivo hasta 6 horas ([src/app/queryPersistence.js](src/app/queryPersistence.js)). Al abrir la app se muestran al instante y, si tienen menos de 2 horas, no se pide nada a YouTube.
- **Pausa al avisar**: si todos los clientes responden «demasiadas peticiones» o «confirma que no eres un bot», la app deja de pedir audio durante 5 minutos (15 y 30 si se repite) y mientras tanto la canción suena en el reproductor de YouTube. Una VPN hace mucho más probable este aviso.

Para probarlo: en **Buscar → Canciones**, elige la fuente **MusicBrainz**, abre una grabación y pulsa **Reproducir**. La app compara el título, el artista (en el título o en el canal) y la duración, descarta directos, covers y remixes que MusicBrainz no indique, y da prioridad a las subidas «Artista - Topic» y de audio oficial, que muestran la portada. La canción suena solo como audio con Expo Audio, como el resto de catálogos: sigue en segundo plano, con portada, duración y controles en la pantalla de bloqueo ([src/services/youtubeAudio.js](src/services/youtubeAudio.js)). Si YouTube no entrega el audio, la app abre su reproductor de vídeo como respaldo, y si un vídeo ya no existe pasa a la siguiente coincidencia. Esta extracción de audio no está permitida por las condiciones de YouTube: es solo para uso personal, no para publicar en tiendas. [Reproductor IFrame](https://developers.google.com/youtube/iframe_api_reference)

### Datos del dispositivo

La primera apertura importa la biblioteca anterior de AsyncStorage a SQLite. SQLite guarda los favoritos, las playlists ordenadas, los artistas y álbumes guardados, el historial, los contadores diarios y las asociaciones entre grabaciones de MusicBrainz y vídeos de YouTube. La cola conserva su almacenamiento de sesión. Los archivos importados permanecen en el directorio de la aplicación.

La biblioteca se puede consultar sin conexión. Las búsquedas nuevas, el descubrimiento de nuevos artistas y la reproducción de YouTube requieren conexión. Perfil calcula las estadísticas a partir de eventos de reproducción. Las búsquedas tienen su propio historial. La distribución por fechas empieza con los eventos registrados tras la actualización.

## Límites conocidos

- **Siguiente** y **Anterior** en la pantalla de bloqueo y en los auriculares dependen del parche de Expo Audio: necesitan una compilación propia. En Expo Go no aparecen.
- **Visualizador**: iOS no deja analizar el audio que llega por HLS, que es como suenan allí las canciones de YouTube, así que funciona con tus archivos y con Audius. Android solo permite ese análisis con el permiso del micrófono, que la app no pide.
- **Ecualizador**: no lo hay. Expo Audio no ofrece ninguno, y en iOS tampoco se podría aplicar al audio HLS.
- **Dynamic Island** muestra los controles de reproducción del sistema. Una actividad propia (Live Activity) necesita una extensión firmada con un grupo de apps, que la instalación con un Apple ID gratuito no permite.
- **Android Auto**: la app publica una sesión multimedia, pero no un catálogo navegable, así que no aparece como app de música en el coche.
- Los archivos y catálogos de audio usan Expo Audio. Las grabaciones de MusicBrainz suenan con el audio de YouTube. YouTube cambia a menudo sus clientes: si el audio deja de cargar, actualiza las versiones de `audioClients` en [src/services/youtubeAudio.js](src/services/youtubeAudio.js) con las de la última versión de youtubei.js. Mientras tanto se usa el reproductor de vídeo, que necesita la app en primer plano.
- Android (ExoPlayer) pide el audio con un rango abierto (`Range: bytes=0-`). Los enlaces directos de los clientes ANDROID_VR e IOS solo aceptan rangos cortos y responden HTTP 403 a ese rango, aunque `bytes=0-1` funcione; por eso el audio fallaba en Android y no en iPhone, que usa HLS. Cada enlace se comprueba ahora con un rango abierto desde los dos últimos bytes, y gana el de VISIONOS, que acepta ambos (comprobado en noviembre de 2026).
- La letra sincronizada viene de [LRCLIB](https://lrclib.net); no todas las canciones la tienen. Sin ella se muestra el texto, si lo hay, sin seguir la canción.
- La radio no muestra la canción que suena: Expo Audio no expone los metadatos ICY de las emisiones.
- Audius no permite descargas mediante su API. Para escuchar sin conexión, importa tus propios archivos o usa las grabaciones incluidas.
- La disponibilidad de vídeos y portadas depende del catálogo, de la región y de la conexión.

## Comprobaciones

Ejecuta `npm run lint`, `npm run typecheck`, `npm test` y `npm run check`. La comprobación estricta de tipos cubre los módulos JavaScript de búsqueda local, biblioteca, recomendaciones, cola y diseño adaptable. Para producir los paquetes de JavaScript y recursos de ambas plataformas, ejecuta `npx expo export --platform android --platform ios`.

## Créditos de las carátulas

«Dream Culture» y «Floating Cities» comparten la carátula que Kevin MacLeod publicó con ambas canciones en *Complete Collection (Creative Commons)*. «As I Figure» usa la carátula de *Latin Sounds* incrustada en su MP3 de Incompetech. El retrato editorial de Sesión Velason en Inicio se creó con ImageGen. [Recopilación de Kevin MacLeod](https://kevinmacleod.bandcamp.com/album/complete-collection-creative-commons)

## Créditos de las grabaciones incluidas

Kevin MacLeod (Incompetech) es el autor de las tres grabaciones distribuidas sin modificaciones bajo [Creative Commons Atribución 4.0 Internacional](https://creativecommons.org/licenses/by/4.0/).

- [Dream Culture](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1300046)
- [Floating Cities](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600018)
- [As I Figure](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100323)

Las seis piezas sintetizadas originalmente para Folio Studio siguen disponibles para las playlists y sesiones de versiones anteriores que las referencien.
