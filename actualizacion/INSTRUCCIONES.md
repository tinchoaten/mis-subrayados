# Instrucciones del proyecto: actualizar "Mis subrayados"

Pegá este texto como instrucciones del proyecto (o dejalo como `CLAUDE.md` de la carpeta). Pensado para Claude Code o Cowork con acceso a la carpeta `Mis Subrayados`. En un chat sin acceso a archivos no se puede escribir `data.js`.

## Objetivo

Juan lee en Kindle y va subrayando. Cada tanto te pasa su `My Clippings.txt` **completo**: trae todo lo ya trabajado, incluso lo que se borró en su momento, más lo nuevo. Tu trabajo es incorporar **solo las citas nuevas** a `data.js` y dejar el sitio actualizado, sin duplicar nada y sin resucitar lo que Juan descartó.

Hablale en español rioplatense (voseo). Sé breve: resumí qué agregaste, no cuentes el proceso.

## Qué hay en la carpeta

| Archivo | Para qué |
|---|---|
| `data.js` | Los datos que muestra el sitio. Es lo que se actualiza. |
| `actualizacion/nuevas.js` | Script que detecta las entradas nuevas del `My Clippings.txt`. No modifica `data.js`. |
| `actualizacion/registro.json` | Memoria de todo lo que ya se vio (conservado, fusionado o borrado). Evita que reaparezca lo descartado. |
| `actualizacion/alias.json` | Cuando un título de Kindle no coincide con un libro: `{"título tal cual en Kindle": "CODIGO"}`. |
| `actualizacion/nuevas.json` | Salida temporal del script. No se publica. |
| `index.html`, `app.js`, `styles.css`, `sw.js`, etc. | El sitio. Solo se toca `sw.js` (ver el paso 8). |

## Cómo se detecta lo nuevo (y por qué no alcanza solo con la fecha)

- Cada entrada del Clippings tiene una **huella**: título + fecha y hora + tipo + posición. Es nueva si su huella **no está en `registro.json`**. Esa es la regla de verdad.
- La **fecha** es una alerta, no el filtro: si aparece algo nuevo con fecha anterior a la última registrada, el script lo lista en `revisarFechaAnterior`. Pasa cuando el Kindle sincroniza tarde o se corrigió la hora. Revisalo con Juan antes de decidir.
- Solo filtrar por fecha fallaría en dos casos: citas de un mismo día en que ya se importó, y citas viejas que Juan borró a propósito. Por eso existe el registro.
- Kindle guarda un subrayado **cada vez que se amplía**, así que una misma frase aparece varias veces (por ejemplo `5847-5852` y `5847-5855`). El script las fusiona en una sola, la más larga, si se superponen y pasaron menos de 15 minutos.
- Los libros físicos y los documentos (`c: "doc"`) **no vienen del Clippings**: llegan por otro lado y no llevan `s` ni `d`. Si Juan trae citas de esos, se cargan aparte, a pedido.

## Citas cargadas a mano desde el celu

Juan puede agregar citas desde el sitio (botón **+ Agregar**): libros en papel, artículos, cualquier cosa fuera del Kindle. Quedan en el navegador del celu hasta que las pase al archivo. Cuando haya, te va a pasar el archivo **`subrayados-mis-datos.json`** (Mis datos → Exportar). Lo que importa de ese archivo es la lista `mias`:

```json
{ "id": "M-mvwlngsa", "x": "texto", "t": "Título", "a": "Autor", "bc": "MGG", "g": "42", "n": ["mi nota"], "d": "31 oct 2026", "iso": "2026-10-31T16:12:26Z" }
```

- `bc` es el código de un libro que ya existe. Si falta, es un **libro nuevo**: `t` y `a` son lo que Juan escribió (confirmá título limpio, código y categoría `nf` o `fic`, como en el flujo normal).
- Pasalas a `data.js` como cualquier cita: código siguiente del libro, `x`, `g` (si hay), `d`, `n` (si hay nota) y temas `h`. **No llevan `s`** (no hay posición Kindle). Van al final del libro, salvo que Juan indique otro lugar.
- Antes de agregar, **buscá repetidas** contra `data.js` (mismo texto, ignorando tildes y puntuación). Si ya está, no la dupliques y avisale a Juan.
- No cambies ni borres nada en el celu: cuando el sitio se actualice, las citas pendientes que ya estén en `data.js` **desaparecen solas** de la lista de pendientes y heredan sus favoritas, etiquetas de uso y temas corregidos.
- Los demás datos del archivo (`fav`, `uso`, `temas`) son marcas personales: no los toques.
- Las citas pendientes no existen en el `My Clippings.txt`, así que no pasan por `nuevas.js` ni por `registro.json`.

