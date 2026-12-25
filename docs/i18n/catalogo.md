# Traducir el catálogo: español, portugués de Brasil y chino simplificado

Hecho sobre el catálogo `e242a40b9095c7e5`; la versión actual, `29d9e335e1d75ada`, tiene los mismos textos y solo cambia el aviso de que se tradujeron. La app ya muestra las traducciones. El inglés sigue siendo la fuente. En los tres idiomas están completos **todos los nombres** y **todos los textos de las etapas 1 y 2**: los SRD 5.2 y 5.1, A5E, Monstrous Menagerie, Spells That Don't Suck y Black Flag. Kobold Press no se traduce, por decisión del dueño: se ve en inglés. Cómo se unificaron los términos está en [catalogo-unido.md](informes/catalogo-unido.md).

- [Muestra para revisar](muestra.md)
- [Piloto para revisar](piloto.md): diez fichas y las dudas por idioma
- [Instrucciones para traducir un paquete](instrucciones-lote.md)
- [Dudas de los nombres](dudas-nombres.md), por idioma
- [Glosario](glosario.md)
- Herramientas: `scripts/catalog/i18n/`

## Decisiones

Ya tomadas: traducir las etapas 1 y 2; **no traducir Kobold Press** (`tob`, `tob-2023`, `tob2`, `tob3`, `ccdx`, `vom`, `toh`, `deepm`), que se muestra en inglés; sus nombres tampoco se incluyen traducidos; los avisos legales y las licencias quedan en inglés, palabra por palabra; la muestra en español, el «tú», los términos del glosario, y pies y libras.

Faltan:

1. **Quién revisa portugués y chino.** No hay SRD oficial en esos idiomas y muchos términos están sin confirmar; el glosario los marca con ⚠.
2. **Android:** incluir los tres idiomas en la app o descargarlos.

## 1. Licencias

Esto ordena lo que dicen los archivos del catálogo; no es asesoramiento legal.

### Lo que dicen los textos

- **CC-BY-4.0, sección 1.a:** *Adapted Material* es el material «in which the Licensed Material is translated, altered, arranged, transformed, or otherwise modified». **Sección 2.a.1.B:** se puede «produce, reproduce, and Share Adapted Material».
- **CC-BY-4.0, sección 3.a.1:** hay que conservar autoría, avisos y enlace, «indicate if You modified the Licensed Material» e indicar la licencia.
- **OGL 1.0a, sección 1.g:** *Use* incluye «copy, edit, format, modify, translate and otherwise create Derivative Material of Open Game Content».
- **OGL 1.0a, sección 7:** «You agree not to Use any Product Identity, including as an indication as to compatibility, except as expressly licensed».
- **OGL 1.0a, sección 8:** «you must clearly indicate which portions of the work that you are distributing are Open Game Content».
- **OGL 1.0a, sección 6 y 10:** hay que copiar el aviso de copyright exacto de cada obra usada y adjuntar la licencia.
- **SRD 5.2:** «Please do not include any other attribution to Wizards or its parent or affiliates other than that provided above».

### Qué fuentes se traducen

Lo decide `scripts/catalog/translation-sources.json`. Las herramientas preguntan en un solo lugar, `allowlist.mjs`, que usa `canPrepareTranslation` (se puede traducir) y `canTranslate` (además se puede publicar).

| Grupo | Fuentes | Qué se hace |
|---|---|---|
| Listas | `srd-2024`, `srd-2014`, `a5e-ag`, `a5e-ddg`, `a5e-gpg`, `a5e-mm`, `spells-that-dont-suck`, `bfrd`, sin sus fichas excluidas | Se traducen y se publican |
| Kobold Press | `tob`, `tob-2023`, `tob2`, `tob3`, `ccdx`, `vom`, `toh`, `deepm` | No se traducen, por decisión del dueño. Sus nombres tampoco se incluyen traducidos |
| Resto | `wz`, `deepmx`, `kp`, `open5e`, `tdcs` y todos los `book-*` | Quedan en inglés |

## 2. Volumen

