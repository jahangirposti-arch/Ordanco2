# Ondarco: sistema de diseño

23 de diciembre de 2026. Describe la app como está hoy en el código. Si algo de aquí no coincide con él, vale el código: [tokens.js](src/theme/tokens.js) para colores, letra, espacios y movimiento, y [LiquidGlass.jsx](src/components/LiquidGlass.jsx) para el cristal.

Los otros informes: [auditoría](ONDARCO_AUDIT.md), [plan técnico e informe final](ONDARCO_TECHNICAL_PLAN.md) y [matriz de funciones](ONDARCO_FEATURE_MATRIX.md).

Las medidas están en puntos, la unidad que iOS llama pt y Android dp.

## La idea

El logo son dos arcos de una onda de sonido alrededor de un punto: un vinilo visto desde arriba. De él salen los dos colores de la app. De noche, el fondo es su verde azulado y la letra es crema. De día se invierten: papel crema y tinta verde azulada.

Tres reglas deciden casi todo lo demás:

1. **El color lo pone la música.** Una portada ilumina la parte superior de cada pestaña y tiñe el reproductor entero. Las páginas de artista, álbum y playlist toman el color de su imagen.
2. **El cristal es para lo que flota o se toca encima del contenido.** Nunca para filas, portadas ni textos largos.
3. **Cada página o tarjeta tiene una sola acción principal.** Lleva el botón relleno. Las demás van en cristal, en gris o en texto.

## Identidad

### Logo

El símbolo y el nombre son dos imágenes blancas que cada pantalla tiñe con su propio color ([brandAssets.js](src/app/brandAssets.js)). Aparecen en:

- el icono de la app: normal, oscuro y tintado en iPhone, adaptable y monocromo en Android
- la pantalla de carga
- la barra lateral en tablet
- la bienvenida
- el pie de Ajustes y la página Acerca de
- las imágenes que se comparten de una canción o de una letra

### Colores

| Papel | Nombre en el código | Noche | Día | AMOLED |
| --- | --- | --- | --- | --- |
| Fondo | `paper` | #061B1B | #F3EEE6 | #000000 |
| Fondo de filas y grupos | `wash` | #0B2525 | #E5EBE6 | #0F1212 |
| Superficie elevada | `elevated` | #163634 | #F7F9F6 | #222828 |
| Texto principal | `ink` | #F6F2EB | #0A2423 | #F3EEE6 |
| Texto secundario | `soft` | #BDC8C3 | #41504D | #B4BAB5 |
| Texto de menor importancia | `faint` | #9DADA8 | #52605C | #8C948F |
| Acento: lo que suena o está activo | `accent` | #80C7C7 | #0D3030 | #80C7C7 |
| Texto sobre el acento | `onAccent` | #0D3030 | #FFFFFF | #0D3030 |
| Interruptor apagado | `track` | #6A807B | #738079 | #6B7474 |
| Aviso o acción que borra | `danger` | #FF8A9A | #A3123A | #FF7A8C |

El tema sigue al del sistema si no se elige otro en Ajustes › Apariencia.

Contraste medido con la fórmula de WCAG. Donde hay dos cifras, la segunda es sobre `wash`.

| Pareja | Noche | Día | AMOLED | Mínimo |
| --- | --- | --- | --- | --- |
| `ink` sobre fondo | 15,9 | 14,1 | 18,2 | 12 |
| `soft` sobre fondo | 10,3 y 9,4 | 7,3 y 7,0 | 10,6 y 9,5 | 4,5 |
| `faint` sobre fondo | 7,6 y 6,9 | 5,7 y 5,4 | 6,7 y 6,0 | 4,5 |
| `accent` sobre fondo | 9,2 y 8,4 | 12,3 y 11,7 | 10,9 y 9,8 | 4,5 |
| `onAccent` sobre acento | 7,4 | 14,2 | 7,4 | 4,5 |
| `danger` sobre fondo | 7,9 | 6,7 | 8,4 | 4,5 |
| `track` sobre `wash` | 3,8 | 3,4 | 3,9 | 3 |

[tokens.test.mjs](tests/tokens.test.mjs) falla si un cambio de color baja de esos mínimos. La única pareja que no vigila es la de `danger`.

### El color de cada portada

El reproductor y las páginas de artista, álbum y playlist calculan su propia paleta a partir de la imagen ([coverTone.js](src/theme/coverTone.js)). Se toma el tono vivo que más abunda, no la media: la media de una portada azul y naranja sería gris. De ese tono salen el fondo oscuro, los textos y el botón. [coverTone.test.mjs](tests/coverTone.test.mjs) recorre 76 casos y exige 4,5:1 en los textos de todos.

