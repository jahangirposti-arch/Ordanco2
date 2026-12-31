# Ondarco 3.0.0 · informe

31 de diciembre de 2026. Los cambios están en la carpeta del proyecto, encima de `b15b434`, **sin commit**.

Cada cosa lleva uno de estos estados:

- **Visto**: usado en la app de verdad, en la compilación de Android (emulador con Android 17) o en la ventana de Windows.
- **Con pruebas**: lo cubren pruebas automáticas, pero no se ha visto en pantalla.
- **Sin ver**: está programado y no se ha podido comprobar.

**Nada de iPhone se ha visto funcionar.** Desde Windows no se puede compilar para iOS. Solo se ha comprobado que su JavaScript se empaqueta sin errores.

## 1. Problemas encontrados

| Problema | Qué se hizo | Estado |
| --- | --- | --- |
| **Reproducción** | | |
| Algunas canciones sonaban con el audio del videoclip: gente hablando, intros, cortes | Se busca la grabación del disco y suena esa. Si no la hay, sigue el vídeo. En el menú de la canción se puede elegir | Visto en Windows |
| Una canción podía quedarse cargando para siempre si se cortaba la conexión | El reproductor detecta el atasco, espera a que vuelva la red y sigue en el mismo segundo | Con pruebas |
| En Android, «Atrás» cerraba la app y la música si se había abierto desde una notificación | La app pasa a segundo plano y la música sigue | Visto en Android |
| «Siguiente» después de «Anterior» no volvía a la canción que habías dejado | La cola la recuerda | Con pruebas |
| Al cerrar el modo coche o mesilla se pasaba por Inicio | Vuelve directo a «En reproducción» | Visto en Android |
| **Catálogo** | | |
| MusicBrainz parecía apagado: cuando está lleno rechaza la mitad de las peticiones, y un solo rechazo se tomaba por una caída | Las preguntas van en fila, a su ritmo, y se repiten | Visto con el servicio real |
| La interfaz nombraba YouTube, Audius, Deezer y otros | Ningún texto visible ni leído en voz alta los nombra, y una prueba impide que vuelvan | Visto en Android y Windows |
| Ajustes daba por «activas» fuentes que no había comprobado | «Estado del catálogo» pregunta a cada parte y enseña lo que responde | Visto en Android y Windows |
| **Interfaz** | | |
| Android no tenía cristal, solo tintes planos | Módulo nativo que desenfoca y curva lo que hay detrás | Visto en Android |
| Dos tipos de menú de opciones y tres de hoja | Un solo menú y una sola hoja, de cristal | Visto en Android y Windows |
| En iPhone, «Añadir a una playlist» salía sin Liquid Glass porque era una hoja del sistema, que es opaca | Usa la misma hoja de cristal que el resto | **Sin ver en iPhone** |
| Las páginas se abrían tras medio segundo de parón y aparecían ya crecidas | Al abrir solo se prepara lo que cabe en pantalla | Visto en Android y Windows |
| Los tres botones de Android tenían una franja blanca bajo una app oscura | Van sobre la app, claros u oscuros según lo que haya debajo | Visto en Android |
| Con letra al 160 %, la biblioteca dejaba una portada por fila y el mini reproductor cortaba el artista | Las medidas siguen al tamaño de la letra | Visto en Android |
| **Sincronización** | | |
| La clave estaba en texto plano, era la misma para todos los móviles y un mensaje antiguo se podía repetir | Ver el punto 7 | Visto entre Android y Windows |
| Con dos móviles escuchando a la vez se perdían escuchas de uno | La mezcla las suma | Con pruebas |
| Un código caducado desenlazaba el PC que ya funcionaba | El móvil no suelta su PC hasta que el nuevo contesta | Visto en Android |
| Si salías a cambiar de Wi‑Fi, se quedaba en «Buscando el PC…» para siempre | La búsqueda sigue al volver | Visto en Android |

## 2. Cambios realizados