Son textos distintos, contados una sola vez. Lo que comparten varias fuentes se cuenta en la primera, en orden de trabajo.

| | Apariciones | Textos distintos | Caracteres | Palabras |
|---|---:|---:|---:|---:|
| Monstruos | 61.884 | 26.014 | 3.576.111 | 637.848 |
| Objetos | 6.922 | 5.587 | 2.205.652 | 377.651 |
| Opciones | 7.647 | 5.219 | 994.010 | 168.779 |
| Conjuros | 14.153 | 5.015 | 1.479.910 | 264.976 |
| **Total** | **90.606** | **41.835** | **8.255.683** | **1.449.254** |

Sin deduplicar serían 9.868.954 caracteres. Los nombres se separan por contexto, porque «Shield» es a la vez un conjuro, un objeto y una reacción; sin esa separación serían 41.199 textos.

| Etapa | Caracteres | Parte |
|---|---:|---:|
| 1. SRD 5.2 y 5.1 | 2.150.780 | 26 % |
| 2. Otras fuentes listas | 1.877.737 | 23 % |
| 3. Kobold Press, no se traduce | 3.841.061 | 47 % |
| Queda en inglés | 386.105 | 5 % |

El detalle por fuente y campo sale con `node scripts/catalog/i18n/measure.mjs`.

**El español del SRD ya existe.** Wizards publicó en español el [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1_ES.pdf) y el [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SP_SRD_CC_v5.2.1.pdf) con CC-BY-4.0. Sirven de base para ese 26 %, pero no se pueden pegar: usan metros y el catálogo parte del SRD 5.2, no del 5.2.1. Un ejemplo: el rasgo *Remarkable Athlete* del campeón tiene en el español un párrafo que falta en el catálogo.

### Qué se traduce

- **Monstruos:** nombre, subtipo, alineamiento, armadura, idiomas, sentidos, defensas, y nombre, texto y `limited_to_form` de cada rasgo y acción. `usage_limits` y `legendary_action_cost` no se traducen: la interfaz arma la frase con ellos.
- **Objetos:** nombre, texto y detalle de sintonización. `catalogData.name` y `catalogData.description` repiten los dos primeros.
- **Opciones:** nombre, texto, requisito, y nombre y texto de cada rasgo.
- **Conjuros:** nombre, texto, niveles superiores, componentes, tiempo, alcance y duración.

Los vocabularios cerrados van en el diccionario de la interfaz, no en cada ficha: tamaño, tipo, escuela, rareza, categoría, propiedades de arma y listas de competencias.

### Qué no se toca

`slug`, `parentKey`, `classes`, `catalogSource`, `features[].type`, `levels`, `table`, `saves`, `casterType`, `mechanics`, `training`, `hit_dice`, `challenge_rating`, `references` y todo `catalogData`.

`slug` no es único entre tipos: `srd-2024_shield` es un objeto y también un conjuro. Hay que buscar siempre por tipo y clave.

### Dónde el código lee texto en inglés

Si se reemplazara el texto de la ficha, se romperían estas reglas sin dar error:

| Lugar | Qué lee | Qué pasaría |
|---|---|---|
| `rules/dice.ts:107` | `Attack Roll:`, `+7 to hit`, dados | Los ataques dejan de ser botones |
| `rules/monsters.ts:148` | Defensas: «fire», «from nonmagical attacks» | Resistencias sin aplicar; entiende inglés y español |
| `rules/monsters.ts:177` | «can take 2 legendary actions» | Cantidad equivocada de acciones legendarias |
| `rules/classes.ts:38` | Nombre de la clase | Sin espacios ni recursos; entiende inglés y español |
| `rules/classResources.ts:291` | Nombre de la subclase en inglés | Desaparecen sus contadores |
| `rules/attacks.ts:38,73,74,83` | Nombre del arma, la subclase y la dote | Ataques mal calculados |
| `rules/armorClass.ts:11,35,53` | `Shield`, «bloodline», «Defense» | CA mal calculada |
| `rules/forms.ts:64` | «moon» en la subclase | Límites de forma salvaje equivocados |
| `rules/characterBuilder.ts:66,77` | Filas `Skill Proficiencies`, `Armor Training` | La clase no carga competencias |
| `rules/creationChoices.ts:23,29,30` | `Cantrips`, `Prepared Spells`, «choose», nombres de rasgos | Se pierden tareas de creación |
| `rules/creationChoices.ts:31` | El nombre del rasgo forma el identificador de la tarea | **Se pierden las tareas ya marcadas** |
| `CharacterOriginFields.svelte:23` | `Speed`, «30 feet» | La especie no carga su velocidad |
| `CharacterTrainingFields.svelte:38,44` | «choose», nombre de cada habilidad | El trasfondo no marca habilidades |
| `AbilityScoreSetup.svelte:53` | Características del trasfondo | Rechaza aumentos válidos |
| `LevelChanges.svelte:25` | `Subclass Feature` | Muestra rasgos de relleno |
| `rules/library.ts:28`, `api/catalog.ts:105` | Tiempo de lanzamiento, `Beast` | Filtros vacíos |
| `api/inventory.ts:137` en adelante | Nombre, categoría y texto de objetos antiguos | Tipo de objeto equivocado |

De ahí salen tres reglas:

1. **La ficha en inglés no se modifica.** La traducción llega aparte y solo se usa para mostrar.
2. **En Firestore se guardan la clave y el nombre en inglés.** El nombre traducido se busca al mostrar. Así, dos personas de la misma campaña pueden usar idiomas distintos.
3. **Un objeto copiado al inventario** guarda su texto en inglés. Se muestra traducido solo si sigue igual al del catálogo; si alguien lo editó, manda su versión.

### Los botones para tirar

`diceInText` lee el texto que se muestra, así que sí depende del idioma. En la muestra hay 19 textos con tiradas:

| | Reconocidos hoy | Con el patrón propuesto |
|---|---:|---:|
| Español | 19 | 19 |
| Portugués | 17 | 19 |
| Chino | 11 | 19 |

El patrón propuesto está en `checks.mjs`. Lo comparé con el de la app en todos los textos en inglés, y el validador lo repite cada vez, y da lo mismo en todos. Falta llevarlo a `dice.ts`.

En español hay que escribir «Ataque cuerpo a cuerpo: +7» y no «Tirada de ataque cuerpo a cuerpo: +7», que es como lo pone el SRD oficial: hoy la app no reconoce esa forma.

### Defectos de la fuente

La rama `catalogo-ingles` ya corrigió los textos con partes en español y los restos de 5etools. Al traducir el piloto aparecieron otros, sin tocar:

- *Misty Step* del archimago dice «The mage casts», no «The archmage».
- Trece criaturas del SRD 5.2, entre ellas los dragones de plata y de oropel y la medusa, dicen «First Failure The target», sin dos puntos.
- El murciélago y el dragón de oro anciano dicen «+4 to hit» y «+17 to hit» con el formato de 2024, que no lo lleva.
- «Disadvantage on Strength-based D20 Test» está en singular.

## 3. Glosario

Está en `glossary.json`, con la fuente de cada término, y [en una tabla](glosario.md). Las frases de reglas que más se repiten están enteras en `phrases.txt`, en los tres idiomas: 274 del piloto y las más comunes del resto del catálogo. Durante un paquete nadie las cambia: los términos nuevos se anotan en el informe de cada paquete. El glosario tiene los términos aprobados y, desde el piloto, los 341 conjuros de los SRD, los idiomas, los alineamientos y las armas: los lotes en paralelo los citan y tienen que decir lo mismo. El español sale de los SRD oficiales. El portugués y el chino salen de módulos de la comunidad o de mi conocimiento, y no son oficiales.

## 4. Diseño

### Lo que se guarda en el repositorio

```
scripts/catalog/i18n/memory/
  es/<lote>.json        { "<id>": "..." }
  pt-BR/<lote>.json
  zh-Hans/<lote>.json
```