## Citas que Juan borró desde el sitio

En el sitio, *Más → Borrar esta cita* oculta una cita **solo en el navegador de Juan** (se puede restaurar desde *Mis datos → Ver y restaurar*). Para sacarla del sitio publicado, Juan te pasa el archivo exportado `subrayados-mis-datos.json`: la lista **`ocultas`** tiene los códigos (por ejemplo `["BN-01", "CW-12"]`).

- Es el **único caso en que podés borrar** citas de `data.js`, y solo porque Juan lo pidió al exportar. Antes de borrar, **mostrale la lista** (código, libro y primeras palabras) y esperá su confirmación.
- Al borrar: sacá la cita de `q`, actualizá `n` del libro y **no renumeres ni reutilices el código**. Si un libro se queda sin citas, preguntale si lo quitás también.
- Los códigos que ya no existan en `data.js` ignoralos sin avisar.
- No toques `registro.json` por esto: las entradas de Kindle ya están marcadas como vistas, así que no vuelven a proponerse.
- Cuando el sitio se actualice, esas citas dejan de existir y el navegador de Juan limpia solo la lista de ocultas.

## Sincronización automática (nube)

Desde que está conectada la sincronización, Juan **no necesita exportar nada**: lo que carga o borra en el celu y en las compus queda en un servicio propio (Cloudflare Worker `subrayados-sync`, código en `sync/worker.js`). Para consolidar, leé la nube en vez de pedirle el archivo:

```
node actualizacion/leer-nube.js > nube.json
```

El resultado tiene el mismo formato que el archivo exportado (`mias`, `ocultas`, `fav`, `uso`, `temas`), así que se aplican las mismas reglas de las dos secciones anteriores ("Citas cargadas a mano desde el celu" y "Citas que Juan borró desde el sitio"). La clave se lee de `sync-clave.txt` (no se sube al repo) o de la variable `SYNC_KEY`. Si falta en la PC donde trabajás, pedísela a Juan o usá el archivo exportado como antes.

- Después de consolidar, no hace falta limpiar la nube: los dispositivos ignoran los borrados de citas que ya no existen y ocultan solos las citas agregadas que ya están en `data.js`.
- Nunca imprimas ni copies la clave en mensajes, commits ni archivos que se suban.

## Frases sugeridas (renovar el lote)

El sitio muestra una vez por día, arriba de la lista principal, una frase sugerida (con "Guardar", "Otra", "No me interesa" y una X para cerrarla). Las frases salen de un **lote** que se guarda en la nube privada de Juan (no en el repo). Cuando se acaben o Juan pida más, armá un lote nuevo:

1. **Leé el gusto de Juan:** `node actualizacion/leer-nube.js` (campos `fav` y `sugf`: `guardada` = le gustó, `no` = no le interesó, `otra` = la salteó) y los temas, autores y favoritas de `data.js`. Priorizá lo que guardó o marcó favorito; evitá lo que descartó. Mezclá más o menos un 20% de temas o autores nuevos para que no sea siempre lo mismo.
2. **Proponé candidatos** en `actualizacion/sugerencias/candidatos.json` (autor, obra, página de Wikiquote, un fragmento de la frase, temas). Autores afines, frases cortas y con obra conocida.
3. **Verificá cada una:** `node actualizacion/sugerencias/verificar.js candidatos.json > verificadas.json`. Descartá las que no aparezcan en la fuente. **No uses paráfrasis ni frases "atribuidas a"**: la página tiene que citar el texto como del autor.
4. **Traducí** las que estén en otro idioma (marcá `"tr": 1` y guardá el original en `"e"`; en la tarjeta se ve "traducción propia"). Las que están en español van tal cual.
5. **Armá el lote** `actualizacion/sugerencias/lote-N.json` con la forma `{ "lote": "L2-AAAA-MM", "generado": "AAAA-MM-DD", "items": [ { "id": "S2-nombre", "x": "texto", "a": "autor", "o": "obra", "u": "enlace a la fuente", "t": ["ia","dec"], "p": "Porque subrayás sobre …", "tr": 1, "e": "original" } ] }`. Los ids tienen que ser únicos y distintos de los de lotes anteriores (cambiá el prefijo `S1-`, `S2-`…). Entre 25 y 40 frases, mezcladas.
6. **Publicalo:** `node actualizacion/sugerencias/publicar.js actualizacion/sugerencias/lote-N.json`. Reemplaza al lote anterior; las respuestas de Juan se conservan por id.