- **Cristal.** Solo en lo que flota: barra, mini reproductor, menús, hojas y avisos. En iOS 26 es el de Apple. En Android 13 o posterior es uno propio, dibujado en vivo (en Android 12 solo desenfoca). En Windows, desenfoque con curvatura. Se vuelve opaco con «Reducir transparencia», con más contraste o en móviles con poca memoria.
- **Un solo catálogo.** Búsqueda, fichas, radio y letras se presentan como una sola cosa.
- **Modo coche y mesilla.** Ahora son uno: reloj grande, portada y teclas enormes. Sale solo al dejar el móvil tumbado y cargando, y se puede quitar en Ajustes.
- **Ficha y créditos.** Una tarjeta de cristal con lo esencial: quién la canta, la escribe y la produce, su disco y su fecha.
- **Medidas en un solo sitio.** Duraciones, muelles, colores y tamaños salen de [tokens.js](../src/theme/tokens.js), y una prueba impide tiempos sueltos.
- **Versión 3.0.0 fija.** Es la que escribes en [app.json](../app.json). Ninguna compilación la cambia, tampoco la del IPA, que se llama siempre `Ondarco-3.0.0-unsigned.ipa`. Por dentro cada una lleva su número, que la app no enseña.

## 3. Pantallas rediseñadas

| Pantalla | Qué cambia |
| --- | --- |
| Géneros y momentos | Baldosas con dibujo propio, y página con el mismo dibujo a toda pantalla |
| Carpetas | Página con las portadas de protagonistas, como la de un álbum |
| Fichas de disco y artista | En español, más cortas y ordenadas |
| Créditos de la grabación | Tarjeta de cristal, minimalista |
| Modo coche y mesilla | Una sola pantalla, de pie o tumbada |
| Ajustes → Estado del catálogo | Página nueva |
| Menús, «Añadir a una playlist», nueva playlist, selector de canciones y avisos | El mismo cristal en todos |

Inicio, Buscar, Biblioteca, Perfil y el resto de Ajustes conservan su organización. En ellas cambian el cristal, las animaciones, algunos textos y los fallos de la tabla anterior.

## 4. Animaciones

| Animación | Android | Windows |
| --- | --- | --- |
| Un álbum, playlist, mezcla, carpeta o género sale de su portada y vuelve a ella | Visto | Visto |
| Cambiar de canción arrastrando la portada o el mini reproductor, con la siguiente asomando | Visto | No aplica |
| El mini reproductor crece hasta el reproductor y vuelve, siguiendo el dedo (ya existía; ajustada) | Visto | No aplica |
| Menús que salen del botón pulsado, y hojas que se bajan con el dedo | Visto | Visto, sin arrastre |
| Onda del logo al marcar una favorita | Visto | Visto |
| Las filas llegan al cambiar entre cuadrícula y lista | Visto | Visto |

En iPhone están programadas y sin ver. Con «Reducir movimiento», los desplazamientos pasan a ser fundidos.

## 5. Funciones corregidas

Las de la tabla del punto 1, y además:

- El tamaño mínimo de letra no funcionaba en Android, y los títulos largos se cortaban sin puntos suspensivos.
- En Android, el reproductor y la notificación podían no coincidir mientras una canción cargaba.
- Quitar la app de recientes y volver a abrirla podía enseñar una biblioteca antigua y guardarla encima de la nueva.
- Los nombres de las emisoras de radio salían con restos técnicos.

## 6. Rendimiento

Medido en el emulador, con la versión de antes y la final, dos veces cada una y con los mismos toques. El emulador usa la tarjeta gráfica del PC: las cifras sirven para comparar, no dicen cómo irá tu móvil.

| Android | Antes | Ahora |
| --- | --- | --- |
| Desplazar Inicio, fotograma típico | 28–34 ms | **26 ms** |
| Desplazar Inicio, tirones de más de 100 ms | 3–17 | **0** |
| Desplazar Biblioteca, fotograma típico | 105 ms | **24 ms** |
| Cambiar de pestaña, fotograma típico | 150 ms | **44 ms** |
| Abrir un álbum y volver, el 5 % más lento | 65–85 ms | **53–57 ms** |
| Arranque en frío | 0,80 s | 0,81 s (igual) |
| Memoria | 423–429 MB | 413–418 MB |

En Windows, abrir una lista de 30 canciones ocupa la app unos 195 ms; antes, 606. La batería y el uso de muchas horas no se han medido.

## 7. Seguridad