El inglés no se copia: se lee del catálogo. Así cada lote en cada idioma es un solo archivo y nadie comparte ninguno.

El `id` es un hash del texto en inglés y, en los nombres, también de su contexto. Si el inglés cambia, cambia el `id`: la traducción vieja deja de usarse sola y el texto vuelve a figurar como pendiente. No hay que comparar versiones.

### Lo que descarga la app

```
/catalog/i18n-manifest.json                 versión del catálogo y archivos por idioma
/catalog/i18n/es/monsters-index-<hash>.json { "names": { "srd_goblin": ["Goblin", ""] }, "packs": { "29": "/catalog/i18n/es/…" } }
/catalog/i18n/es/monsters-29-<hash>.json    { "srd_goblin": { "actions.0.desc": "..." } }
```

En el índice van el nombre traducido, el nombre en inglés (vacío si es igual) y, en los objetos, el renglón que se ve en la lista. Cada archivo de textos corresponde al archivo en inglés con el mismo número. Al abrir una ficha se piden los dos.

- **Un solo idioma:** en inglés no se descarga nada nuevo. En otro idioma se bajan solo sus archivos.
- **Vuelta al inglés:** campo por campo. Si falta un texto o no pasa el validador, se muestra el inglés. Los nombres traducidos se publican siempre. Los textos de una ficha, solo si está traducida al menos la mitad, para no mostrar mezclas.
- **Versión:** si `catalogVersion` no coincide con la del catálogo, la app ignora las traducciones.
- **Búsqueda:** se compara con el nombre traducido, el inglés y los alias. En chino funciona porque ya busca partes del nombre. El orden de la lista usa el nombre que se muestra.
- **Filtros y reglas:** siguen leyendo el índice y la ficha en inglés.

- **Si falla la descarga:** se ve el inglés y se vuelve a intentar a los 30 segundos.
- **Lo que se guarda:** claves y nombres en inglés, como antes. Un objeto copiado a un inventario se ve traducido solo si su texto sigue siendo el del catálogo.

