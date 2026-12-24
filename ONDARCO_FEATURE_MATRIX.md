# Ondarco: matriz de funciones

23 de diciembre de 2026. Qué hace la app en cada sistema y cómo se ha comprobado.

Los otros informes: [auditoría](ONDARCO_AUDIT.md), [sistema de diseño](ONDARCO_DESIGN_SYSTEM.md) y [plan técnico e informe final](ONDARCO_TECHNICAL_PLAN.md).

## Cómo leerla

«Sí» quiere decir que la función está hecha. Si tiene un límite, está escrito en la misma celda. La última columna dice cómo se ha comprobado:

| Marca | Qué significa |
| --- | --- |
| **Prueba** | La vigila una prueba automática, que se repite con `npm test` |
| **Web** | Se ha visto dibujada en una versión web de prueba, con datos de ejemplo |
| **Antes** | Funcionó en un emulador de Android con [una versión anterior](docs/VALIDACION.md) |
| **Código** | Solo se ha leído el código |

**Nada se ha probado en un teléfono real en esta revisión.** Qué mirar, y en qué orden, está en [la lista para teléfonos](ONDARCO_TECHNICAL_PLAN.md#prueba-en-teléfonos).

Las tablas describen la app compilada. En Expo Go faltan los botones anterior y siguiente de la pantalla de bloqueo, la portada animada, el selector de salida de audio, su icono según el aparato y la barra que mueve el volumen del teléfono. Además, la barra del iPhone puede no recogerse en las fichas de artista, álbum y playlist.

## Fuentes de música

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Catálogo principal, de YouTube Music. En la app aparece como «Catálogo», por decisión tuya | Sí | Sí | Prueba, Web |
| Vídeo de YouTube cuando no entrega el sonido | Sí, con la app abierta | Sí, con la app abierta | Prueba |
| Audius | Sí | Sí | Prueba, Antes |
| Radio en directo | Sí | Sí | Prueba, Web |
| Créditos y portadas de MusicBrainz y Cover Art Archive | Sí | Sí | Prueba |
| Deezer, para buscar si falla el catálogo | Sí | Sí | Prueba |
| Letras de LRCLIB y, si no las tiene, del catálogo | Sí | Sí | Prueba, Web |
| Tus archivos: MP3, M4A, AAC, WAV y FLAC | Sí | Sí | Prueba, Antes |

## Reproducción

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Reproducir, pausar, cambiar de canción y mover la posición | Sí | Sí | Prueba, Web, Antes |
| Cola: lo que añades a mano suena primero. Se ordena, se vacía y se guarda como playlist | Sí | Sí | Prueba, Web |
| Aleatorio, repetir todo y repetir una | Sí | Sí | Prueba, Web |
| Aleatorio inteligente: tu playlist con canciones parecidas | Sí | Sí | Prueba |
| La siguiente canción se prepara antes de que acabe la que suena | Sí | Sí | Prueba |
| Fundido entre canciones de 3, 6, 9 o 12 segundos | Sí | Sí | Prueba, Web |
| Volumen parecido entre canciones | Sí, con las del catálogo principal | Sí, con las del catálogo principal | Prueba |
| Velocidad de 0,5× a 2× sin cambiar el tono | Sí | Sí | Prueba, Web |
| Temporizador de 5 a 90 minutos, o hasta que acabe la canción | Sí | Sí | Web |
| Recuperar la canción, la cola y la posición al volver a abrir | Sí | Sí | Prueba, Antes |
| Seguir donde lo dejaste en grabaciones de más de 20 minutos | Sí | Sí | Prueba |
| Seguir con música parecida cuando se acaba la cola | Sí | Sí | Prueba |
| Visualizador | Sí, con tus archivos y con Audius | No | Prueba |

## Integración con el teléfono

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Seguir sonando con la pantalla apagada | Sí | Sí | Código, Antes |
| Portada, título, posición y pausa en la pantalla de bloqueo | Sí | Sí, también en las notificaciones | Código, Antes |
| Anterior y siguiente en la pantalla de bloqueo | Sí | Sí, y además saltos de 10 segundos | Código |
| Portada animada en la pantalla de bloqueo | Sí, desde iOS 26 | No | Código |
| Pausar con una llamada y seguir después | Sí | Sí | Código, Antes |
| Botones de los auriculares | Sí | Sí | Código |
| Elegir altavoz, auriculares o AirPlay | Sí, con el selector de Apple | Sí, desde Android 14. Antes explica cómo hacerlo | Código, Antes |
| Icono de la salida según el aparato: AirPods, auriculares, coche… | Sí | Sí | Prueba; falta verlo en un teléfono |
| Barra de volumen que mueve el del teléfono y sigue a sus botones | Sí | Sí; sin el aviso del sistema, desde Android 9 | Código; falta verlo en un teléfono |
| Lo que suena en la Dynamic Island | Sí, lo muestra el propio iOS | No existe | Código |
| Vibración al tocar, con su ajuste | Sí | Sí | Código |
| Menú de compartir del sistema | Sí | Sí | Código |
| Abrir enlaces `ondarco://` | Sí | Sí | Prueba |

## Navegación

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Cuatro pestañas, cada una con su historial y su posición | Sí | Sí | Web |
| Barra inferior | La del sistema | Propia, con cristal | Prueba, Web |
| La barra se recoge al bajar por una lista | Sí, desde iOS 26 | Sí | Prueba |
| Minirreproductor | En la barra desde iOS 26. Antes, encima de ella | Encima de la barra | Prueba, Web |
| Deslizar el minirreproductor para cambiar de canción o abrir el reproductor | Sí | Sí | Prueba, Antes |
| Volver deslizando desde el borde izquierdo | Sí | Sí, y con el botón Atrás | Código |
| Barra lateral en tablet | Sí, en iPad | Sí, desde 760 puntos de ancho | Prueba, Web |
| En horizontal | Sí | Sí. Con 360 puntos de alto, la última fila del reproductor sale con el borde cortado | Prueba, Web |

## Inicio

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Saludo, filtros por ánimo, seguir escuchando y accesos directos | Sí | Sí | Web |
| «Tu onda» en tres modos: equilibrada, solo lo tuyo o por descubrir | Sí | Sí | Prueba, Web |
| Canciones parecidas a la última y mezclas: Daylist, Descubrimiento semanal y Radar | Sí | Sí | Prueba, Web |
| Tus playlists y lo último que añadiste | Sí | Sí | Prueba, Web |
| Estantes por género, radios de artistas y «Porque escuchaste» | Sí | Sí | Web |
| Tus artistas, sus novedades y artistas parecidos | Sí | Sí | Web |
| Éxitos, lanzamientos y ánimos para quien acaba de llegar | Sí, hasta que escuchas algo | Sí, hasta que escuchas algo | Código |

## Buscar

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Canciones, álbumes, artistas, playlists y emisoras | Sí | Sí | Prueba, Web |
| Resultados sin repetir entre catálogos | Sí | Sí | Prueba |
| Búsquedas recientes, y una propuesta si escribes mal un nombre | Sí | Sí | Prueba, Web |
| Géneros con su color | Sí | Sí | Web |
| Avisos propios cuando no hay resultados o no hay conexión | Sí | Sí | Código |

## Biblioteca

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Playlists, canciones, álbumes, artistas y archivos, en cuadrícula o en lista | Sí | Sí | Web |
| Ordenar, buscar dentro y filtrar por artista | Sí | Sí | Prueba, Web |
| Crear una playlist con portada automática, diseñada o con una imagen tuya | Sí | Sí | Prueba, Web |
| Carpetas, fijar arriba, ordenar a mano y quitar repetidas | Sí | Sí | Prueba |
| Duplicar una playlist y añadirle sugerencias | Sí | Sí | Código |
| Seleccionar varias canciones a la vez | Sí | Sí | Web |
| Las filas se deslizan a su sitio al añadir o quitar algo | Sí | Sí | Prueba, Web |
| Importar desde YouTube, YouTube Music o Spotify, y actualizar después | Sí. De Spotify, 100 canciones por enlace | Sí. De Spotify, 100 canciones por enlace | Prueba |
| Importar desde un archivo CSV o con un código QR | Sí | Sí | Prueba |
| Compartir una playlist con un enlace, un QR (unas 140 canciones) o como texto | Sí | Sí | Prueba |
| Importar tus archivos con su portada | Sí | Sí | Prueba, Antes |
| Sin conexión, ver solo lo que suena sin internet | Sí | Sí | Prueba |

## Artista, álbum y playlist

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Imagen hasta los bordes que da color a la página | Sí | Sí | Prueba, Web |
| El nombre pasa a la fila superior al bajar | Sí | Sí | Web |
| Reproducir, aleatorio, guardar, seguir y compartir | Sí | Sí | Web |
| Artista: populares, discografía, parecidos e información | Sí | Sí | Prueba, Web |
| Tus cifras con ese artista | Sí | Sí | Prueba |

## Reproductor y letra

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Portada hasta los bordes, con movimiento suave | Sí | Sí | Prueba, Web |
| Todo cabe en la pantalla, del iPhone SE al Pro Max | Sí | Sí, desde 360 puntos de ancho | Prueba, Web |
| Deslizar la portada para cambiar de canción y bajar para cerrar | Sí | Sí | Prueba |
| Cola, sonido, temporizador, modo coche y letra | Sí | Sí | Web |
| Modo coche con la pantalla siempre encendida | Sí | Sí | Web |
| Información y créditos de la canción | Sí | Sí | Código |
| Compartir la canción como imagen | Sí | Sí | Código |
| Letra que sigue a la música, por versos o por palabras | Sí | Sí | Prueba, Web |
| Tocar un verso para ir a él | Sí | Sí | Prueba, Web |
| Letra a pantalla completa | Sí | Sí | Código |
| Elegir versos y compartirlos como imagen | Sí | Sí | Prueba |
| Avisos distintos: no hay letra, falló la carga o no hay conexión | Sí | Sí | Prueba, Web |

## Perfil y Ajustes

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Tiempo de música, reproducciones y artistas | Sí | Sí | Prueba, Web |
| Artistas, canciones, álbumes y géneros más escuchados, cada uno una sola vez | Sí | Sí | Prueba, Web |
| Gráfico de actividad por día, semana y mes | Sí | Sí | Prueba, Web |
| Historial por días | Sí | Sí | Prueba |
| «Tu resumen» del año, en vertical, en horizontal y en tablet | Sí | Sí | Prueba, Web |
| Nombre y foto | Sí | Sí | Código |
| Temas claro, oscuro, AMOLED y el del sistema | Sí | Sí | Prueba, Web |
| Elegir qué hace deslizar una canción a cada lado | Sí | Sí | Prueba |
| Calidad de audio y ahorro de datos | Sí | Sí | Código |
| Sesión privada de 6 horas y canciones ocultas | Sí | Sí | Prueba |
| Borrar el historial y las estadísticas | Sí | Sí | Prueba |
| Guardar una copia, restaurarla y exportar tus datos | Sí | Sí | Prueba |

## Accesibilidad

| Función | iPhone | Android | Comprobación |
| --- | --- | --- | --- |
| Nombres para el lector de pantalla y alternativas a cada gesto | Sí, VoiceOver | Sí, TalkBack | Código |
| Tamaño de letra del sistema | Sí | Sí | Prueba |
| Reducir movimiento, también desde Ajustes | Sí | Sí | Prueba |
| Reducir transparencia | Sí | Android no lo tiene | Prueba |
| Aumentar contraste | Sí | Sí, con «Texto de alto contraste» | Prueba |
| Contraste de 4,5:1 en los textos de los tres temas | Sí | Sí | Prueba |
| Zona táctil mínima | 44 puntos | 48 puntos | Prueba |

## Qué se puede mejorar

- **iPad.** La app ocupa siempre la pantalla completa. [Hay que cambiarlo](ONDARCO_TECHNICAL_PLAN.md#ipad) antes de compilar con Xcode 27.
- **Android.** El gesto Atrás funciona, pero sin enseñar la pantalla a la que vuelves.
- **Borrar todo.** Se borra por partes. Falta un botón que lo haga de una vez.

## Qué no hay

| Función | Situación |
| --- | --- |
| Widgets, Live Activities, Siri, Atajos y Spotlight | Se pueden añadir. [Los motivos para esperar](ONDARCO_TECHNICAL_PLAN.md#capacidades-nativas-investigadas) están en el plan técnico |
| Órdenes de voz propias en el modo coche | No tiene. En iPhone dependerían del paquete de Siri, que sigue en alfa |
| CarPlay | Necesita un permiso que concede Apple. El modo coche es una pantalla del teléfono |
| Android Auto | Necesita un catálogo que Expo Audio no publica |
| Ecualizador | Expo Audio no lo ofrece |
| Visualizador en Android | El sistema exige permiso de micrófono, que la app no pide |
| Nombre de la canción en la radio | Expo Audio no entrega ese dato |
| Descargar canciones de los catálogos | No lo permiten |

Los motivos, con más detalle, están en [la auditoría](ONDARCO_AUDIT.md#qué-no-es-posible-hoy).