Entre una página y otra, los colores pasan de unos a otros en 420 ms, sin saltos: el fondo, los degradados, la barra y el minirreproductor cambian a la vez que la página entra o sale ([glide.js](src/components/glide.js)). Mientras no se sabe el color de una portada, la página es oscura y neutra. La portada lo pide al bajar el dedo, así que casi siempre llega a tiempo.

Una canción sin imagen recibe una de ocho portadas de reserva. Se elige por su identificador, así que siempre es la misma. La página, el reproductor y la luz de fondo toman entonces el color de esa portada.

### Los arcos del logo

Los dos arcos del logo son la firma de la app y aparecen en tres sitios, siempre con los colores de lo que tienen al lado:

| Dónde | Qué hacen |
| --- | --- |
| «Tu onda», en Inicio ([WaveHero.js](src/components/WaveHero.js)) | Rodean la portada, que ocupa el lugar del punto. Giran mientras suena la onda, cada uno a su ritmo y en sentido contrario, y se frenan poco a poco al pausar |
| Géneros y ánimos ([GenreTiles.js](src/components/GenreTiles.js)) | Asoman por la esquina de cada ficha, un poco más girados en cada una |
| Secciones vacías (`EmptyState`) | Llegan girando una vez y se quedan quietos alrededor del icono |

No se usan como adorno en ningún otro sitio. Con «Reducir movimiento» están siempre quietos. Para dibujarlos, usa `BrandArcs`.

### Letra

| Letra | Para qué | Dónde |
| --- | --- | --- |
| Instrument Serif | Lo que dice la app y los títulos musicales importantes. Su cursiva es para la palabra que importa | Saludo, título de cada pestaña, nombre de álbum, playlist y artista, cifras del perfil y del resumen |
| La del sistema (SF Pro en iPhone, Roboto en Android) | Lo que se lee y se toca a diario | Listas, botones, ajustes, párrafos, títulos de sección y todo el reproductor |
| IBM Plex Mono | Etiquetas cortas y datos | Fecha de Inicio, «Ver todo», puestos, grupos de Ajustes |

La escala, con el tamaño y la altura de línea:

| Nombre | Medida | Letra | Uso |
| --- | --- | --- | --- |
| `display` | 40 / 44 | Serif | Saludo y título de pestaña |
| `title1` | 32 / 36 | Serif | Cifras y títulos destacados |
| `title2` | 21 / 26 | Sistema | Título de sección |
| `title3` | 18 / 23 | Sistema | Datos destacados |
| `headline` | 16 / 21 | Sistema | Nombre de una canción en una lista |
| `body` | 17 / 23 | Sistema | Campos de texto y nombre del artista en las fichas |
| `callout` | 15 / 20 | Sistema | Textos de introducción y opciones de menú |
| `subhead` | 14 / 19 | Sistema | Botones y filtros |
| `footnote` | 13 / 17 | Sistema | Segunda línea de una fila |
| `caption` | 12 / 16 | Sistema | Nombre de las pestañas y artista en el minirreproductor |
| `overline` | 13 / 17 | Sistema | Etiqueta sobre un título |
| `micro` | 11 / 13 | Sistema | Reservado. Hoy no se usa |
| `kicker` | 11 / 14 | Mono, mayúsculas | Fecha, tipo, «Ver todo» |

Fuera de la escala quedan los títulos de las páginas con imagen (42 / 50 en álbum y playlist, 56 / 68 en artista) y las cifras del resumen, que llegan a 96.

## Espacio, esquinas y zona táctil

| Qué | Valores |
| --- | --- |
| Espacios | 2, 4, 8, 12, 16, 24, 32 y 48 |
| Esquinas | 6, 8, 12, 16, 24, 30 y redondo |
| Esquinas de una portada | 8 hasta 48 puntos de lado, 10 hasta 72, 16 hasta 180 y 20 a partir de ahí |
| Zona táctil mínima | 44 en iPhone y 48 en Android. Si el dibujo es menor, se amplía con `hitSlop` |
| Margen lateral | 16 por debajo de 380 puntos de ancho, 20 por debajo de 640 y 32 en el resto |
| Ancho máximo | 1.040 el contenido y 960 el reproductor |

La composición cambia en dos casos ([layout.js](src/theme/layout.js)):

