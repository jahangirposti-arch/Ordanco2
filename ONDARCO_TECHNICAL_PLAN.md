# Ondarco: plan técnico e informe final

23 de diciembre de 2026. Parte del commit `a481468`. Los cambios están en la carpeta del proyecto y todavía no se han confirmado en git.

Los otros informes: [auditoría](ONDARCO_AUDIT.md), [sistema de diseño](ONDARCO_DESIGN_SYSTEM.md) y [matriz de funciones](ONDARCO_FEATURE_MATRIX.md).

## Resultado

El rediseño está hecho en todo lo que se puede construir y comprobar desde Windows. La app conserva sus funciones, su base de datos, su motor de audio y sus dependencias. Se han corregido 37 fallos y las 288 pruebas pasan.

Quedan dos cosas:

1. **Probarla en teléfonos.** Sin un Mac ni un Android conectado, el Liquid Glass de Apple, la barra nativa, los gestos, el audio en segundo plano y la fluidez solo se han revisado en el código. [Esta lista](#prueba-en-teléfonos) dice qué mirar.
2. **Decidir** sobre las actualizaciones de Expo, los paquetes sin uso y las funciones nuevas de iOS. Están reunidas en la [auditoría](ONDARCO_AUDIT.md#necesita-una-decisión).

### Actualización del 24 de diciembre

Este informe describe la primera entrega. Después se ha hecho un repaso de fluidez y de identidad, que cambia algunas cosas de las que se dicen más abajo:

- **El compilador de React está activado** (`reactCompiler` en `app.json`). Guarda lo que ya está dibujado y solo repite lo que cambia. Deja fuera, sin avisar, el componente que contiene algo que no entiende; [compiler.test.mjs](tests/compiler.test.mjs) falla si le pasa a uno de los que están siempre en pantalla.
- **La app ya no se redibuja con cada aviso del reproductor.** [shownPlayer.js](src/playback/shownPlayer.js) solo deja pasar lo que se ve, [useHandlers.js](src/app/useHandlers.js) da siempre las mismas funciones a las pantallas y cada fila escucha por su cuenta qué canción suena. Lo que está tapado se pone al día después (`Behind`, en `Listener.js`).
- **Hay un parche nuevo**, [@shopify+flash-list+2.3.2.patch](patches/@shopify+flash-list+2.3.2.patch): la lista cerraba la app si una fila terminaba de medirse cuando ya se había quitado. Se aplica solo con `npm install`.
- **«Tu onda»** es nueva en Inicio, y los géneros, las secciones vacías y los avisos tienen otro diseño. Está en el [sistema de diseño](ONDARCO_DESIGN_SYSTEM.md).

Tiempo que dedica React a dibujar, medido en el mismo ordenador con la versión de desarrollo. En un teléfono las cifras serán otras; lo que vale es la proporción:

| Situación | Antes | Ahora |
| --- | --- | --- |
| 10 segundos de música en la Biblioteca | 57,8 ms | 1,2 ms |
| 6 segundos con el reproductor abierto | 334 ms | 12 ms |
| 6 segundos de letra | 127 ms | 38 ms |
| Empezar una canción | 227 ms | 76 ms |
| Pasar a la siguiente con la cola abierta | 193 ms | 90 ms |
| Cerrar el reproductor | 55 ms | 15 ms |
| Volver a Inicio | 60 ms | 23 ms |

Las pruebas son ahora 337 y pasan todas. Sigue sin probarse en teléfonos reales.

## Qué no se ha tocado

- **Base de datos y cola.** `sqliteLibrary.js` y `playbackQueue.js` están igual. En [listeningLibrary.js](src/library/listeningLibrary.js) cambia un cálculo, el de tus artistas más escuchados. Lo que se guarda no cambia.
- **Dependencias.** `package.json` y `package-lock.json` están igual.
- **Parte nativa.** `app.json`, `patches/`, `modules/` y `plugins/` están igual.
- **Motor de audio.** Los dos reproductores, el fundido, la sesión de audio y los controles de la pantalla de bloqueo están igual. En [usePlayback.js](src/playback/usePlayback.js) cambian dos cosas: al abrir sin conexión, la canción pendiente toma su título y su portada de la biblioteca, y un mensaje de error vale ahora también para la radio.

## Decisiones técnicas

| Decisión | Motivo |
| --- | --- |
| Seguir en JavaScript | El encargo habla de TypeScript. El proyecto usa JavaScript con los tipos en comentarios, y TypeScript ya los comprueba. Migrar 172 archivos sería un riesgo sin efecto en la app |
| Conservar la navegación propia | Ya guarda el historial, el desplazamiento y el estado de cada pestaña. Pasar a Expo Router obligaría a rehacerla |
| Conservar la barra nativa del iPhone | Es la del sistema, con el minirreproductor como accesorio |
| No añadir dependencias | El cristal, las animaciones y los gestos ya tenían sus paquetes |
| No escribir código nativo | No se puede compilar ni probar en Windows |
| Pedir el cristal por su función | Cada pantalla dice para qué lo quiere y un solo archivo decide cómo se dibuja |
| Calcular la altura del reproductor con sus medidas reales | Se reservaba una altura fija que se había quedado corta, y la última fila se cortaba |
| No mover archivos de carpeta | El encargo propone otros grupos. El código ya está separado por función, y moverlo cambiaría cientos de rutas sin mejorar nada |

## Las doce fases

| Fase | Estado | Qué se hizo |
| --- | --- | --- |
| 1. Auditoría | Hecha | [ONDARCO_AUDIT.md](ONDARCO_AUDIT.md) |
| 2. Dirección de diseño | Hecha | [ONDARCO_DESIGN_SYSTEM.md](ONDARCO_DESIGN_SYSTEM.md). Se conserva la identidad y se ponen por escrito sus reglas |
| 3. Cristal | Hecha en código | Cinco materiales con nombre y dos automáticos. La barra es casi opaca donde no se puede desenfocar |
| 4. Navegación | Hecha en código | Se conserva entera. Ajustes en la barra lateral de tablet y títulos que no chocan con los botones |
| 5. Pantallas principales | Hecha en código | Inicio con tus playlists y lo último añadido, sin repeticiones. Perfil con cifras y puestos legibles, y cada artista una sola vez. «Tu resumen» se adapta a horizontal y a tablet. Selectores que no cortan palabras y listas que se mueven con suavidad al añadir o quitar algo |
| 6. Artista, álbum y playlist | Hecha en código | El nombre y los botones comparten la fila superior sin pisarse |
| 7. Reproductor | Hecha en código | Cabe entero en todos los tamaños medidos. Título en serif, letra corregida y radio ordenada |
| 8. iOS | Investigada | Se conserva la integración que había. Lo nuevo está [documentado con su decisión](#capacidades-nativas-investigadas) |
| 9. Android | Hecha en código | Barra legible en Android antiguo y zona táctil de 48 puntos |
| 10. Revisión visual | Hecha en web | Más de 200 capturas en tamaños de teléfono y de tablet, con los tres temas. Falta en teléfonos reales |
| 11. Pruebas de regresión | Hecha en automático | [Resultado de las pruebas](#resultado-de-las-pruebas). Falta en teléfonos reales |
| 12. Informe final | Hecha | Este documento |

## Capacidades nativas investigadas

Ninguna se ha añadido. El encargo pide usar solo lo que admite la versión estable de Expo y no meter versiones de prueba sin tu aprobación.

### Widgets, Live Activities y Siri

| | Widgets | Live Activities | Siri, Atajos y Spotlight |
| --- | --- | --- | --- |
| Paquete | [`expo-widgets`](https://docs.expo.dev/versions/v58.0.0/sdk/widgets/) | `expo-widgets` | [`expo-app-intents`](https://docs.expo.dev/versions/v58.0.0/sdk/app-intents/) |
| Estado | Oficial de Expo SDK 58 | Oficial de Expo SDK 58 | En alfa: Expo avisa de cambios frecuentes que rompen lo anterior |
| Qué permite | Widgets en la pantalla de inicio y en la de bloqueo | Una actividad en la pantalla de bloqueo y en la Dynamic Island | Órdenes de voz, acciones en Atajos y resultados en Spotlight |
| Límites | En Android es opcional y con menos componentes | Solo iPhone | Las acciones se escriben en Swift. Máximo 10 atajos, con frases fijas al compilar |
| Permisos para el usuario | Ninguno | Cada persona puede permitirlas o no en los ajustes de la app | La documentación no indica ninguno |
| Firma | Necesita un App Group | Igual. Actualizarlas a distancia pide además notificaciones push | La documentación no pide nada especial |
| Compilación | Configuración en `app.json` y una app nueva. No funciona en Expo Go | Igual | Igual, más archivos Swift en el proyecto |
| Compatibilidad | Los widgets con botones piden iOS 17 | Iniciarla a distancia pide iOS 17.2 | iOS 16.4 o posterior |
| **Decisión** | **Esperar** | **Esperar** | **Esperar a que sea estable** |

El motivo principal es que aquí no se pueden probar: piden compilar una app nueva y verla en un iPhone. Además añaden una dependencia, y el paquete de Siri sigue en alfa.

La firma no lo impide. Según la [tabla de Apple](https://developer.apple.com/help/account/reference/supported-capabilities-ios/), una cuenta gratuita admite App Groups, pero no notificaciones push. Los widgets van en una extensión con su propio identificador, que cuenta para [los 10 que permite esa cuenta](https://developer.apple.com/support/compare-memberships/). El [README](README.md), la guía [IOS_BUILD.md](IOS_BUILD.md) y el aviso de la compilación dicen que los App Groups son solo de pago. Habría que corregirlos.

Si quieres seguir adelante, el primer paso razonable es un widget con lo que suena y tus playlists fijadas.

Existen también `expo-live-activity` y `expo-spotlight`. Son de terceros y no forman parte de Expo, así que no se recomiendan.

### Dynamic Island

Son dos cosas distintas, con dos decisiones:

- **Lo que suena.** Lo muestra el propio iOS cuando una app publica su reproducción, y Ondarco ya la publica. No hay que hacer nada. Falta verlo en un teléfono.
- **Una actividad propia.** Necesita Live Activities, con las condiciones de la tabla. Para la música repetiría lo que el sistema ya enseña. Tendría sentido para el temporizador de apagado.

### iPad

La app funciona en iPad con barra lateral, y pide ocupar siempre la pantalla completa (`requireFullScreen` en [app.json](app.json)). Apple ha retirado esa opción: está obsoleta desde iPadOS 26 y [deja de tener efecto en iPadOS 27](https://developer.apple.com/documentation/technotes/tn3192-migrating-your-app-from-the-deprecated-uirequiresfullscreen-key) si la app se compila con el SDK de iOS 27.

Las pantallas ya se recalculan cuando cambia el tamaño de la ventana, así que deberían adaptarse. **Decisión:** antes de compilar con Xcode 27, quitar esa opción y probar la app en una ventana pequeña. La compilación de GitHub usa Xcode 26. La de Codemagic usa siempre el último Xcode, así que allí puede ocurrir ya.

### AirPlay y salida de audio

Ya funciona con un botón en el reproductor. En iPhone abre el selector de Apple. En Android 14 o posterior abre el del sistema, y en versiones anteriores explica cómo cambiar la salida. **Decisión:** conservarlo.

### CarPlay y Android Auto

- **CarPlay** exige un permiso que Apple concede app por app. Ondarco no lo tiene y no lo anuncia. El modo coche es una pantalla del teléfono.
- **Android Auto** exige que la app ofrezca [un catálogo que se pueda recorrer](https://developer.android.com/training/cars/media). Expo Audio publica los controles, pero no ese catálogo.

**Decisión:** no hacer ninguno de los dos por ahora.

### Gesto Atrás con vista previa en Android

Expo lo deja apagado por defecto y la app no lo activa. El botón y el gesto Atrás normales funcionan. **Decisión:** probarlo cuando haya un Android a mano, porque cambia cómo se cierran las páginas.

## Dependencias

No ha cambiado ninguna. `npx expo install --check` pide ocho actualizaciones menores que ya estaban pendientes:

| Paquete | Instalado | Esperado |
| --- | --- | --- |
| `expo` | 58.1.2 | 58.1.5 |
| `expo-blur` | 58.0.6 | 58.0.7 |
| `expo-camera` | 58.0.14 | 58.0.15 |
| `expo-file-system` | 58.0.17 | 58.0.18 |
| `expo-sharing` | 58.0.24 | 58.0.25 |
| `expo-splash-screen` | 58.0.15 | 58.0.16 |
| `expo-sqlite` | 58.0.18 | 58.0.20 |
| `react-native-worklets` | 0.13.0 | 0.13.3 |

Mientras no se instalen, el último paso de la comprobación de GitHub falla. Se hace con `npx expo install --fix`, y conviene compilar y probar en un teléfono después, porque incluye la base de datos y las animaciones.

Sobran dos paquetes: `liquid-glass-react` y `@expo-google-fonts/bricolage-grotesque`. Ningún archivo los usa.

## Cambios por archivo

En total, 46 archivos modificados del proyecto y 10 nuevos, contando los cuatro informes. Aparte están los skills de Claude que pediste instalar, en `.claude/skills`, que no forman parte de la app.

| Área | Archivos | Cambio |
| --- | --- | --- |
| Cristal | [LiquidGlass.jsx](src/components/LiquidGlass.jsx), [DockSurface.js](src/app/DockSurface.js), [FoldingDock.js](src/app/FoldingDock.js), [PlaybackDock.js](src/playback/PlaybackDock.js), [appearance.js](src/theme/appearance.js) | Materiales por función. Barra y minirreproductor casi opacos sin desenfoque |
| Tema | [tokens.js](src/theme/tokens.js), [styles.js](src/theme/styles.js), [layout.js](src/theme/layout.js) | Color del interruptor apagado, selectores y medidas del reproductor |
| Controles | [Controls.js](src/components/Controls.js), [MusicRows.js](src/components/MusicRows.js), [MusicShelves.js](src/components/MusicShelves.js) | Selectores que se deslizan, zona táctil completa y un solo componente de filtros |
| Listas | [SlidingList.js](src/components/SlidingList.js) y [rowChange.js](src/components/rowChange.js) (nuevos), [PlaylistScreen.js](src/screens/PlaylistScreen.js) | Al añadir o quitar algo en una playlist o en la Biblioteca, las demás filas se deslizan hasta su sitio |
| Páginas con imagen | [ImmersivePage.js](src/components/ImmersivePage.js), [ArtistScreen.js](src/screens/ArtistScreen.js) | Nombre y botones sin pisarse. «Seguir» se reduce a su icono |
| Inicio | [DiscoverScreen.js](src/screens/DiscoverScreen.js), [homeShelves.js](src/library/homeShelves.js) (nuevo) | Tus playlists, lo último añadido, sin repeticiones y textos que caben |
| Biblioteca y Buscar | [LibraryScreen.js](src/screens/LibraryScreen.js), [SearchScreen.js](src/screens/SearchScreen.js), [PlaylistDialog.js](src/library/PlaylistDialog.js) | Mismo filtro que el resto, sugerencias más fáciles de tocar y opciones de portada en una fila |
| Perfil y estadísticas | [ProfileScreen.js](src/screens/ProfileScreen.js), [ListeningRecap.js](src/screens/ListeningRecap.js), [listeningStats.js](src/library/listeningStats.js), [listeningLibrary.js](src/library/listeningLibrary.js) | Cada artista y cada disco una sola vez, nombres enteros, cifras y puestos legibles. «Tu resumen» gira y se adapta a la pantalla |
| Ajustes | [SettingsScreen.js](src/screens/SettingsScreen.js) | Texto de privacidad exacto y LRCLIB en las fuentes |
| Reproductor | [PlayerScreen.js](src/playback/PlayerScreen.js), [PlayerModal.js](src/playback/PlayerModal.js), [PlayerArtwork.js](src/playback/PlayerArtwork.js), [immersive.js](src/playback/immersive.js), [DriveMode.js](src/playback/DriveMode.js) | Todo cabe, título en serif, radio ordenada y sin línea visible bajo la portada |
| Letra | [LyricsView.js](src/playback/LyricsView.js), [lyricLines.js](src/playback/lyricLines.js), [syncedLyrics.js](src/services/syncedLyrics.js), [queryPersistence.js](src/app/queryPersistence.js) | Se abre en el verso que suena, distingue cada fallo y se guarda en el móvil |
| Sesión y catálogos | [usePlayback.js](src/playback/usePlayback.js), [remoteCatalog.js](src/catalog/remoteCatalog.js), [Listener.js](src/app/Listener.js), [radio.js](src/catalog/providers/radio.js) | Canción pendiente con su título sin conexión, Ajustes en tablet y nombre actual de la app |
| Pruebas | 8 archivos ampliados, [homeShelves.test.mjs](tests/homeShelves.test.mjs) y [rowChange.test.mjs](tests/rowChange.test.mjs) (nuevos) | 22 pruebas nuevas |
| Herramientas | [eslint.config.js](eslint.config.js), `skills-lock.json` | ESLint no revisa los archivos de los skills |
| Documentos | Los cuatro informes y [la guía de la app](docs/Como-funciona-Ondarco.html) | Nuevos |

## Resultado de las pruebas

| Comprobación | Resultado |
| --- | --- |
| `npm test` | 288 de 288. Antes había 266 |
| `npm run lint` | Sin errores ni avisos |
| `npm run typecheck` | Sin errores |
| Copia de prueba para el navegador | Se exporta sin errores. Está fuera del proyecto, que no tiene versión web |
| Exportación para iOS y Android | Correcta: unos 5 MB de código en cada sistema. Es el código de la app, no un IPA ni un APK |
| `npx expo install --check` | Pide las ocho actualizaciones de arriba |
| `npm audit` | 15 avisos (13 altos y 2 moderados) en las herramientas de compilación de Expo |
| Teléfonos reales | No se ha probado |

`npm audit fix --force` instalaría Expo 52, seis versiones atrás. No lo uses.

## Prueba en teléfonos

El diseño, el cristal y los gestos ya se pueden ver en Expo Go. Para el resto hay que compilar un IPA y un APK, porque Expo Go no incluye los módulos propios de la app: faltan los botones anterior y siguiente de la pantalla de bloqueo, la portada animada y el selector de salida de audio, y la barra del iPhone puede no recogerse en las fichas.

Comprueba esto en orden. Lo primero de cada lista es lo que más importa.

### iPhone con iOS 26 o posterior

1. Reproduce una canción, bloquea la pantalla y espera a que empiece la siguiente. Cambia de canción desde la pantalla de bloqueo y desde unos auriculares.
2. Recibe una llamada mientras suena música. Al colgar, debe seguir.
3. Actualiza sobre la versión que ya tienes. Tus playlists, favoritos e historial deben seguir ahí.
4. Baja por una lista larga: la barra se recoge y el minirreproductor pasa a su lado. Al subir, vuelve.
5. Abre el reproductor desde el minirreproductor, arrástralo hacia abajo y suéltalo a medias.
6. Mira el cristal de los botones de Inicio, del reproductor y de la tarjeta de la radio, en claro y en oscuro.
7. Pon la radio y comprueba que la última fila de botones se ve entera.
8. Abre la letra a mitad de canción: debe aparecer el verso que suena. Toca otro.
9. Activa el modo avión y abre la app. La canción pendiente conserva su título y su portada.
10. Abre «Tu resumen» en Perfil y gira el teléfono. La página no cambia y la imagen pasa al lado del texto.
11. Quita una canción de una playlist: las de abajo suben sin saltos ni parpadeos. «Deshacer» la devuelve a su sitio.
12. Activa «Reducir transparencia» y «Reducir movimiento», y repite los pasos 4 a 6.
13. Recorre Inicio y el reproductor con VoiceOver.

### iPhone con un iOS anterior

1. Los títulos que pasan por debajo de la barra no se mezclan con sus textos.
2. El reproductor cabe entero, con y sin «Fondo según la portada».

### Android

1. Reproduce con la pantalla apagada durante varias canciones, y usa los controles de la notificación.
2. Actualiza sobre la versión instalada y comprueba tu biblioteca.
3. Baja por una lista: la barra se pliega sin tirones. Repite en un Android 11 o anterior, si tienes uno.
4. Usa el botón Atrás en una ficha, en la letra y en el reproductor.
5. Quita una canción de una playlist: las de abajo suben sin saltos ni parpadeos.
6. Gira el teléfono con el reproductor abierto. Se deben ver todos los botones.
7. Sube el tamaño de letra al máximo y mira Buscar, Biblioteca y el reproductor.
8. Recorre Inicio y el reproductor con TalkBack.

### iPad o tablet

1. La barra lateral lleva a Ajustes.
2. Gira la pantalla en cada pestaña, con el reproductor abierto y con «Tu resumen».

## Riesgos

| Riesgo | Qué hacer |
| --- | --- |
| YouTube cambia su web y las canciones dejan de sonar | No depende de este rediseño. El arreglo suele estar en [youtubeAudio.js](src/services/youtubeAudio.js) |
| Un detalle nativo se ve distinto a la versión web | La lista de arriba. Los cambios de cristal están en un solo archivo y se corrigen en un sitio |
| El título del reproductor en serif no te convence | Se cambia en una línea, `title` en [PlayerScreen.js](src/playback/PlayerScreen.js) |
| Los cambios no están en git | Conviene confirmarlos antes de seguir trabajando |
