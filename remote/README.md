# El archivo que arregla la app sin instalar nada

Todas las copias de Ondarco leen `lifeline.json` de este repositorio: dos veces al día y, además, en cuanto YouTube les falla.
Cambias el archivo, lo subes a `main` y a los pocos minutos lo tienen todos, en iPhone, Android y Windows. No hace falta una
versión nueva.

Solo contiene datos. Un error de escritura no rompe nada: lo que la app no entiende lo ignora y sigue como estaba.

## Lo que la app ya hace sola

No tienes que tocar este archivo para esto:

1. Si YouTube Music rechaza la versión con la que se presenta la app, busca la versión actual y lo intenta otra vez.
2. Si la búsqueda sigue fallando o tarda más de 5 segundos, busca en Deezer y en la página normal de YouTube.
3. Si no llega el sonido, busca la misma grabación en los archivos de cada uno, en Audius y en los sitios de `sources`. Si no
   está y YouTube responde, se abre su reproductor de vídeo. Si no hay nada más, suena el fragmento de 30 segundos de Deezer.

## Lo que puedes cambiar

| Campo | Para qué sirve | Ejemplo |
|---|---|---|
| `notice` | Un aviso que cada persona ve una vez. Con otro `id`, se ve otra vez. | `{ "id": "2027-01-fallo", "text": "Hoy la búsqueda va por Deezer." }` |
| `youtube.off` | `true` deja de usar YouTube del todo y pasa a la reserva. | `true` |
| `youtube.music` | La versión con la que se presenta la búsqueda. | `"1.20261213.16.00"` |
| `youtube.audio` | La lista de aplicaciones de YouTube con las que se pide el sonido. Sustituye a la que trae la app. | La de `src/services/youtubeAudio.js`, con las versiones nuevas |
| `sources` | Otros sitios donde buscar el sonido de una canción. | Abajo |
| `addresses` | Otras direcciones donde leer este archivo, por si el repositorio cambia de sitio. Ponlas antes de mudarlo. | `["https://ejemplo.org/lifeline.json"]` |

## Añadir un sitio con música

Tiene que ser un servicio que te deje usar su música, con una búsqueda pública que responda en JSON por `https`. Se rellena así:

```json
{
  "id": "mi-sitio",
  "name": "Mi sitio",
  "search": "https://api.ejemplo.org/songs?q={query}",
  "list": "data.results",
  "fields": { "title": "title", "artist": "user.name", "duration": "length", "id": "id" },
  "stream": "https://api.ejemplo.org/songs/{id}/audio"
}
```

- `search` admite `{query}` (título y artista), `{title}` y `{artist}`.
- `list` es dónde está la lista de canciones dentro de la respuesta. Se deja vacío si la respuesta es la propia lista.
- `fields` dice dónde está cada dato de una canción. Si la dirección del sonido viene ahí mismo, pon su sitio en
  `fields.stream` y quita `stream`.
- `milliseconds: true` si la duración viene en milisegundos.
- `link` si `stream` no devuelve el sonido sino otro JSON: dónde está la dirección dentro de él.

La app solo acepta una canción si coinciden el título, el artista y la duración, con 3 segundos de margen.