- **Tablet.** A partir de 760 puntos de ancho, la barra inferior pasa a ser lateral. En iPhone nunca, aunque esté en horizontal.
- **Letra grande.** Cuando el sistema aumenta la letra un 40 % o más, las portadas se reducen para dejar sitio al texto.

## Cristal

### Los materiales

Una superficie pide su material por el nombre de su función, y [LiquidGlass.jsx](src/components/LiquidGlass.jsx) decide cómo dibujarlo en cada sistema. Ninguna pantalla ajusta el cristal por su cuenta.

| Material | Cómo se pide | Para qué | Dónde está |
| --- | --- | --- | --- |
| Normal (Regular) | Sin indicar nada | Controles de una página | Botones de cabecera, campo de búsqueda, filtros sin elegir, botones de la letra |
| Transparente (Clear) | `variant="clear"` | Controles sobre una portada, que sigue siendo lo importante | Tarjeta de la radio, opciones de Sonido y Temporizador, cabecera del reproductor |
| Teñido (Tinted) | `tintColor` | La acción principal | Botón relleno, disco de reproducir y la cápsula clara de «Reproducir» |
| Flotante (Floating) | `role="floating"` | Lo que se queda quieto mientras la página pasa por debajo | Barra de Android y minirreproductor |
| Diálogo | `prominent` | Paneles con texto que leer | Diálogos pequeños y barra de selección |
| Superficie translúcida (Subtle Translucent Surface) | Automático dentro de otro cristal | Filas dentro de un panel, sin poner cristal sobre cristal | Opciones de un menú |
| Sólido (Solid Accessibility Fallback) | Automático con «Reducir transparencia» o «Aumentar contraste» | Que todo se lea sin transparencias | Sustituye a todos los anteriores |

En iOS 26, la barra de pestañas y el accesorio del minirreproductor usan el cristal del propio sistema. La app no dibuja nada encima.

### Cómo se dibuja en cada sistema

| Sistema | Qué se ve |
| --- | --- |
| iPhone con iOS 26 o posterior | El Liquid Glass de Apple, sin bordes, brillos ni sombras añadidos |
| iPhone con un iOS anterior | Una superficie casi opaca (94–95 %) con un borde de 1 punto. No se imita el cristal con desenfoque |
| Android 12 o posterior | Desenfoque en vivo de lo que hay detrás, un velo del color del tema y un borde fino |
| Android anterior | La misma superficie casi opaca |

Donde no hay desenfoque, el material flotante sube al 98,5 % y el de diálogo es opaco. Así los títulos que pasan por debajo no se mezclan con los textos de la barra.

### Reglas

- El cristal no va en filas de lista, portadas, tarjetas de contenido ni páginas de texto.
- Nunca se pone cristal dentro de cristal. El componente ya lo evita.
- Los botones de cristal que van juntos se meten en un mismo `GlassGroup`, para que iOS los funda.
- El elemento que contiene cristal no puede ser transparente ni animar su opacidad: en iOS el efecto deja de dibujarse.

## Movimiento

| Qué se mueve | Recomendado en el encargo | Ondarco |
| --- | --- | --- |
| Respuesta al toque | 100–150 ms | 120 |
| Cambios pequeños | 150–200 ms | 160 y 200 |
| Cambio de pantalla | 200–300 ms | 260 |
| Hojas | 250–350 ms | 300 |
| Cambio de portada | 300–500 ms | 420 |

Algunos movimientos duran más a propósito:

- **El reproductor** tarda 440 ms en abrirse y 420 en cerrarse, porque recorre toda la pantalla y la portada viaja desde el minirreproductor. Se puede agarrar a mitad de camino. La portada de la página viaja justo debajo de la que vuela (`LandingCover`), así que una se funde en la otra y nunca se ven dos.
- **La barra de Android** tarda 380 ms en plegarse, porque sus piezas cambian de forma y de sitio a la vez.
- **La luz de fondo** cambia de color en 500–600 ms, y la portada del reproductor se mueve muy despacio, en vueltas de 26 segundos. Son ambiente: nadie espera a que terminen.

Cada movimiento dice de dónde viene algo:

- Las pestañas se funden en su sitio, sin recorrer la pantalla, porque ninguna va antes que otra.
- Un álbum, una playlist o una mezcla crecen desde la portada que se ha tocado y vuelven a ella ([RouteScreen.js](src/app/RouteScreen.js)). Cualquier otra ficha entra desde la derecha y se va por donde vino. Solo se mueven, nunca se funden: iOS 26 no dibuja el cristal que está dentro de algo que se funde.
- Un aviso sobre la barra se funde y lo retira un temporizador, no una animación de salida: una que se corta a medias puede dejarlo en pantalla.
- Las páginas del reproductor suben desde la barra que las abre. La letra y la cola se abren dentro: la portada vuela a una pequeña junto al título, y los controles no se mueven.
- Al deslizar la portada, la canción siguiente entra por la derecha y la anterior por la izquierda.
- Al añadir o quitar algo en una playlist o en la Biblioteca, las filas se deslizan hasta su sitio en 260 ms y la nueva aparece fundida. Al buscar, filtrar u ordenar no se mueve nada, porque no ha entrado ni salido nada. Tampoco si cambian más de tres filas a la vez.

Se animan posición, tamaño y opacidad. Las barras de progreso son la excepción: cambia su ancho.

**Con «Reducir movimiento»**, los deslizamientos se convierten en fundidos, las listas cambian de una vez, la portada y el fondo se quedan quietos, el visualizador no se muestra y la barra de iOS no se recoge. Se activa desde el sistema o en Ajustes › Accesibilidad.

**Vibración.** Hay tres, y solo tres: un toque leve al elegir (pestaña, filtro, repetir), un golpe al soltar o cambiar de canción deslizando, y el aviso de terminado al guardar, añadir o crear. Se apaga en Ajustes › Accesibilidad.

## Componentes

Antes de dibujar algo nuevo, mira si ya existe.

| Para | Usa |
| --- | --- |
| Los botones de una página con canciones | `PageActions`, con un `PageAction` por cada botón redondo |
| Reproducir una colección en otro sitio | `PlayButton` |
| El menú de una canción, un álbum, una playlist o un artista | `nav.showEntryMenu`, y `longPress` para abrirlo al mantener pulsado |
| Decir si algo está en tu biblioteca | `SavedCheck` en listas y minirreproductor; el corazón, solo en el reproductor |
| Señalar la canción que suena en una lista | `PlayingBars` |
| Decir que el audio está cargando | `LoadingRing`, alrededor del botón de reproducir |
| Algo cuyo color depende de la página | `glide`, `GlideIcon` o `GlideGradient` |
| La acción principal de una página sin música | `ActionButton` con `strong` |
| Una acción secundaria con texto | `ActionButton` o `TextButton` |
| Un botón redondo de cabecera o flotante | `GlassButton`, en un `GlassGroup` si hay varios |
| Un icono que se toca dentro de una fila | `IconButton` |
| Elegir entre pocas opciones a la vista | `SegmentedControl` |
| Filtrar una lista | `Filters` |
| Título de sección con «Ver todo» | `SectionHeader` |
| Filas de ajustes u opciones | `ListGroup` con `SettingRow` |
| Canciones en una lista | `TrackRows`, con su menú, su gesto y su selección múltiple |
| Artistas, álbumes o playlists en una lista | `CreatorRow` y `CollectionRow` |
| Una fila de portadas que se desliza | `CoverShelf` y `CoverTile` |
| Una portada | `Artwork`, `ArtworkCollage`, `PlaylistCover` o `CreatorAvatar` |
| Página de artista, álbum o playlist | `ImmersivePage` o `CoverPage` |
| Una lista larga a la que se añade y se quita | `SlidingList`, que admite lo mismo que `FlashList` |
| Una lista que se ordena arrastrando | `DraggableList` |
| Decir que no hay nada, con su salida | `EmptyState` |
| Elegir un género o un ánimo | `GenreTiles`, y `GenreTilesSkeleton` mientras llegan |
| Los arcos del logo alrededor de algo | `BrandArcs` |
| Esperar | `RowSkeleton`, `ShelfSkeleton` o `TextSkeleton` |
| Preguntar o avisar | `showAlert`: el aviso del sistema en iPhone y uno propio en Android |
| Un aviso pasajero, con «Deshacer» si hace falta | `DockNotice` |
| Algo que se encoge al tocarlo | `PressableScale` |

Están en [src/components](src/components). `PlaylistCover` está en [src/library](src/library) y `DockNotice` en [src/app](src/app).

## Las pantallas

