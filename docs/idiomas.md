# Idiomas

La aplicación está en inglés, español, portugués de Brasil y chino simplificado. Abre en inglés para
quien no eligió otro: a propósito no mira el idioma del navegador. La elección se guarda en
`localStorage`, con la clave `language`.

No usa ninguna biblioteca. Los textos son objetos y funciones de TypeScript, así que la revisión de
tipos ya controla que no falte ninguno, los plurales salen de `Intl.PluralRules` y cada idioma viaja en
un archivo propio que se descarga solo si se usa. Una biblioteca sumaría un compilador o un formato
aparte para hacer lo mismo.

## Dónde está cada cosa

| Archivo de `frontend/src/lib/i18n/` | Para qué |
| --- | --- |
| `index.ts` | `m` (los textos), `locale()`, `chooseLocale()` y la lista de idiomas |
| `locales/<idioma>/<área>.ts` | Los textos de un área. El inglés define la forma; los otros la copian |
| `format.ts` | `formatDate`, `formatNumber`, `formatList` («a, b y c») y `compareText` |
| `errors.ts` | `errorText(falla, alternativa)`: traduce los errores de Firebase y los de los dados |
| `live.ts` | Tablas de textos que se exportan como constante y siguen al idioma elegido |
| `saved.ts` | Las palabras y frases que se guardan en la bitácora, siempre en español |
| `Rich.svelte` | Frases con un enlace o una parte destacada en el medio |

Qué hay en cada área, qué se guarda en español y qué textos se comparan está en
[idiomas-pendientes.md](idiomas-pendientes.md). El área `features` tiene solo los nombres de los contadores de
clase y subclase; en español, portugués y chino llevan al lado el nombre original. Son solo
lo que se muestra: lo que se guarda en la ficha está en `rules/classResources.ts` y no se cambia.

## Pasar una pantalla

1. Buscá su área en el reparto y escribí los textos en `locales/en/<área>.ts`:

   ```ts
   import { formatNumber } from '../../format';
   import { plural } from './plural';

   export default {
     title: 'Notes',
     deleted: (name: string) => `“${name}” was deleted.`,
     count: (count: number) => plural(count, { one: 'One note', other: `${formatNumber(count)} notes` })
   };
   ```

2. Copiá las mismas claves en los otros tres. El español es el texto que ya estaba, **sin cambiarlo**.
   Los parámetros no llevan tipo: los toma del inglés. En chino no hace falta `plural`.
3. Reemplazá los textos por `m.<área>.<clave>`. Incluí `aria-label`, `title`, `placeholder`, `alt`,
   `alert()`, `confirm()`, los errores y el título del encabezado.
4. Corré `pnpm --dir frontend check` y las pruebas. Miralo en los cuatro idiomas, también a 320 px.

## Lo que conviene saber

- **Leé `m` al momento de usarlo.** Una plantilla, un `$derived` o una función se actualizan al cambiar de
  idioma. Una constante no: `const LABELS = { a: m.x.a }` queda en el idioma de cuando se creó, y si está
  fuera de un componente falla porque los textos todavía no se cargaron. Usá una función o un `$derived`; para una
  tabla entera, `live(() => m.x)`.
- El encabezado recibe una función: `headerTitle.set(() => m.notes.title)`.
- No armes frases pegando pedazos: el orden cambia de un idioma a otro. Pasá los datos a una función.
  Evitá también `.toLowerCase()` sobre un texto traducido.
- Si en el medio hay un enlace o una negrita, la función devuelve pedazos (`Part[]`) y la pantalla usa
  `<Rich parts={...} />`. No uses `{@html}`.
- Las palabras del juego (características, condiciones, tipos de daño) van una sola vez, en `rules`.
  Los botones comunes, en `common`.
- **No traduzcas lo que se guarda ni lo que se compara.** Está listado en el reparto.
- `compareText` es para ordenar lo que se muestra. El orden de los turnos (`byInitiative`) queda con el
  idioma fijo: el turno se guarda por posición y toda la mesa tiene que ver el mismo orden.
- Un error creado con `new Error(m.x.y)` queda en el idioma de ese momento, y está bien.
- Las pruebas corren en español (`tests/support/language.ts`), así que las que comparan mensajes siguen
  sirviendo.

## Los nombres y textos del catálogo

El catálogo está en inglés y sus traducciones son una capa aparte, solo para mostrar. Están en
`lib/api/catalogText.ts`:

| Para mostrar | Usar |
| --- | --- |
| El nombre de un registro | `catalogName(tipo, nombre, clave)` |
| Una criatura, un combatiente, un objeto guardado | `creatureName`, `fighterName`, `itemName` |
| Clase y subclase de un personaje | `classText` |
| Una ficha entera | `translated(tipo, registro)` |
| La descripción de un objeto guardado | `itemDescription(guardado, registro)` |

- **Usalas solo en la pantalla.** Nunca guardes, compares ni pases a las reglas lo que devuelven: ahí va siempre
  el inglés.
- Si no hay traducción, o todavía no se descargó, devuelven el inglés y la pantalla se actualiza sola.
- El texto de una ficha va en `<CatalogText text={…} />`, que dibuja sus tablas, títulos y énfasis; una acción que se tira,
  en `RollText`. No uses `{@html}`.
- Un botón de tirada muestra el texto traducido y manda a la mesa el nombre en inglés (`shown` y `label` en
  `RollText`).

Cómo se publican: [i18n/catalogo.md](i18n/catalogo.md#sumar-textos-traducidos).

## La bitácora y los pasos para deshacer

Una entrada guarda el tipo de suceso (`kind`), sus datos (`paramsJson`) y la frase en español (`message`).
`activityText` arma la frase en el idioma de quien lee. Si no hay tipo, no lo conoce o los datos no tienen la forma
esperada, muestra `message`.

Para sumar un suceso:

1. Agregalo en `EVENTS` de `rules/activity.ts` (o en `STEPS`, si se puede deshacer), con la forma de sus datos, y
   escribí la frase en el área `activity` de los cuatro idiomas.
2. Registralo con `logActivity(tx, campaña, { kind, params })`. El `message` se escribe solo.
3. Sumá su caso a `tests/activity.test.ts`.

- **No cambies el nombre ni los datos de un tipo que ya se publicó, ni lo uses para otra cosa.** Las entradas viejas
  lo siguen usando. Si cambia, creá otro.
- **Los datos de un suceso público los puede leer cualquier jugador**, aunque la pantalla no los muestre. No pongas ahí
  el nombre de una criatura oculta, una tirada privada ni lo que es un objeto sin identificar: eso va en un suceso
  aparte, solo para el DM.
- Guardá claves (`poisoned`, `dex`), no palabras traducidas. Los nombres propios van tal cual.
- Las reglas de Firestore controlan el tamaño y la forma de los dos campos, no la lista de tipos: un suceso nuevo no
  obliga a publicarlas otra vez. Si los datos pasan de 3000 caracteres, se guarda solo la frase.

## Qué pasa si falta un texto

La revisión de tipos falla, y con ella `pnpm build`, si a un idioma le falta una clave o le sobra otra.
`tests/i18n.test.ts` revisa además que no haya textos vacíos y que ninguna traducción pierda un dato.

## Sumar un idioma

Copiá la carpeta `locales/en`, traducila, cambiá el idioma en su `plural.ts` y agregalo a `LOCALES` en
`index.ts`. El selector lo toma de ahí.