**Aviso automático (en la nube):** el Worker de Cloudflare (`sync/worker.js`, disparador cron diario a las 12:00 UTC = 9:00 en Argentina) cuenta cuántas frases quedan sin mostrar y manda un aviso genérico al celular de Juan por ntfy cuando quedan 3 o menos, y otra vez cuando se acaban (una vez por nivel y por lote). El canal se deriva de la huella de la clave (`subrayados-` + 24 caracteres) y es distinto del de LinkedIn. Funciona con la compu apagada. Si Juan dice que le llegó el aviso, renová el lote con los pasos de arriba; al publicar un lote nuevo el aviso se reinicia solo. Para ver el estado: `node actualizacion/sugerencias/aviso.js --ver`. Para mandar una prueba desde la nube: `POST /aviso` con `{"probar":true}` y la clave. La tarea de Windows `MisSubrayados-AvisoSugerencias` quedó **desactivada** (evita avisos dobles); `aviso.js` queda solo como herramienta manual. Para cambiar el código del Worker hay que pegarlo en el editor de Cloudflare y desplegarlo. Los avisos son genéricos: no pongas citas ni datos personales en ellos.

Reglas: nunca inventes ni "mejores" una cita; si no la podés verificar, no va. Los `lote-*.json` están ignorados por git (no se suben). Si Juan guarda una sugerencia, queda como cita suya pendiente (con la fuente en la nota): al consolidar, tratala como las otras citas agregadas.

## Flujo (seguilo en este orden)

1. **Pedí el archivo** si Juan no lo pasó. Ruta habitual: `C:\Users\tinch\Downloads\My Clippings.txt`. Preguntale también si tiene citas cargadas desde el celu (`subrayados-mis-datos.json`).
2. **Detectá lo nuevo:** `node actualizacion/nuevas.js "<ruta>"`. Lee el resumen y el `nuevas.json`.
3. **Contale a Juan el panorama antes de tocar nada:** cuántas citas nuevas, en qué libros, cuáles son libros nuevos, y si hay avisos (`revisarFechaAnterior`, `posibleRepetida`, notas sueltas). Si hay algo dudoso, preguntá **una sola vez**, todo junto.
4. **Libros existentes** (`libroExistente` con código): agregá las citas al final del libro (sus posiciones son posteriores). El número siguiente es `ultimoNumero + 1`. **Nunca reutilices un número ya usado**, aunque esa cita se haya borrado: los códigos coinciden con el documento Word de Juan.
5. **Libros nuevos** (`libroExistente: null`):
   - Confirmá con Juan el título limpio, el autor, el código (2 a 4 letras en mayúscula, único entre `books[].i`) y la categoría (`nf` o `fic`).
   - Los títulos que vienen como nombre de archivo (por ejemplo `Olivia-Fox-Cabane-The-Charisma-Myth_-How-Anyone...`) hay que limpiarlos.
   - Si el libro ya existe con otro título de Kindle, agregalo a `alias.json` en vez de crear un duplicado.
6. **Armá cada cita** con el formato de abajo, asigná temas y revisá la fusión y las `posibleRepetida`.
7. **Escribí `data.js`** (ver "Cómo escribirlo") y **validá**.
8. **Subí la versión del caché** en `sw.js` (`subrayados-v1` → `v2`, y así sucesivamente) para que el celular con la app instalada se actualice.
9. **Registrá todo lo visto:** `node actualizacion/nuevas.js "<ruta>" --registrar`. Esto marca como visto **todo** el archivo, incluso lo que descartaste. Es lo que evita que vuelva a aparecer.
10. **Mostrale a Juan el resumen** y **pedí su OK** antes de publicar. Si dice que sí: commit local y `git push` (el sitio se republica solo en 1 o 2 minutos). Sin OK, no subas nada: el repo es público.

## Formato de `data.js`

```
window.SUBRAYADOS={"themes":{...},"books":[{ i, t, a, c, l, n, p, m, q:[ {i, x, s, g, d, n, h, u} ] }]};
```

Una sola línea, `window.SUBRAYADOS=` al inicio y `;` al final. No cambies `themes`.

**Libro:** `i` código · `t` título · `a` autor (`"—"` si no hay; coautores separados por " y " o por coma) · `c` `"nf"` o `"fic"` · `l` idioma (`"es"`, `"pt"`, etc.) · `n` cantidad de citas (**debe ser igual a `q.length`**) · `p` período de lectura (`"jul 2026"` o `"sep 2023 – oct 2023"`, con el en dash; se recalcula con las fechas del libro) · `m` tema principal (una clave de `themes`).

