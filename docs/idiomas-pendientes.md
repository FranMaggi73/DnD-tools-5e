# Reparto de los textos

Los trece lotes de la interfaz están traducidos. El catálogo se muestra con las traducciones que
hay, y los textos que faltan se suman [sin tocar código](i18n/catalogo.md#sumar-textos-traducidos). Quedan la revisión
de alguien que hable portugués y chino, y los nombres por defecto que se guardan en español (abajo).

Del catálogo siguen en inglés, a propósito, los nombres de combatientes en la bitácora y en los pasos para deshacer
(podrían ser de un personaje), las copias que el DM convierte en criaturas propias, los formularios de edición y las
competencias ya guardadas en una ficha.

## Lotes

Cada archivo está en un solo lote, y cada lote escribe sus textos en su área (`locales/<idioma>/<lote>.ts`).
Las rutas son desde `frontend/src/`; los componentes están en `lib/components/`.

### 1. `rules`: palabras y cuentas del juego (hecho)

Lo que los demás lotes toman de acá, en lugar de escribirlo de nuevo:

| Para mostrar | Usar |
| --- | --- |
| Características, y su abreviatura | `ABILITY_NAMES`, `ABILITY_SHORT` |
| Habilidades | `skillLabel(nombre)`. `DND_SKILLS` ya no trae la etiqueta |
| Condiciones y su explicación | `conditionLabel`, `CONDITION_INFO` |
| Tipos de daño | `DAMAGE_LABELS`, `damageLabel` |
| Tipos de objeto, rarezas, categorías, renglón de un objeto | `ITEM_TYPES`, `rarityLabel`, `categoryLabel`, `itemSummary` |
| Tamaños, tipos, velocidades y listas de acciones de criaturas | `CREATURE_SIZES`, `CREATURE_TYPES`, `SPEEDS`, `ACTION_LISTS` |
| Estado en el combate, dificultad del encuentro | `STATE_LABELS`, `m.rules.lifeState`, `DIFFICULTY_LABELS` |
| Monedas | `coinName(moneda)`, `coinText(monedas)` |
| Espacios de conjuro | `sourceLabel` |
| El desglose de una tirada | `rollDetail(detalle)`: lo guardado está en español |
| Un error, también el de una fórmula de dados mal escrita | `errorText(falla, alternativa)` |

- Esas tablas siguen al idioma elegido, pero una copia no: `const X = Object.entries(SPEEDS)` dentro de un componente
  tiene que ser un `$derived`.
- Los errores de `dice.ts` no traen texto para la persona: van siempre por `errorText`, nunca por `cause.message`.
- Las palabras siguen el glosario de `scripts/catalog/i18n/glossary.json`. También en español: «Conjuro», «Cansancio», «Ataque sin armas». La interfaz conserva el
  «vos». También los contadores de clase: la etiqueta está en `features` y el nombre
  que se guarda, en `rules/classResources.ts`. Pueden ser distintos («Tomar aliento» y «Segundo aliento»), y el guardado
  no se cambia.

### 2. `campaign`: inicio de la campaña (hecho)
- `routes/campaigns/[id]/+page.svelte`, `PartySummary`

### 3. `characters`: ver y manejar personajes (hecho)
- `routes/campaigns/[id]/characters/+page.svelte`
- `AbilityChecks`, `CharacterAttacks`, `CharacterBuildSheet`, `CharacterCard`, `CharacterPlayModal`, `CharacterRolls`,
  `CharacterRow`, `CharacterRulesPanel`, `CombatCharacterPanel`, `FormActions`, `FormBanner`, `HitDiceFields`,
  `SkillChecks`, `TransformDialog`
- `lib/api/`: `characterState.ts`, `forms.ts`, `spark.ts` (lo que queda)
- `lib/utils/validation.ts`, solo la parte de personajes

### 4. `builder`: crear y editar la ficha, y hechizos (hecho)
- `AbilityScoreSetup`, `CastDialog`, `CatalogChoice`, `CharacterBuildDetails`, `CharacterChoicesChecklist`,
  `CharacterClasses`, `CharacterFormModal`, `CharacterOriginFields`, `CharacterSpellbook`, `CharacterTrainingFields`, `LevelChanges`
- `lib/rules/creationChoices.ts`, `lib/api/spellcasting.ts`

### 5. `inventory`: objetos, monedas y fondo (hecho)
- `AddItemModal`, `ArmorFields`, `ArmorPanel`, `EditItemModal`, `InventoryPanel`, `ItemDetailModal`, `MagicItemFields`,
  `PassDialog`, `SplitFundDialog`, `WeaponFields`
- `lib/api/`: `holders.ts`, `inventory.ts`, `sharing.ts`, `sparkInventory.ts`, `stacks.ts`
- `lib/utils/validation.ts`, solo la parte de objetos y monedas

### 6. `library`: biblioteca y criaturas propias (hecho)
- `routes/campaigns/[id]/library/+page.svelte`
- `AttackBuilder`, `CatalogRecordView`, `CreatureEditor`, `LibraryOverlay`, `LibraryPanel`, `LibrarySubfilters`,
  `MonsterSheet`, `OptionReference`, `OwnCreatures`
- `lib/api/creatures.ts`

### 7. `combat`: el combate en curso (hecho)
- `routes/campaigns/[id]/combat/+page.svelte`
- `CombatantCard`, `CombatantSheetModal`, `ConditionModal`, `FighterRow`, `GroupHealthModal`, `HealthControls`, `HPModal`,
  `LifeBar`, `OwnSaves`, `PublicCombatCard`, `TurnBar`
- `lib/api/combat.ts` (los errores), `lib/rules/undo.ts`, `lib/utils/validation.ts`, solo la parte de combate

### 8. `encounter`: armar el encuentro (hecho)
- `AddCombatantModal`, `CombatVisibilityModal`, `EncounterDifficulty`, `EncounterTemplates`, `SummonModal`

### 9. `rolls`: dados y tiradas pedidas (hecho)
- `AskRollDialog`, `Check`, `DiceTray`, `FloatingCard`, `RollPrompt`, `RollRequests`, `RollResults`
- `lib/rules/rollRequest.ts`, `lib/api/rollRequests.ts`, `lib/api/rolls.ts`, `lib/stores/dice.svelte.ts`, `lib/stores/rollRequests.svelte.ts`

### 10. `notes` (hecho)
- `routes/campaigns/[id]/notes/+page.svelte`, `lib/utils/validation.ts`, solo la parte de notas

### 11. `backup`: copias (hecho)
- `RestoreDialog`, `lib/rules/backup.ts`, `lib/api/backup.ts`, `lib/utils/download.ts`

### 12. `activity`: bitácora y contadores (hecho)
- `ActivityPanel`, `ResourcePanel`, `lib/api/activity.ts`, `lib/api/resources.ts`, `lib/rules/classResources.ts`
- `lib/rules/activity.ts` (los sucesos), `lib/rules/rollLabel.ts` (el rótulo de una tirada) y el área `features` (los
  nombres de los contadores de clase)
- Los mensajes de `logActivity` que están en `lib/api/` de los otros lotes

### 13. `calendar`: calendario del mundo (hecho)
- `routes/campaigns/[id]/calendar/+page.svelte`, `CalendarEditor`, `CalendarEventDialog`, `CalendarLine`, `CalendarMonth`, `DateFields`,
  `WeatherRules`
- `lib/rules/calendar.ts`, `lib/api/calendar.ts`
- Los nombres del calendario genérico no se guardan: `monthName` (también para los festivales), `weekdayName` y `seasonName` los dan en el idioma de quien
  mira. Si el DM cambia uno, se guarda el suyo y lo ven todos igual.

Los demás archivos de `lib/` no tienen textos que se vean. Si dos lotes tocan `validation.ts` o `lib/api/combat.ts`, cada uno en su parte, git los une solo.

## Texto guardado en Firestore

Lo que se guarda como frase **sigue en español**: las palabras del juego que van adentro salen de `saved`
(`i18n/saved.ts`), no de `m`. Es lo que lee una pestaña abierta con la versión anterior.

| Qué | Dónde | Cómo queda |
| --- | --- | --- |
| Mensajes de la bitácora (`campaign_activity.message`) | `rules/activity.ts` | **Resuelto.** Al lado de `message` van `kind` y `paramsJson`, y la frase se arma al mostrarla. Las reglas van **antes** que la aplicación: el orden está en el README |
| Nombres de los contadores (`character_resources.poolsJson`) | `rules/classResources.ts` | **Resuelto.** Se muestran con `poolLabel`: la etiqueta del idioma elegido, también en español, si el nombre guardado es el que pone la app, con `key` o sin ella. Uno escrito a mano no se toca; si coincide con uno de la app, `renamedPool` lo marca con `custom`. **El guardado no se cambia**: es lo que reconocen las fichas y las copias viejas |
| Pasos para deshacer (`encounter_turns.undoJson`) | `rules/undo.ts`, `api/combat.ts` | **Resuelto.** Llevan `event` además de `label`, y se muestran con `stepText`. No hizo falta tocar las reglas |
| Nombres por defecto: «Aventurero», «DM» | `spark.ts`, `firestore.ts`, `activity.ts`, `backup.ts` | Guardar vacío y poner el nombre al mostrar. Antes hay que ver si las reglas aceptan vacío |
| Clase por defecto «Aventurero» | `types/index.ts`, `rules/backup.ts` | Igual, sin cambiar las fichas que ya la tienen |
| Detalle de las tiradas (`roll_answers.detail`) | `dice.ts`, `rollRequests.ts` | Se guarda en español y se muestra con `rollDetail` |
| Rótulo de una tirada compartida: «Sigilo», «Golpe sin armas» | `rules/rollLabel.ts` | **Resuelto.** Se guarda qué se tiró y cada uno lo lee en su idioma. En `message` queda como lo vio quien tiró |
| Textos de las criaturas propias («Sin nombre», el ataque armado con el formulario) | `creatures.ts` | Quedan en el idioma del DM: es texto que después puede editar. Se tiran igual en los cuatro |

La bitácora no se puede traducir hacia atrás: lo ya escrito queda en español.

## Texto que se compara

Traducir esto sin cuidado rompe cosas, y casi nunca da un error a la vista.

| Dónde | Qué pasa |
| --- | --- |
| Contadores: `castSource`, `matchesPool`, `poolFor`, `followLevel` | **Resuelto.** Manda la `key`; el nombre en español queda para los guardados antes, que no se migran. No comparar contadores por `name`: usar esas funciones |
| `rules/attacks.ts`, `armorClass.ts`, `classes.ts`, `monsters.ts`, `2024.ts` | **Resuelto.** Reconocen en los cuatro idiomas lo que escribe la persona: clase, competencias, armadura, defensas. Una palabra nueva se suma en los cuatro |
| `rules/dice.ts`, `diceInText` | **Resuelto.** Encuentra ataques y dados en los cuatro idiomas. El patrón es el mismo de `scripts/catalog/i18n/checks.mjs`: si cambia uno, cambia el otro. `dice.ts` no puede importar nada, porque ese script lo carga con Node |
| `rules/creationChoices.ts` | Busca «elegí» junto a su par en inglés. Los datos del catálogo están en inglés, así que alcanza con dejarlo |
| `rules/tablePlay.ts`, `byInitiative` | El turno se guarda por posición: el orden no puede depender del idioma. Queda fijo y hay una prueba |
| `routes/sources/+page.svelte`, `correctedField` | El catálogo guarda en español qué dato se corrigió, y la pantalla lo reconoce por el texto. Conviene que `scripts/catalog` guarde un código |
| `sources.ts`: `modifications`, `mechanicsNotice`, `openContent`, `productIdentity` | Reemplazan a los avisos propios que el catálogo trae en español. Una prueba falla si el original cambia: hay que retraducirlos. Las licencias, las atribuciones y las declaraciones de cada editor se muestran tal como vienen, en inglés |
| `rules/catalogMissing.ts` | La nota para el DM se guarda en su idioma y se reconoce en los cuatro, para no repetirla. Si cambia un texto, los ya guardados dejan de reconocerse |
| `PUBLIC_TITLE` en `api/combat.ts` | El título de un encuentro sin nombre a la vista se guarda como «Combate». Donde se muestre hay que cambiarlo por `m.combat.hiddenTitle` |

Las habilidades, condiciones, tipos de daño, categorías de notas y rarezas ya se guardan con su clave en
inglés: solo se traduce la etiqueta.
