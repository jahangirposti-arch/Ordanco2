# Folio FM · validación de la compilación archivada

> **Informe histórico.** Describe la compilación de prueba de Folio FM, anterior a Velason. Menciona catálogos que ya no existen (Wikimedia Commons, Netlabels), archivos retirados (`commonsMusic.js`, `archiveMusic.js`, `listeningUI.js`) y un recuento de pruebas antiguo. El estado actual se comprueba con `npm run lint`, `npm run typecheck` y `npm test`, que el workflow [Checks](../.github/workflows/checks.yml) ejecuta en cada push.

Este informe registra las pruebas del [APK archivado](../artifacts/android/FolioFM-trial.apk) y usa los nombres de archivo de esa compilación. La [estructura actual](../README.md#estructura-del-proyecto) está en el README.

## Alcance entregado

La app conserva el reproductor y la biblioteca existentes y añade cuatro destinos en español. Inicio consulta novedades, tendencias por género y mezclas. Buscar reúne canciones, artistas, álbumes y playlists públicas. Biblioteca gestiona favoritos, playlists personales, álbumes, artistas, historial y archivos locales. Perfil controla el nombre local, las estadísticas, el tema, la reproducción automática y la privacidad.

El reproductor vive fuera de las pantallas y mantiene una sola instancia de Expo Audio. Comprueba de nuevo la disponibilidad al cambiar de pista. Conserva la cola, la posición, el orden aleatorio y las referencias a grabaciones escuchadas. Al restaurar una sesión antigua desactiva la repetición automática. Las portadas proceden del catálogo cuando existen. La interfaz adapta los controles a pantallas pequeñas, horizontal y tablet, con temas claro, oscuro, AMOLED y del sistema.

## Archivos del proyecto

| Área | Archivos añadidos o modificados |
| --- | --- |
| Interfaz, apariencia, gestos, búsquedas y navegación | `App.js`, `listeningUI.js`, `appearance.js`, `motion.js`, `layout.js` |
| Proveedores, catálogo y recuperación de metadatos | `audius.js`, `archiveMusic.js`, `commonsMusic.js`, `remoteCatalog.js`, `musicProvider.js`, `catalogSession.js`, `catalog.js`, `musicBrainz.js`, `musicFiles.js` |
| Audio y selección de salida | `usePlayback.js`, `playbackQueue.js`, `recordingIdentity.js`, `audioOutput.js`, módulo Swift/Kotlin en `modules/folio-audio-route/` |
| Persistencia, estadísticas y mezclas | `listeningLibrary.js`, `recommendations.js` |
| Configuración y documentación | `app.json`, `package.json`, `package-lock.json`, `eslint.config.js`, `jsconfig.json`, `README.md` |
| Regresiones ejecutables | Carpeta `tests/`, incluidas las pruebas de Wikimedia Commons, Netlabels y selección de las superficies de cristal en `tests/commonsMusic.test.mjs`, `tests/archiveMusic.test.mjs` y `tests/glass.test.mjs` |

## Pruebas reproducibles

| Comprobación | Resultado |
| --- | --- |
| `npm test` | 42 pruebas aprobadas. Cubren la cola y los duplicados entre catálogos, reconexión y migración de sesiones, créditos y licencias, formatos de audio, selección de superficies nativas, tamaños de pantalla, privacidad y persistencia. |
| `npm run lint` | ESLint con la configuración de Expo terminó sin errores ni advertencias. |
| `npm run typecheck` | Comprobación estricta aprobada para los cuatro módulos de lógica incluidos en `jsconfig.json`. |
| `npm run check` | Versiones compatibles con Expo SDK 58. |
| `npx expo export --platform android --platform ios` | Se generaron los paquetes Hermes y los recursos de ambas plataformas. |
| Android ARM64 y x86_64 | [APK archivado de prueba](../artifacts/android/FolioFM-trial.apk). Compilación de 83.270.638 bytes con paquete Hermes integrado, bibliotecas nativas para ambas arquitecturas y firma de desarrollo. SHA-256 `e0990a64c36b24540daf386b5deed6da8d564d8992cd09a076d10050e727d128`. |

## Pruebas con servicios y emulador

- Se instaló y arrancó el APK final sin Metro en un emulador x86_64. La «Sonata para dos pianos en re mayor, K. 448 · I» se reprodujo desde Wikimedia Commons en el Ogg original. La sesión multimedia de Android avanzó de 0 a 4,73 segundos y el reproductor mostró 0:06 sobre una duración de 5:54. La conexión de prueba usó únicamente los dos servidores de Commons con TLS de extremo a extremo. [Captura del reproductor Android](replica/qa/reproductor-catalogos-android.png)
- Se probó también una compilación anterior del mismo reproductor ARM64/x86_64 en un emulador x86_64, sin Metro. Al reproducir «Dream Culture», de Kevin MacLeod, la posición publicada por la sesión multimedia de Android avanzó de 74,87 a 80,88 segundos.

- En Netlabels se consultaron dos páginas de novedades con 48 identificadores distintos. El APK final mostró siete pistas de Netlabels a la vez en la pantalla de búsqueda de Android, entre ellas «12-Inch Torture Chamber» y «99.9 FM Promise». En el equipo de pruebas se resolvió el archivo original de «12-Inch Torture Chamber», de La Machine de la Mort, y respondió a una lectura de rango con HTTP 206 y cabecera MP3.
- Las dos grabaciones seleccionadas de Commons devolvieron audio real. Para Android se verificó la cabecera Ogg del original. Para iOS se verificó la cabecera MP3 de las versiones ofrecidas por Commons, de aproximadamente 127 y 221 kb/s. La app muestra el intérprete y enlaza a la ficha y a la licencia CC BY-SA de cada archivo.
- Wikimedia respondió con HTTP 403 al identificador genérico de OkHttp tanto para los metadatos como para el archivo. Con la identificación de Folio FM en las peticiones nativas, la API respondió con HTTP 200 y el servidor de audio con HTTP 206. Una prueba de regresión comprueba que el catálogo y el motor reciben esa cabecera.
- Se exportó el paquete Hermes de iOS y se probó la selección de componentes con ajustes de plataforma y accesibilidad simulados. El reproductor usa `GlassContainer` y `GlassView` con controles dentro de la superficie nativa cuando el sistema informa de compatibilidad. Queda pendiente la inspección visual en iOS 26. El equipo de pruebas usa Windows y Expo Simulators requiere vincular el proyecto a EAS. [Referencia de Expo](https://docs.expo.dev/versions/latest/sdk/glass-effect/)

- La API pública de Audius devolvió tendencias, novedades, resultados, detalles de artistas, álbumes y canciones. La resolución de una pista pública condujo al audio MPEG. En el equipo se decodificaron en memoria 2,11 segundos de estéreo a 48 kHz de la pista `audius:oWElNq5`, sin errores del decodificador.
- En Android con Expo Go 58, una grabación local siguió sonando tras salir de la app y al apagar la pantalla. La sesión multimedia respondió a pausa. Tras cerrar el proceso, la app recuperó la posición de 0:40 y esperó la orden de reproducción.
- Una llamada entrante simulada pausó el audio a los 37,46 segundos. Al finalizar, la sesión reanudó a los 37,47. Se verificaron el avance por la cola, su reordenación, la búsqueda de posición y el guardado de favoritos.
- Se inspeccionaron el perfil, el reproductor y el dock en una ventana de 320 dp y en horizontal. Se corrigió el título del reproductor para que cupiera a ese ancho. Las pruebas de lógica incluyen escalado de texto al 200 %.
- En 320 dp, deslizar el minirreproductor abrió el reproductor y deslizar su cabecera hacia abajo lo cerró. La hoja de opciones añadió una canción a una playlist creada en el dispositivo. [Captura del reproductor](replica/qa/reproductor-android-320dp.png) · [Captura de la biblioteca](replica/qa/biblioteca-android-320dp.png)
- Durante 16 cambios de pestaña en Expo Go, la memoria PSS del proceso pasó de 412.168 a 448.414 KiB. Esta medición incluye la caché, Hermes y las herramientas de desarrollo. La estabilidad de memoria a largo plazo requiere una prueba sostenida en una compilación de producción.
- El enlazador de Expo reconoció el selector de salida en iOS y Android. La firma del selector Android se verificó contra el SDK instalado. Expo Go utiliza los controles del sistema.
- La compilación Android se realizó con NDK 27 y Ninja 1.12.1. El manifiesto fusionado incluye el servicio multimedia en primer plano y excluye los permisos generales de almacenamiento y grabación de audio.
- En el APK x86_64 se reprodujo un MP3 importado con el servicio propio `AudioControlsService`. Android publicó una notificación de transporte para el paquete `fm.folio.listener`. Con la pantalla apagada, la posición avanzó de 44,2 a 49,3 segundos. El selector de salida de la app abrió el panel de audio de Android.
- La búsqueda del APK devolvió «Eight In The Morning», de NOSAM. La app reprodujo el stream oficial y la sesión multimedia avanzó a 19,89 segundos. La pausa del sistema detuvo el audio a 21,44 segundos. El emulador accedió a la API y a los dos servidores indicados por sus redirecciones mediante una conexión temporal de prueba con TLS de extremo a extremo.
- La URL de portada que Audius identifica como 1000 × 1000 devolvió una imagen JPEG de 66.149 bytes. La captura de la reproducción muestra la carátula de reserva porque la red restringida del emulador solo tenía acceso al catálogo y al audio. [Captura del streaming en Android](replica/qa/streaming-audius-android.png)
- En una segunda prueba se habilitó también el servidor de imágenes indicado en los metadatos oficiales. El reproductor Android mostró la portada original de NOSAM y la reproducción avanzó a 22,18 segundos. La carátula remota se mantuvo fuera del repositorio.

## Límites y decisiones

- La disponibilidad y la calidad dependen de lo que publique cada proveedor. Netlabels se limita a lanzamientos con licencia y archivos originales compatibles. Clásica incluye dos interpretaciones con atribuciones verificadas. Folio FM conserva referencias a los registros guardados y consulta los metadatos durante cada sesión. El perfil es local. [Condiciones de la API de Audius](https://audius.co/legal/api-terms) · [Metadatos de Internet Archive](https://archive.org/developers/md-read.html)
- Se consultaron la referencia REST, la guía del SDK y las instrucciones oficiales de integración en GitHub. La dirección `audius.co/agents.md` devolvió la página web de Audius en la consulta. [API REST](https://docs.audius.co/api/) · [SDK](https://docs.audius.co/sdk/) · [Instrucciones de Audius](https://github.com/AudiusProject/apps/blob/main/packages/web/public/skill.md)
- MusicBrainz permanece desactivado hasta configurar un contacto público real. Se verificó la coincidencia con respuestas controladas. Los términos comerciales dependen del uso que se haga del servicio. [Condiciones de MetaBrainz](https://metabrainz.org/supporters/account-type)
- El motor utiliza la decodificación estándar del proveedor. Crossfade, reproducción sin pausas entre pistas, ecualización y normalización quedan pendientes. Las letras sincronizadas requieren una fuente autorizada. Los controles del sistema admiten reproducción, pausa y búsqueda según la plataforma. Los cambios anterior y siguiente están disponibles en la app.
- Quedan por validar la salida a auriculares Bluetooth físicos, iOS con Liquid Glass y el rendimiento sostenido en teléfonos reales. La comprobación de iOS en Windows cubrió la configuración, el enlazado del módulo y la exportación del paquete Hermes. Una compilación nativa de iOS requiere macOS y Xcode.
- Se eliminaron las siete alertas críticas de la auditoría de dependencias mediante actualizaciones compatibles de `form-data`. La auditoría completa todavía informa de 52 alertas, 30 altas, 13 moderadas y 9 bajas. El SDK de Audius solicitado sigue instalado. El reproductor consume la API REST oficial. [SDK y API de Audius](https://docs.audius.co/sdk/)