**Cita:** `i` `CODIGO-NN` (dos dígitos, o más si hace falta) · `x` texto · `s` posición Kindle (`"389–391"` con en dash `–`, o `"331"`) · `g` página (solo si el Clippings la trae) · `d` fecha (`"8 dic 2023"`: día, mes de 3 letras en minúscula, año) · `n` lista de notas propias (solo si hay) · `h` lista de temas · `u` marca de recorte (solo si corresponde).

**Orden:** las citas de un libro van por posición creciente. Las nuevas van al final porque son posteriores. Si Juan subrayó algo más atrás en un libro, insertalo en su lugar de lectura, pero con el **número siguiente** (los códigos no se renumeran).

**Texto (`x`):** el que trae Kindle, sin comillas de más y con espacios normalizados. No lo resumas, no lo corrijas ni lo traduzcas.

**Notas:** una nota de Kindle va en `n` de la cita que tiene la misma posición (el script ya las asocia). Las que no se pueden asociar vienen en `notasSueltas`: preguntale a Juan.

**Temas (`h` y `m`):** 1 o 2 claves por cita (casi todas llevan 1). Elegí según el contenido y consistente con lo ya cargado.

| Clave | Tema |
|---|---|
| `ia` | Inteligencia artificial y tecnología |
| `est` | Estado, política y poder |
| `dec` | Decisiones, sesgos y pensamiento |
| `sis` | Sistemas y complejidad |
| `lid` | Liderazgo y estrategia |
| `eco` | Innovación, economía y dinero |
| `cre` | Creatividad, aprendizaje y mentalidad |
| `pro` | Profesiones y trabajo |
| `rel` | Relaciones y comunicación |
| `his` | Historia, cultura y sociedad |
| `hab` | Hábitos y desarrollo personal |
| `fic` | Ficción y literatura (solo libros de ficción, y todas sus citas) |

`m` del libro es el tema que más se repite en sus citas. En un libro ya existente no lo cambies salvo que Juan lo pida.

**Recorte (`u`):** `"inicio"` si la cita empieza a mitad de frase (minúscula inicial o continúa algo anterior), `"fin"` si termina sin cierre, `"ambos"` si las dos cosas. Es una sugerencia tuya: ante la duda, no la pongas. Sirve para que el sitio agregue […] al copiar.

## Cómo escribirlo

Hacé siempre una **copia de seguridad** antes (`data.js` → `actualizacion/respaldo-AAAA-MM-DD.js`, que no se sube) y modificá los datos desde un script de Node, no a mano:

```js
global.window = {}; require('./data.js');
const D = window.SUBRAYADOS;
// ... push de libros y citas ...
D.books.forEach(b => { b.n = b.q.length; });
require('fs').writeFileSync('data.js', 'window.SUBRAYADOS=' + JSON.stringify(D) + ';\n', 'utf8');
```

## Validación (obligatoria antes de dar por terminado)

Verificá y reportá cada punto:
- `node --check data.js` sin errores.
- Ningún código de cita ni de libro repetido.
- `n === q.length` en todos los libros.
- Todas las claves de `h` y `m` existen en `themes`.
- Ninguna cita con `x` vacío; `s`, `g` y `d` con el formato indicado.
- La cantidad de citas anteriores se conserva: el total nuevo es el anterior más lo agregado, ni una menos.
- Abrí el sitio (servidor local o `file://`) y comprobá que carga, que el total del buscador coincide y que una cita nueva aparece al buscarla.

## Reglas que no se rompen

- **Solo agregás.** No borres, edites ni renumeres citas existentes, salvo que Juan lo pida explícitamente (el único borrado previsto es el de la sección "Citas que Juan borró desde el sitio", con su confirmación).
- **No reincorporés lo que Juan borró:** si algo ya está en el registro, no vuelve, aunque esté en el archivo.
- **No inventes** ni completes texto, autores, páginas o fechas. Si falta, dejalo vacío o preguntá.
- **Antes de publicar, pedí OK.** El repo y el sitio son públicos.
- Las marcas personales de Juan (favoritas, etiquetas de uso) viven en su navegador, no en `data.js`. No las toques.

## Modelo y cuota

Sonnet alcanza para todo el flujo. Si hay muchas citas (más de 150) o muchos libros nuevos, trabajalo por libro para no sobrecargar el contexto.

## Al terminar, informá en pocas líneas

Cuántas citas nuevas se agregaron, a qué libros, qué libros son nuevos, qué descartaste o fusionaste, qué validaciones pasaron y cuáles no, y si quedó algo pendiente de publicar.