- **Claves en sitio seguro.** En Windows las cifra el propio sistema y en Android van al almacén de claves; las dos cosas están vistas. En iPhone van al llavero (sin ver). La clave antigua se borra de su sitio después de comprobar que la nueva se lee bien.
- **Emparejamiento.** Cada código sirve para un solo móvil y caduca a los cinco minutos. Después, cada móvil recibe su propia clave, que ninguna pantalla ha mostrado. Un código gastado se rechaza (visto).
- **Mensajes.** Cifrados y autenticados con AES‑256‑GCM. Uno repetido o antiguo no vale.
- **Conflictos.** Repetir una sincronización da el mismo resultado. Si los dos cambiaron lo mismo, la app dice cuál se quedó. En 260 simulaciones con cortes, repeticiones y varios móviles no se perdió nada.
- **Límites.** Quien grabe la Wi‑Fi durante el emparejamiento y además consiga el código podría leer esa primera conexión. Un archivo borrado en el PC justo después de un corte puede reaparecer una vez.

## 8. Compatibilidad

| | iPhone | Android | Windows |
| --- | --- | --- | --- |
| Pantallas principales | Sin ver | Visto, en los cuatro temas | Visto, en claro y oscuro |
| Cristal | Sin ver | Visto en Android 17; de la 12 a la 16, sin ver | Visto |
| Letra grande | Sin ver | Visto al 160 % | No aplica |
| Música en segundo plano | Sin ver | Visto en el emulador | Sin repetir en esta ronda |
| Sincronización | Sin ver | Visto | Visto |
| Bluetooth, llamadas y pantalla apagada | Sin ver | Sin ver en un teléfono | No aplica |
| Lectores de pantalla | Sin ver | Revisados los nombres, sin escucharlos | Revisados los nombres, sin escucharlos |

## 9. Pruebas

| Comprobación | Antes | Ahora |
| --- | --- | --- |
| Pruebas automáticas | 612 bien | **740 bien, ninguna mal** |
| Revisión de código y de tipos | Limpias | Limpias |
| Parches de librerías | — | Los 3 se aplican |

## 10. Compilaciones

| Compilación | Resultado |
| --- | --- |
| Android, versión final para emulador (x86_64) | Correcta, instalada y usada |
| Android para tu teléfono (ARM64) | No hecha |
| Instalador de Windows | Correcto: `desktop/dist/Ondarco-Setup-3.0.0.exe`. Contiene exactamente los archivos probados. No lo he ejecutado, para no tocar tu Ondarco ni tu biblioteca |
| iPhone | Solo se ha empaquetado su JavaScript. **La app no se ha compilado** |

## 11. Lo que queda

1. **iPhone.** Hay que probarlo entero en el tuyo, empezando por «Añadir a una playlist», las páginas que salen de su portada, el modo coche y mesilla y la sincronización. Si lo abres desde el PC basta con recargar. Para que la clave de sincronización pase al llavero hace falta compilar la app de nuevo; hasta entonces sigue donde estaba.
2. **De dónde sale el sonido.** El audio del catálogo principal se sigue obteniendo por una vía no oficial que las condiciones de ese servicio no permiten. No la he ampliado. La alternativa autorizada está en Ajustes → Estado del catálogo → «Reproducir siempre en vídeo». Está apagada porque necesita el vídeo a la vista. **Dejarla encendida o no es decisión tuya.**
3. **Avisos de Android.** Son opacos: van en una ventana del sistema que no puede ver lo que tiene detrás.
4. **Marca del vídeo oficial.** Ese reproductor lleva el logo de su servicio y no se puede tapar. Algunas portadas de playlists también lo llevan dibujado.
5. **Instalador sin firmar.** Windows avisará al abrirlo. Quitar ese aviso pide un certificado de pago.
6. **`npm audit`** da tres avisos moderados que ya estaban.
7. **`Listener.js` y `usePlayback.js`** siguen siendo muy grandes. Partirlos ahora era más riesgo que mejora.

## Cómo volver atrás

Nada tiene commit. Guárdalo primero:

```
git add -A
git commit -m "Ondarco 3.0.0"
```

Para abrir la app de antes, sácala a otra carpeta y deja esta como está:

```
git worktree add ../Ondarco-anterior b15b434
cd ../Ondarco-anterior
npm ci
```

No vuelvas a `b15b434` dentro de esta misma carpeta. Esa versión guardaba los archivos de `.claude`, que ahora git ignora, y al regresar los borraría del disco.

En esta carpeta también están los cambios de otra sesión tuya (el fundido entre temas) y falta el vídeo de WhatsApp, que ya estaba borrado cuando empecé.