| Pantalla | Cómo se compone |
| --- | --- |
| Inicio | Fecha en mono y saludo en serif. Primero, «Tu onda»: música con un toque, sin tener que elegirla. Después lo tuyo, que está al momento y sin conexión: la canción que dejaste a medias, accesos directos y tus playlists. Las sugerencias van debajo, para que lo que llega tarde no mueva lo que ya estaba |
| Buscar | El campo manda. Sin texto, muestra tus búsquedas recientes y los géneros en fichas con los colores de la identidad. Su sitio está reservado mientras llegan. Con el teclado abierto, el título se retira |
| Biblioteca | Secciones arriba y una lista larga debajo, en cuadrícula o en filas. Cada sección vacía dice cómo llenarla |
| Perfil | Tu foto, tu nombre y tres cifras en serif. Después, artistas con su puesto, canciones, un gráfico por día, semana o mes, álbumes y géneros |
| Tu resumen | Un dato por página, en serif muy grande, sobre la imagen desenfocada de lo que más escuchaste. Siempre oscuro. En horizontal, la imagen va junto al texto y los cinco primeros se reparten en dos columnas |
| Artista | Su foto ocupa hasta el 68 % de la pantalla y se funde con el fondo. Nombre muy grande y tus cifras con ese artista |
| Álbum, playlist y mezcla | La portada llega a los bordes y se funde con el color de la página. Título centrado, artista con su foto y una fila: aleatorio, aleatorio inteligente y añadir en círculos de cristal, y Reproducir en una cápsula clara. Arriba, solo volver y «…» |
| Añadir canciones | A qué playlist van y cuántas llevas, un campo que busca a la vez en tu biblioteca y en el catálogo, y cuatro listas: Sugeridas, Recientes, Favoritas y Tu biblioteca. La portada deja escuchar la canción; el resto de la fila la añade o la quita |
| Reproductor | La portada llega a los bordes y se funde con los controles |
| Letra | Versos grandes sobre los colores de la portada. El que suena, en primer plano. También a pantalla completa |
| Modo coche | La portada desenfocada al fondo y encima tarjetas grandes: qué suena y qué viene después, tres botones enormes, saltos de 15 segundos, favorita, aleatorio, repetir, tu música y volumen. La barra de progreso no se puede arrastrar, para que un roce no cambie nada |
| Ajustes | Tu perfil y tres accesos (tema, audio y espacio), y después grupos de filas |

En las páginas con imagen, el nombre pequeño aparece en la barra superior cuando el título grande pasa por debajo. En tablet, en horizontal y con «Reducir transparencia», esas páginas usan una cabecera sencilla.

Dos reglas para lo que se abre encima de la app:

- Toda ventana (`Modal`) lleva `supportedOrientations={modalOrientations}`. Sin eso, no gira en el iPhone.
- Lo que se dibuja sobre un fondo siempre oscuro va dentro de `OnDark`. Así sus botones se ven también con el tema claro.

### «Tu onda»

Música con un solo toque, sin tener que elegirla. La app hace la mezcla en el momento con lo que escuchas y guardas ([wave.js](src/library/wave.js)). Tiene tres modos, y el último elegido se recuerda:

| Modo | Qué suena |
| --- | --- |
| Equilibrada | Dos canciones tuyas y una nueva |
| Lo mío | Solo canciones tuyas |
| Por descubrir | Tres nuevas y una tuya |

- Lo que acabas de oír espera, lo que saltaste descansa una semana y lo que guardaste y no oyes desde hace un mes vuelve antes. Nunca suenan seguidas dos canciones del mismo artista si hay otra opción.
- Sin conexión, solo entran las canciones que están en el dispositivo.
- Cambiar de modo mientras suena cambia también la música.

### El minirreproductor

Una cápsula con la portada redonda, el título y el artista, la salida de audio, la marca de guardada y pausa ([PlaybackDock.js](src/playback/PlaybackDock.js)).

- **El icono de la salida es el aparato que suena**: teléfono, AirPods, auriculares, coche, altavoz o televisión ([audioRoute.js](src/playback/audioRoute.js)). Un coche sin CarPlay es un Bluetooth más, así que se reconoce por su nombre; lo que no se reconoce son unos auriculares. Lo cuenta el módulo nativo [folio-audio-route](modules/folio-audio-route), que solo está en la app compilada: en Expo Go el icono es siempre el altavoz.

- **La línea de progreso** es el propio borde de la cápsula: sube por la curva de los dos extremos hasta el 30 % de la altura y avanza al mismo ritmo en la curva que en la recta ([dockLine.js](src/playback/dockLine.js)).
- **Mientras carga**, un anillo gira alrededor del botón. Solo hay aviso escrito si algo falla.
- **Donde no hay sitio**, quedan la portada, el título y pausa.

### Los menús de opciones