El código está en `frontend/src/lib/api/catalogText.ts`. Cómo usarlo en una pantalla: [idiomas.md](../idiomas.md#los-nombres-y-textos-del-catálogo).

### Sumar textos traducidos

Al unir un lote terminado no hay que tocar código:

```
pnpm catalog:translate   # Rehace catalog/i18n y su manifiesto, y borra los archivos reemplazados
pnpm catalog:check       # Falla si están desactualizados o si se publicó una fuente apartada
```

Después se guarda en git lo que cambió en `frontend/static/catalog`. `pnpm catalog:import` también rehace las traducciones, y `pnpm build` corre el control. Solo se publica lo que permite `canTranslate()`: Kobold Press queda afuera, nombres incluidos.

### Tamaño

Hoy, con los nombres y el SRD completo, las traducciones publicadas ocupan 10,4 MB en total. Por idioma, comprimidas, son unos 0,75 MB (0,12 a 0,14 MB de índices y 0,62 MB de textos), y se baja solo la parte de la sección que se usa. Abrir las cuatro secciones y una ficha de cada una baja 0,6 MB en inglés, y entre 0,16 y 0,19 MB más en otro idioma.

Para estimar el total, empaqueté todo el inglés en este formato (medición exacta) y lo escalé con lo que creció la muestra (estimación). La base es la muestra, el piloto y los nombres: tomalo como orden de magnitud.

| Idioma completo | Sin comprimir | Comprimido (gzip) |
|---|---:|---:|
| Español | 15,5 MB | 3,3 MB |
| Portugués | 15,1 MB | 3,3 MB |
| Chino | 11,8 MB | 3,0 MB |

- **Hoy** el catálogo en inglés ocupa 24,0 MB, o 3,8 MB comprimido.
- **Web:** los cuatro índices de un idioma suman unos 0,26 MB comprimidos y se bajan a medida que se usa cada sección. Cada ficha agrega un archivo de hasta unos 60 KB comprimidos. En el alojamiento, los tres idiomas suman unos 42 MB por versión.
- **Android:** Capacitor copia toda la carpeta web dentro de la app. Incluir los tres idiomas agregaría unos 9,6 MB comprimidos, y se podrían usar sin conexión. Si en cambio se descargan, la app no crece, pero la primera vez hace falta conexión. No pude medir un APK: el repositorio no tiene el proyecto de Android.

## 5. Muestra y validador

La muestra tiene 5 monstruos, 5 conjuros, 5 objetos y 5 opciones de los SRD 5.1 y 5.2: 149 textos distintos en cada idioma. Incluye ataques con el formato de 2014 y el de 2024, acciones legendarias, lanzamiento de conjuros, listas y varios párrafos. La traduje yo, sin servicios externos.

El validador compara cada traducción con el inglés: números, dados, CD, distancias, millas, libras, tiradas, componentes V/S/M, marcas de formato, párrafos y claves. También avisa, sin bloquear, si falta un término del glosario, quedaron palabras en inglés o el largo es raro.

Resultado: **0 errores y 0 avisos.** Esto prueba que no cambiaron las reglas escritas en cifras. **No prueba que la traducción sea buena,** así que hace falta la revisión. Los números escritos con palabras («three» y «tres») y los nombres citados se avisan, pero no bloquean.

```
node --test scripts/catalog/i18n/checks.test.mjs     pruebas del validador
node scripts/catalog/i18n/validate.mjs               revisa la memoria
node scripts/catalog/i18n/packages.mjs               paquetes y avance por idioma
node scripts/catalog/i18n/packages.mjs --package srd-2014-monsters
node scripts/catalog/i18n/packages.mjs --batches     cada lote: hecho, a medias, pendiente o en inglés por decisión
node scripts/catalog/i18n/packages.mjs --pending --lang es
node scripts/catalog/i18n/phrases.mjs --batch srd-2014-monsters-01
node scripts/catalog/i18n/phrases.mjs --find "Frightful Presence"
node scripts/catalog/i18n/batches.mjs                plan de lotes
node scripts/catalog/i18n/batches.mjs --batch srd-2024-monsters-01 --lang es
pnpm catalog:translate                               arma los archivos publicados
node scripts/catalog/i18n/review.mjs docs/i18n       rehace la muestra y el glosario
node scripts/catalog/i18n/sizes.mjs                  estima el tamaño
```

Necesitan una versión de Node que lea TypeScript directamente; las probé con la 26.15.

## 6. Piloto

Lote `srd-2024-monsters-01`: 84 monstruos, de *Aboleth* a *Dire Wolf*, completos en los tres idiomas. Los traduje yo, sin servicios externos. Las frases de reglas que se repiten las escribí una vez, enteras y en cada idioma, y un programa las armó con las cifras de cada ficha. Después releí en los tres idiomas cada texto que tenía alguna frase nueva; los que solo repetían frases ya leídas con otras cifras quedaron a cargo del validador. Los nombres no entraron en esa relectura; los comparé con el glosario.

| | |
|---|---:|
| Textos del lote | 644 |
| Textos traducidos (22 venían de la muestra) | 622 |
| Caracteres en inglés traducidos | 57.692 |
| Frases distintas en los textos de reglas, sin las listas de conjuros | 274 |

| | Español | Portugués | Chino |
|---|---:|---:|---:|
| Caracteres | 66.365 | 61.897 | 20.489 |
| Archivo | 83,3 KB | 79,4 KB | 70,2 KB |
| Archivo comprimido | 19,9 KB | 19,7 KB | 19,7 KB |
| Errores en la primera validación | 31 | 27 | 24 |
| de ellos, una línea en blanco perdida al armar los textos | 22 | 22 | 22 |
| de ellos, límites del validador, ya corregidos | 9 | 5 | 2 |
| Textos corregidos en la relectura | 8 | 5 | 9 |
| Errores al final | 0 | 0 | 0 |

- **Tiempo:** 607 segundos de reloj para los tres idiomas juntos, desde que pedí la hoja (1798032231) hasta la última corrección de la relectura (1798032838). La primera validación terminó a los 522 segundos. Incluye buscar términos; no incluye preparar el plan y las herramientas, ampliar el glosario, dos correcciones posteriores en portugués ni escribir estos documentos.
- **Tokens:** mis herramientas no me muestran el consumo. No lo estimo.
- **Tiradas:** la app reconoce hoy 170 de los 173 textos con tiradas en español, 152 en portugués y 64 en chino. Con el patrón propuesto, 173 en los tres. Hasta que se cambie `dice.ts`, el chino pierde la mayoría de los botones.
- **La relectura hizo falta.** El validador ya daba 0 errores cuando aparecieron frases con el sujeto cambiado, un límite «una vez por criatura» ambiguo y un aliado mal expresado en chino.

## 7. Los paquetes

Eran 36; los 19 de las etapas 1 y 2 están hechos y los 17 de Kobold Press se descartaron.

Los lotes tienen hasta 60.000 caracteres en inglés, no comparten textos y mantienen junta cada ficha. Los nombres ya están hechos, así que ningún paquete depende de otro para citarlos.

Cada paquete tiene de 2 a 5 lotes de una sola familia de fuentes y lo hace una persona en los tres idiomas. Ningún archivo está en dos paquetes.

| Etapa | Paquetes | Lotes | Textos | Caracteres |
|---|---:|---:|---:|---:|
| 1. SRD 5.2 y 5.1 | 10 | 39 | 5.485 | 2.050.831 |
| 2. A5E, Monstrous Menagerie, Spells That Don't Suck y Black Flag | 9 | 35 | 6.480 | 1.841.578 |
| **Total** | **19** | **74** | **11.965** | **3.892.409** |

### Etapa 1

| Paquete | Lotes | Textos | Caracteres |
|---|---:|---:|---:|
| `srd-2024-monsters` | 3 | 986 | 136.642 |
| `srd-2024-items-a` | 5 | 381 | 287.333 |
| `srd-2024-items-b` | 5 | 369 | 266.870 |
| `srd-2024-options` | 3 | 351 | 161.633 |
| `srd-2024-spells` | 5 | 644 | 235.087 |
| `srd-2014-monsters` | 4 | 1.292 | 230.663 |
| `srd-2014-items-a` | 3 | 291 | 175.699 |
| `srd-2014-items-b` | 3 | 283 | 158.140 |
| `srd-2014-options` | 3 | 304 | 124.947 |
| `srd-2014-spells` | 5 | 584 | 273.817 |

### Etapa 2

| Paquete | Lotes | Textos | Caracteres |
|---|---:|---:|---:|
| `a5e-items-a` | 4 | 224 | 236.216 |
| `a5e-items-b` | 4 | 169 | 186.640 |
| `a5e-options` | 2 | 380 | 106.215 |
| `a5e-spells` | 5 | 539 | 243.287 |
| `a5e-mm-monsters-a` | 5 | 1.534 | 287.280 |
| `a5e-mm-monsters-b` | 4 | 1.062 | 189.159 |
| `stds-spells` | 3 | 351 | 167.993 |
| `bfrd-monsters-a` | 4 | 1.279 | 233.598 |
| `bfrd-monsters-b` | 4 | 942 | 191.190 |

### Etapa 3: Kobold Press, no se traduce

Son 70 lotes, 13.565 textos y 3.728.917 caracteres que quedan en inglés. `packages.mjs` no los reparte ni los cuenta como pendientes; `--batches` los muestra como `in English`. Sus nombres (`names-3-01` y `names-3-02`) tampoco se incluyen traducidos en el repositorio. Si la decisión cambia, alcanza con sacar la etapa 3 de `LEFT_IN_ENGLISH`, en `plan.mjs`: los lotes conservan sus nombres.

Es por idioma: cada texto se traduce tres veces. No lo convierto en tiempo ni en costo.

El avance sale siempre de los archivos traducidos, con `node scripts/catalog/i18n/packages.mjs`; esta tabla no se actualiza.

Las [instrucciones](instrucciones-lote.md) explican el reparto.
