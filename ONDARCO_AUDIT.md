# Ondarco: auditoría

23 de diciembre de 2026. Parte del commit `a481468` y recoge los cambios de este rediseño, que todavía no están confirmados en git.

Los otros informes: [sistema de diseño](ONDARCO_DESIGN_SYSTEM.md), [plan técnico e informe final](ONDARCO_TECHNICAL_PLAN.md) y [matriz de funciones](ONDARCO_FEATURE_MATRIX.md).

## Conclusión

La base de Ondarco es sólida y no hace falta rehacerla. El motor de audio, la base de datos, la barra nativa de iOS y el cristal ya estaban bien resueltos. Lo que restaba calidad eran detalles que se repetían en muchas pantallas: textos tapados o cortados, mensajes que no decían la verdad y contrastes justos.

Se han corregido 37 fallos sin tocar la base de datos, la cola, las dependencias ni los módulos nativos. Las 288 pruebas pasan.

Falta lo que no se puede hacer desde Windows: probar la app en un iPhone y un Android reales. La [lista de comprobación](ONDARCO_TECHNICAL_PLAN.md#prueba-en-teléfonos) está preparada.

## Cómo se ha revisado

- **Código.** Lectura de los 172 archivos de `src` (23.900 líneas) con los criterios de Expo Skills, React Native Audit, UI/UX Pro Max y Mobile Taste.
- **Pantallas dibujadas.** El proyecto no tiene versión web, así que se preparó una copia aparte para el navegador, con datos de ejemplo. Se fotografió en 320, 360 y 393 puntos de ancho y en formato tablet, con los temas claro, oscuro y AMOLED. El reproductor se midió además en siete tamaños de teléfono, del iPhone SE al Pro Max, y en horizontal. «Tu resumen» se miró en siete tamaños, en vertical y en horizontal, y con la letra al doble.
- **Ciclo de corrección.** Mobile Design Lab, Mobile UI Audit y Mobile UI Elevate trabajan sobre el simulador de iOS, que en Windows no existe. Se aplicó su método (mirar, corregir y volver a mirar) sobre la versión web.

La versión web no enseña el Liquid Glass de Apple, la barra nativa, los gestos, el audio en segundo plano ni el rendimiento. De eso solo se ha revisado el código.

## Qué hay y cómo está

| Área | Qué hay | Estado |
| --- | --- | --- |
| Base | Expo SDK 58, React Native 0.88, React 19.3. JavaScript con tipos en comentarios, comprobados con TypeScript | Bien. Hay 8 actualizaciones menores de Expo |
| Navegación | Propia, sin Expo Router. Cada pestaña guarda su historial, su desplazamiento y su estado ([Listener.js](src/app/Listener.js)) | Bien, se conserva |
| Barra en iPhone | La del sistema. En iOS 26 el minirreproductor es su accesorio y la barra se recoge al bajar ([NativeTabs.js](src/app/NativeTabs.js)) | Bien, se conserva |
| Barra en Android | Propia, con cristal. Se pliega al bajar y respeta el botón Atrás ([FoldingDock.js](src/app/FoldingDock.js)) | Bien. Se corrigió su fondo |
| Tablet | Barra lateral a partir de 760 puntos | Bien. Le faltaba el acceso a Ajustes |
| Tema | Colores, letras, espacios, radios y movimiento en [tokens.js](src/theme/tokens.js) | Bien. Quedan unos 55 tamaños de letra escritos a mano |
| Motor de audio | Expo Audio con dos reproductores: uno suena y el otro prepara la canción siguiente ([usePlayback.js](src/playback/usePlayback.js)) | Bien, con pruebas |
| Cola | Lo que añades a mano suena antes que el resto. Se guarda al cerrar ([playbackQueue.js](src/playback/playbackQueue.js)) | Bien, con pruebas |
| Fundido | De 3 a 12 segundos, con los dos reproductores a la vez | Bien, con pruebas |
| Segundo plano y pantalla de bloqueo | Portada, título, posición, siguiente y anterior, con un parche de Expo Audio | Bien en código. Sin probar en esta revisión |
| Base de datos | SQLite. Migra los datos antiguos una vez y conserva la copia si algo falla ([sqliteLibrary.js](src/library/sqliteLibrary.js)) | Bien, con pruebas. Sin tocar |
| Catálogos | YouTube Music, Audius, Radio Browser, MusicBrainz, Deezer y LRCLIB, cada uno con tiempo límite y mensaje de error | Bien, con pruebas |
| Letras | Sincronizadas por línea o por palabra | Tenían seis fallos, corregidos |
| Estadísticas | Tiempo, rankings, actividad e historial, calculados en el teléfono ([listeningStats.js](src/library/listeningStats.js)) | Contaban varias veces a un mismo artista y a un mismo disco. Corregido, con pruebas |
| Carátulas | Caché en disco, tamaño según el uso y versión pequeña con ahorro de datos | Bien |
| Animación y gestos | Reanimated y Gesture Handler, en el hilo de la interfaz | Bien en código |
| Módulos propios | Salida de audio, portada animada en la pantalla de bloqueo y barra que se recoge | Bien en código. Sin tocar |
| Pruebas | 49 archivos, 288 pruebas, y una comprobación automática en GitHub | Bien. No hay pruebas en un teléfono |

## Qué se ha corregido

### Importante

| Qué pasaba | Ahora | Dónde |
| --- | --- | --- |
| En Android 11 o anterior y en iPhone anterior a iOS 26, los títulos que pasaban bajo la barra se mezclaban con sus textos | La barra y el minirreproductor son casi opacos donde no se puede desenfocar | [LiquidGlass.jsx](src/components/LiquidGlass.jsx) |
| En las páginas de artista y de playlist, el nombre quedaba detrás de los botones al bajar | Comparten fila sin pisarse. En artistas, «Seguir» se reduce a su icono para hacer sitio | [ImmersivePage.js](src/components/ImmersivePage.js) |
| Con la radio, con «Reducir transparencia» o sin «Fondo según la portada», la fila de cola, sonido, temporizador, coche y letra quedaba cortada o fuera de la pantalla en seis de los siete teléfonos medidos, también en un iPhone 16. En un iPhone SE pasaba con cualquier canción | El reproductor cabe entero en los siete. Primero se juntan los espacios y solo después se reduce la portada. Una prueba lo comprueba en once tamaños | [layout.js](src/theme/layout.js), [PlayerScreen.js](src/playback/PlayerScreen.js) |
| Al abrir la letra a mitad de canción se veía el principio, no el verso que sonaba | Se abre en ese verso | [LyricsView.js](src/playback/LyricsView.js) |
| Tocar un verso no hacía nada si la canción aún no estaba cargada, como al abrir la app | La canción empieza en ese verso | [lyricLines.js](src/playback/lyricLines.js) |
| Si fallaba la red, la letra decía «No hay letra» y lo recordaba media hora. Sin conexión se quedaba cargando | Distingue «no hay letra», «no se pudo cargar» (con botón para reintentar) y «sin conexión» | [syncedLyrics.js](src/services/syncedLyrics.js) |
| Al abrir la app sin conexión, la canción que dejaste a medias aparecía como «Pista no disponible» | Conserva su título y su portada | [remoteCatalog.js](src/catalog/remoteCatalog.js) |

### Medio

| Qué pasaba | Ahora | Dónde |
| --- | --- | --- |
| Los nombres de los selectores (Buscar, Artista) se cortaban en móviles estrechos o con letra grande | Cada uno ocupa lo que necesita y la fila se desliza si no cabe | [Controls.js](src/components/Controls.js) |
| Un interruptor apagado apenas se distinguía del fondo | Contraste de al menos 3:1 en los tres temas, con una prueba que lo vigila | [tokens.js](src/theme/tokens.js) |
| Los versos ya cantados se leían mal | Más contraste, y aún más con «Aumentar contraste» | [LyricsView.js](src/playback/LyricsView.js) |
| La letra sin tiempos no avisaba de que no sigue a la música | Lo dice encima del texto | [LyricsView.js](src/playback/LyricsView.js) |
| Las letras no se guardaban en el móvil, aunque estaba previsto | Se guardan hasta 6 horas | [queryPersistence.js](src/app/queryPersistence.js) |
| Inicio repetía la misma canción y títulos de sección, y no mostraba tus playlists ni lo último que añadiste | Sin repeticiones, con «Tus playlists» y «Añadidas hace poco» | [DiscoverScreen.js](src/screens/DiscoverScreen.js) |
| La etiqueta de la radio se perdía sobre portadas claras | Fondo más oscuro bajo el texto | [DiscoverScreen.js](src/screens/DiscoverScreen.js) |
| Un artista que escuchabas en el catálogo, en MusicBrainz y en un archivo tuyo salía hasta tres veces en tus estadísticas, con el tiempo repartido | Sale una vez, con todo su tiempo. Dos artistas distintos con el mismo nombre siguen separados | [listeningStats.js](src/library/listeningStats.js) |
| Un disco con invitados salía repetido en «Tus álbumes», una vez por cada combinación de nombres | Sale una vez | [listeningStats.js](src/library/listeningStats.js) |
| «Tu resumen» no giraba en el iPhone. En horizontal, los textos chocaban con la barra de avance, y en tablet quedaban pegados a la izquierda | Gira, va centrado y en horizontal pone la imagen junto al texto | [ListeningRecap.js](src/screens/ListeningRecap.js) |
| Con el tema claro, los botones de «Tu resumen» apenas se veían | Usan los colores del tema oscuro, porque el fondo siempre es oscuro | [ListeningRecap.js](src/screens/ListeningRecap.js) |
| En tablet, la barra lateral no llevaba a Ajustes | Botón junto al del tema | [Listener.js](src/app/Listener.js) |
| Con el móvil en horizontal, la última fila de botones del reproductor quedaba fuera en Android | Cabe a partir de 393 puntos de alto. Con 360 se ven todos los botones, con el borde de la fila cortado | [PlayerModal.js](src/playback/PlayerModal.js) |
| El puesto de tus artistas no se leía sobre algunas fotos | Va en un círculo del color de la página | [ProfileScreen.js](src/screens/ProfileScreen.js) |
| La zona táctil de varios botones pequeños y filtros se quedaba corta | 44 puntos en iPhone y 48 en Android | [Controls.js](src/components/Controls.js), [PlayerScreen.js](src/playback/PlayerScreen.js) |
| El texto de Privacidad decía que tu historial no se envía a ningún servidor. No era exacto: para recomendar, la app pregunta a los catálogos por canciones que escuchas | Explica qué se consulta y qué se queda en el móvil | [SettingsScreen.js](src/screens/SettingsScreen.js) |
| LRCLIB no aparecía en «Fuentes de música» | Aparece, con su enlace | [SettingsScreen.js](src/screens/SettingsScreen.js) |

### Menor

| Qué pasaba | Ahora | Dónde |
| --- | --- | --- |
| El saludo y el texto de la radio terminaban en «…» en móviles estrechos | Caben | [DiscoverScreen.js](src/screens/DiscoverScreen.js) |
| Al crear una playlist, una opción de portada quedaba sola en otra fila | Las tres caben en una | [PlaylistDialog.js](src/library/PlaylistDialog.js) |
| El texto que aparece al deslizar una canción ignoraba el tamaño de letra del sistema | Crece con él, con un límite | [MusicRows.js](src/components/MusicRows.js) |
| Los filtros de Inicio y de Biblioteca eran copias distintas del mismo control | Usan el mismo | [MusicShelves.js](src/components/MusicShelves.js) |
| Al añadir o quitar algo en una playlist o en la Biblioteca, las demás filas saltaban de golpe | Se deslizan hasta su sitio, y la nueva aparece fundida | [SlidingList.js](src/components/SlidingList.js) |
| En Perfil, los nombres con coma se cortaban: «Tyler, The Creator» salía como «Tyler». Los archivos sin artista contaban como un artista llamado «Tu música» | Los nombres salen enteros y esos archivos no cuentan como artista | [ProfileScreen.js](src/screens/ProfileScreen.js), [listeningStats.js](src/library/listeningStats.js) |
| En enero, «Tu resumen» enseñaba el total de siempre como si fuera el de este año | Enseña el último año con música hasta que el nuevo tenga alguna | [listeningStats.js](src/library/listeningStats.js) |
| En «Tu resumen», tocar un nombre o una foto podía volver atrás | Avanza. Solo vuelve atrás el tercio izquierdo de la pantalla | [ListeningRecap.js](src/screens/ListeningRecap.js) |
| «Tu resumen» se deslizaba también con «Reducir movimiento», y con la letra grande se perdía lo que no cabía | Cambia de página sin deslizarse, y cada página se puede bajar | [ListeningRecap.js](src/screens/ListeningRecap.js) |
| El lector de pantalla no decía en qué página de «Tu resumen» estabas ni podía pasarla | Dice la página y permite pasarla | [ListeningRecap.js](src/screens/ListeningRecap.js) |
| El nombre de la canción en el reproductor usaba la letra del sistema, no la de los títulos | Va en Instrument Serif, como el resto de títulos musicales | [PlayerScreen.js](src/playback/PlayerScreen.js) |
| En la radio, «En directo» salía dos veces, los botones anterior y siguiente se iban a los extremos y el aviso de error hablaba de «esta canción» | Dice «Emisora», los botones no cambian de sitio y el aviso vale para las dos | [PlayerScreen.js](src/playback/PlayerScreen.js) |
| La app se presentaba a LRCLIB y a Radio Browser con su nombre antiguo | Usa «Ondarco» | [radio.js](src/catalog/providers/radio.js) |

## Qué queda pendiente

### Necesita una decisión

| Asunto | Detalle | Recomendación |
| --- | --- | --- |
| 8 actualizaciones de Expo | `expo`, `expo-blur`, `expo-camera`, `expo-file-system`, `expo-sharing`, `expo-splash-screen`, `expo-sqlite` y `react-native-worklets`. Hasta entonces, el último paso de la comprobación de GitHub falla | Actualizar con `npx expo install --fix`, compilar y probar en un teléfono |
| 2 paquetes sin uso | `liquid-glass-react` y `@expo-google-fonts/bricolage-grotesque` | Quitarlos |
| Borrar todos los datos | Se pueden borrar el historial, las búsquedas y los archivos por separado, pero no todo a la vez | Añadirlo en Ajustes, con doble confirmación |
| Widgets, Live Activities y Siri | Expo los ofrece. Piden compilar una app nueva y probarla en un iPhone, y el paquete de Siri está en alfa | Esperar. Los motivos están en el [plan técnico](ONDARCO_TECHNICAL_PLAN.md#capacidades-nativas-investigadas) |
| Nombre de YouTube Music | «Fuentes de música» no lo menciona, por una decisión tuya anterior | Se ha respetado |

### Puede esperar

- **Archivos grandes.** `usePlayback.js` (1.342 líneas) y `Listener.js` (1.037) hacen mucho. Funcionan y tienen pruebas, así que dividirlos ahora sería un riesgo sin beneficio para quien usa la app.
- **Tamaños de letra a mano.** Quedan unos 55 fuera del tema. Conviene pasarlos al tema cuando se toque cada pantalla.
- **README.** Su apartado de diseño describe la versión anterior (coral sobre negro, letra Bricolage). También dice que un Apple ID gratuito no admite grupos de apps, y [sí los admite](ONDARCO_TECHNICAL_PLAN.md#widgets-live-activities-y-siri).
- **Android.** El gesto Atrás con vista previa está apagado.
- **iPad.** La app ocupa siempre la pantalla completa, sin pantalla dividida. Apple retira esa opción en iPadOS 27: el [plan técnico](ONDARCO_TECHNICAL_PLAN.md#ipad) dice cuándo afecta.
- **`npm audit`.** Da 15 avisos en herramientas de compilación, no en la app. `npm audit fix --force` instalaría una versión muy antigua de Expo: no lo uses.

## Qué no es posible hoy

| Función | Motivo |
| --- | --- |
| Ecualizador | Expo Audio no lo ofrece |
| Visualizador en Android | El sistema exige permiso de micrófono, que la app no pide |
| Visualizador con canciones de YouTube en iPhone | iOS no permite analizar el tipo de audio en que llegan |
| CarPlay | Requiere un permiso que concede Apple. El modo coche de la app no es CarPlay |
| Lista de música en Android Auto | Expo Audio publica los controles, pero no un catálogo que se pueda recorrer |
| Nombre de la canción en la radio | Expo Audio no entrega ese dato |
| Descargar canciones de los catálogos | No lo permiten. Sin conexión suenan tus archivos y las grabaciones incluidas |

## Seguridad y privacidad

- No hay cuentas ni servidor propio. La biblioteca y el historial están solo en el teléfono.
- No se han encontrado claves ni contraseñas en el código, ni conexiones sin cifrar.
- La cámara se usa solo para leer códigos QR. En Android están bloqueados el micrófono y el acceso general a los archivos.
- Los catálogos reciben el nombre o el identificador de las canciones que buscas, escuchas o usas para recomendaciones.
- **YouTube.** Extraer su audio va contra sus condiciones. La app sirve para uso personal, no para publicarla en tiendas.

## Accesibilidad

La app ya respetaba el tamaño de letra, «Reducir movimiento», «Reducir transparencia» y «Aumentar contraste», y sus controles tienen nombre para VoiceOver y TalkBack. Los textos superan 4,5:1 en los tres temas, y una prueba lo comprueba en cada cambio.

El tamaño de letra fijo se usa solo en imágenes para compartir, portadas diseñadas, iniciales de avatar y el «1» de repetir una canción.

No se ha recorrido la app con VoiceOver ni TalkBack en un teléfono.

## Rendimiento

Las listas largas solo dibujan lo que se ve. El avance de la canción actualiza su barra sin redibujar la app. El reproductor siguiente se prepara unos 30 segundos antes. Las animaciones mueven y funden, sin recalcular el diseño.

No se han medido fluidez, memoria ni batería: hace falta un teléfono con una compilación final.