Un panel de cristal junto al dedo, sobre la página oscurecida, sin título ([GlassMenu.js](src/components/GlassMenu.js)). Se abre al mantener pulsada una portada o una fila, o con «…».

- Lleva como mucho siete opciones, con el icono delante. Lo menos frecuente está en «Más opciones».
- Se abre hacia el centro de la pantalla y nunca se sale de ella ([menuPlace.js](src/components/menuPlace.js)).
- Es una capa de la app, no una ventana del sistema, para que una hoja pueda abrirse justo después.

### El reproductor

Los controles miden siempre lo mismo, y la portada ocupa lo que queda ([layout.js](src/theme/layout.js)).

- **De arriba abajo.** Portada, dos cápsulas (Sonido y Estribillo), título con sus tres botones redondos, barra gruesa con los tiempos y el formato, tres controles y las herramientas: la cola a la izquierda, la salida y el temporizador en el centro y la letra a la derecha. Los botones son planos y translúcidos, sin cristal, porque el fondo ya lleva los colores de la portada.
- **Volumen.** Una barra bajo los controles, que se quita en Ajustes. En la app compilada es el volumen del teléfono ([systemVolume.js](src/playback/systemVolume.js)): mientras está a la vista, sigue a los botones físicos y el aviso del sistema no aparece. En Expo Go regula un volumen propio de la app, que se suma al del teléfono. Un toque sube o baja un paso; para más, se arrastra.
- **Aleatorio y repetir** están arriba en la cola, que es lo que ordenan. La última fila que asoma se ve a medias, para que se note que hay más.
- **Los avisos** ocupan el sitio de las cápsulas mientras se leen, y nunca muestran un error técnico. Si suena el vídeo porque no llega el audio, tocar el aviso explica por qué.
- **Estribillo** solo aparece si la letra sincronizada tiene al menos dos versos seguidos que se repiten (`chorusTimes`).
- **Portada hasta los bordes.** Mide como mucho 1,42 veces el ancho y el 66 % del alto, y llega por detrás del título, ya fundida. En un teléfono bajo sube con los controles, así que el título nunca cae sobre la parte clara.
- **Portada enmarcada.** Se usa en la radio, con «Reducir transparencia» y sin «Fondo según la portada». Es tan ancha como los controles.
- **Teléfonos bajos.** Primero se juntan los espacios y solo después se reduce la portada. Con la portada hasta los bordes, eso ocurre por debajo de 720 puntos de alto disponible.

[layout.test.mjs](tests/layout.test.mjs) comprueba en once tamaños de teléfono que todo cabe. Si cambias la altura de un control, actualiza `regularPlayer` y `tightPlayer` en ese archivo.

## Accesibilidad

- **Texto.** Crece con el sistema. El tamaño fijo queda para imágenes que se comparten, portadas diseñadas e iniciales de avatar. Algunos textos en sitios estrechos crecen con un límite.
- **Lector de pantalla.** Todo botón con solo un icono tiene nombre. Los cambios importantes se anuncian. Las listas que se ordenan arrastrando ofrecen también las acciones de subir y bajar.
- **Color.** Nunca es la única señal: lo elegido cambia también de forma, de relleno o de texto.
- **Gestos.** Todo lo que se hace deslizando tiene también un botón o una opción de menú.
- **Transparencia y contraste.** Con «Reducir transparencia» o «Aumentar contraste», todo el cristal pasa a ser opaco. Android solo ofrece el segundo. Los dos están también en Ajustes › Accesibilidad, para usarlos solo en la app.
- **Más ayudas en Ajustes › Accesibilidad.** Letra de canciones más grande, controles del reproductor más grandes, avisos que duran el triple y anunciar la canción que empieza.
- **Filas.** Con el lector de pantalla, cada canción ofrece sus acciones sin abrir el menú: a continuación, a la cola, favorita y opciones.

## Antes de dar por buena una pantalla

1. ¿Se entiende en dos segundos qué se puede hacer y cuál es la acción principal?
2. ¿Cabe a 320 puntos de ancho y con la letra al 200 %?
3. ¿Se lee en los tres temas y sobre una portada blanca?
4. ¿Todo lo que se toca mide al menos 44 puntos en iPhone y 48 en Android?
5. ¿Tiene su versión de cargando, vacía, sin conexión y con error?
6. ¿Funciona con «Reducir movimiento», «Reducir transparencia» y el lector de pantalla?
7. ¿El último elemento de la lista queda por encima de la barra y del minirreproductor?
8. ¿Usa colores, letra y espacios del tema, sin valores escritos a mano?
