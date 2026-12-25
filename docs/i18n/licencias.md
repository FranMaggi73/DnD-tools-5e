# Licencias del catálogo y traducción

**Esto no es asesoramiento legal.** Ordena lo que dicen los textos publicados por cada editor al 23/12/2026. Las decisiones marcadas «necesita al dueño» son del dueño del proyecto, si hace falta con un abogado.

- Lista que leen los programas: [`scripts/catalog/translation-sources.json`](../../scripts/catalog/translation-sources.json). Lo que no figura ahí no se traduce.
- Avisos copiados textualmente, con su dirección: [`scripts/catalog/legal-data.json`](../../scripts/catalog/legal-data.json).
- Código que arma los avisos: [`scripts/catalog/legal.mjs`](../../scripts/catalog/legal.mjs). `canTranslate(ficha)` dice si una traducción se puede publicar; `canPrepareTranslation(ficha)`, si se puede preparar.
- Fichas quitadas del catálogo: [`scripts/catalog/retired-records.json`](../../scripts/catalog/retired-records.json).

## Resumen

| Estado | Fuentes | Fichas |
|---|---:|---:|
| Lista | 8 | 5.107, más 171 apartadas |
| Se prepara, sin publicar | 8 | 3.847 |
| Necesita al dueño | 4 | 160 |
| No traducir | 29 | 1.095 |

«Se prepara, sin publicar» es `translate-hold-publication`: la licencia permite traducir esas fuentes, pero falta la sección 15 completa. El dueño decidió después no traducirlas; solo están hechos los nombres, que siguen sin publicarse.

«Lista» vale recién cuando el catálogo esté regenerado con los avisos nuevos. Antes de eso no hay que publicar ninguna traducción.

## Por fuente

| Fuente | Licencia que se usa | Evidencia | Estado | Propuesta |
|---|---|---|---|---|
| `srd-2024` SRD 5.2 | CC-BY-4.0 | [SRD 5.2](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.pdf), [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf) | Lista | Traducir |
| `srd-2014` SRD 5.1 | CC-BY-4.0 | [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf) | Lista | Traducir |
| `bfrd` Black Flag | CC-BY-4.0 | [Preguntas sobre la licencia CC](https://koboldpress.com/wp-content/uploads/2026/09/Black-Flag-Creative-Commons-FAQ-v2-3-1.pdf), [BFRD 1.2](https://koboldpress.com/wp-content/uploads/2026/09/Black-Flag-Roleplaying-v1-2.pdf) | Lista | Traducir |
| `spells-that-dont-suck` | CC-BY-4.0 | [Documento](https://www.somanyrobots.com/s/Spells-That-Dont-Suck-compressed.pdf), [KRD de KibblesTasty](https://www.kthomebrew.com/krd) | Lista | Traducir |
| `a5e-ag` Adventurer's Guide | CC-BY-4.0 | [A5ESRD](https://a5esrd.com/a5esrd), [información legal](https://a5esrd.com/s/Legal-Information.pdf) | Lista, menos 159 fichas | Traducir |
| `a5e-mm` Monstrous Menagerie | CC-BY-4.0 | [A5ESRD, capítulos 19 a 21](https://a5esrd.com/a5esrd) | Lista, menos 12 fichas | Traducir |
| `a5e-ddg` Dungeon Delver's Guide | CC-BY-4.0 | [Capítulo en el A5ESRD](https://a5esrd.com/s/A5E-SRD-DDG-1-Player-Options.pdf) | Lista | Traducir |
| `a5e-gpg` Gate Pass Gazette | CC-BY-4.0 | [Números en el A5ESRD](https://a5esrd.com/a5esrd) | Lista | Traducir |
| `ccdx` Creature Codex | OGL 1.0a | [Muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/252157-sample.pdf) | Se prepara, sin publicar | Publicar cuando se confirme la sección 15 |
| `tob2` Tome of Beasts 2 | OGL 1.0a | [Muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/334518-sample.pdf) | Se prepara, sin publicar | Igual |
| `tob3` Tome of Beasts 3 | OGL 1.0a | [Muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/416964-sample.pdf) | Se prepara, sin publicar | Igual |
| `tob-2023` Tome of Beasts 1 (2023) | OGL 1.0a | [Muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/190499-sample.pdf) | Se prepara, sin publicar | Igual |
| `toh` Tome of Heroes | OGL 1.0a | [Muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/402102-sample.pdf) | Se prepara, sin publicar | Igual |
| `vom` Vault of Magic | OGL 1.0a | [Muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/378204-sample.pdf) | Se prepara, sin publicar | Igual, y cotejar 15 objetos |
| `tob` Tome of Beasts (2016) | OGL 1.0a | [Datos de Open5e](https://api.open5e.com/v1/documents/); la [muestra oficial](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/434286-sample.pdf) no trae la declaración | Se prepara, sin publicar | Publicar cuando se confirmen declaración y sección 15 |
| `deepm` Deep Magic | OGL 1.0a | [Datos de Open5e](https://api.open5e.com/v1/documents/); [Deep Magic Volume 1](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/322900-sample.pdf) declara abiertos los conjuros ya publicados | Se prepara, sin publicar | Igual |
| `wz` Warlock Zine | OGL 1.0a | [Origen de los datos](https://github.com/open5e/open5e-api/pull/178) | Necesita al dueño | Dejar en inglés |
| `deepmx` Deep Magic Extended | OGL 1.0a | [Origen de los datos](https://github.com/open5e/open5e-api/pull/178) | Necesita al dueño | Dejar en inglés |
| `kp` Kobold Press Compilation | OGL 1.0a | [Origen de los datos](https://github.com/open5e/open5e-api/pull/178) | Necesita al dueño | Dejar en inglés |
| `open5e` Open5e Originals | OGL 1.0a | [Datos de Open5e](https://github.com/open5e/open5e-api/blob/staging/data/v1/o5e/Document.json) | Necesita al dueño | Dejar en inglés |
| `tdcs` Tal'Dorei | OGL 1.0a según Open5e | [Datos de Open5e](https://github.com/open5e/open5e-api/blob/staging/data/v1/taldorei/Document.json) | No traducir | Excluir del catálogo, si el dueño está de acuerdo |
| `book-*`, 28 publicaciones | Ninguna | Sin licencia registrada | No traducir | Dejar en inglés |

## Qué se comprobó

- **Black Flag.** La versión 0.2, la que usó Open5e, [solo ofrece ORC](https://koboldpress.com/wp-content/uploads/2024/05/Black-Flag-Roleplaying.pdf). Kobold Press después publicó las reglas [con las dos licencias, a elección](https://koboldpress.com/black-flag-roleplaying/). Comparé las 362 fichas con la 1.0 y la 1.2, ambas CC-BY: coincide el 98,9 % del texto, contra 99,0 % con la 0.2, y están todos los nombres. Por eso se usa CC-BY con el aviso de la 1.2.
- **Monstrous Menagerie.** Open5e solo registra la OGL, pero EN Publishing incluye esos capítulos en el A5ESRD, que ofrece CC-BY, OGL y ORC. Con CC-BY no hace falta la sección 15.
- **SRD 5.1 y 5.2.** Wizards pide su texto exacto y ninguna otra atribución. Se quitaron la lista de autores y el aviso OGL del SRD 5.1 de las atribuciones. Esos nombres siguen solo dentro de la sección 15 de la OGL, porque la exigen los otros libros.
- **SRD 5.2 y 5.2.1.** Open5e [corrigió los datos con la 5.2.1](https://github.com/open5e/open5e-api/blob/staging/data/raw_sources/srd_5_2/README.md) y el catálogo tiene texto de las dos, así que van las dos atribuciones oficiales.
- **`deepmx`, `kp` y `wz`.** Salieron de un módulo de Foundry basado en una wiki de aficionados, no de los libros. Ese módulo traía una sección 15 de 205 líneas, que ahora se incluye completa. También decía que usaba marcas de Kobold Press bajo su «Community Use Policy», que prohíbe cobrar por el acceso.
- **Warlock.** Kobold Press declara abiertos todos los conjuros de [Warlock Grimoire](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/294135-sample.pdf) y [Grimoire 4](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/453931-sample.pdf). [Grimoire 2](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/331321-sample.pdf) y [Grimoire 3](https://d1vzi28wh99zvq.cloudfront.net/pdf_previews/389418-sample.pdf) nombran 14 de los 43 de `wz`, más `Summon Clockwork`, que acá figura como `Summon Clockwork Beast`.
- **Las tres frases de libros.** Estaban en `ref-phb_feat-resilient`, `ref-xphb_feat-resilient` y `ref-efa_feat-potent-dragonmark`. La importación ahora borra `choose.entry` y conserva los datos. La interfaz no mostraba ese campo.

## Secciones 15 de Kobold Press

**Ninguna de las ocho páginas completas apareció en una fuente legítima.** Hay dos cosas distintas:

- **La línea propia de cada libro está completa en las ocho.** Las reproduce la sección 15 de [KPOGL](http://kpogl.wikidot.com/legal:ogl), una wiki de contenido abierto que Kobold Press no publica ni aprueba. La [página de licencias de Maatlock's Tavern](https://maatlockstavern.com/licenses) coincide en obra, año, titular y autores en `ccdx`, `tob`, `tob-2023`, `tob2`, `tob3` y `deepm`, aunque cambian la puntuación y el orden de algunos nombres. En `tob-2023`, `tob3` y `toh`, la línea de Open5e no traía los autores o los traía distintos; se reemplazó por la de KPOGL.
- **La lista de obras anteriores que cita cada libro sigue sin confirmar.** La OGL también la exige, así que `canTranslate` sigue en `false`. KPOGL cita además decenas de obras que no están en nuestra lista. No se agregaron, porque la wiki no dice qué libro cita cada una.

Se revisaron la [muestra de Tome of Beasts 3](https://koboldpress.s3.us-east-2.amazonaws.com/tob3-preview.pdf) de la editorial y las muestras oficiales de DriveThruRPG: las de los ocho libros y otras 100 de Kobold Press. Ninguna de esas 100 trae una sección 15 en su texto. No se usaron copias subidas por terceros. Alcanza con que alguien que tenga el libro copie esa página.

## Objetos reservados de Vault of Magic

No hay un índice público de los objetos reservados. Lo más cercano es la [lista de KPOGL](http://kpogl.wikidot.com/publication:vault-of-magic), con 800 objetos que esa wiki considera abiertos porque deja afuera los dos grupos reservados.

- **«Fabled Magic Items»:** según [una reseña](https://whatdoiknowjr.com/2021/12/16/what-do-i-know-about-first-impressions-vault-of-magic-5e-ogl/), esos objetos ganan poderes en los niveles 5, 9, 13 y 17. Ninguno de los 1.114 del catálogo tiene ese texto. Es un buen indicio de que Open5e no los cargó, no una prueba.
- **«Specialty Consumable items»:** la misma reseña menciona bezoares, comida y bebida mágicas y sangre de trol. No hay bezoares en el catálogo.
- **Por cotejar:** 15 objetos no tienen equivalente en la lista de KPOGL. Entre ellos hay tres pociones de sangre de trol, `Companion's Broth`, `Maiden's Tears` y `Honey of the Warped Wildflowers`. Están en `reviewRecords`: se pueden preparar, pero no se publican aunque el resto de `vom` quede listo. Los demás coinciden por nombre o como variante.

## Fichas quitadas del catálogo

El dueño decidió quitar 21 fichas: 14 de `tob-2023`, 1 de `tob3` y 6 de `toh`. La importación quita solo las claves de `retired-records.json` y los alias que apuntan a ellas, y se detiene si falta alguna o si algo todavía las nombra por clave. No busca por nombre.

La evidencia de las 14 de `tob-2023` sigue siendo el nombre. KPOGL tampoco las incluye, pero también omite otras 20 fichas de ese libro que no parecen reservadas. En cambio, sí incluye `Deadly Salvo` como contenido abierto: conviene mirarlo en el libro.

Qué pasa con lo que ya estaba guardado:

| Dónde | Efecto |
|---|---|
| Objetos del inventario y del fondo | Sin cambios: guardan su propia copia, con el daño. |
| Criaturas propias | Sin cambios: son una copia completa. |
| Combates en curso | Siguen con su vida, CA y defensas guardadas. La ficha avisa que ya no está disponible. |
| Plantillas de encuentro | Arrancan con el nombre, la vida, la CA y la iniciativa guardados. **Pierden las resistencias e inmunidades**, y las acciones legendarias si la plantilla no las guardó, porque salían del catálogo. El DM lo ve en las notas de la criatura; los jugadores, no. |
| `Deadly Salvo` en un libro de hechizos | Conserva nombre, nivel y si está preparado, y se puede lanzar. **Pierde el texto**, que nunca se guardó en el personaje. Avisa que ya no está disponible. |
| Favoritos | Siguen en la lista con su nombre, avisan al abrirlos y se pueden quitar. |
| Invocaciones | Avisan que la ficha ya no está. |
| Copias de seguridad | Se restauran igual, con los mismos avisos. |

Un caso aparte: los combatientes viejos sin clave guardada buscan su ficha por nombre. Para `Ia'Affrat` y `Spawn of Arbeyach` ahora se abre sola la de Tome of Beasts de 2016, que es la única que queda con ese nombre. No cambia los datos del combate.

Los nombres de algunas fichas quitadas siguen dentro del texto de otras: `Mechuiti` en `tob_apau-perape`, `tob-2023_apau-perape` y `tob-2023_behtu`, `Camazotz` en `vom_staff-of-camazotz` y `Snow Queen` en `vom_talisman-of-the-snow-queen`. También quedan en el catálogo las versiones de 2016 de `Ia'Affrat` y `Spawn of Arbeyach`. No estaban en la lista aprobada y no se tocaron.

## Fichas apartadas

Siguen en el catálogo en inglés, pero no se traducen. La lista completa está en `excludeRecords`.

- **`a5e-ag` (159) y `a5e-mm` (12):** su texto no coincide lo suficiente con los PDF del A5ESRD ni con el SRD 5.1. Varias pueden venir de a5e.tools, que [advierte](https://a5e.tools/node/2424) que no sirve como referencia de contenido abierto. El corte es automático: menos de 50 % de coincidencia, o menos de 75 % si tampoco aparece el nombre. Puede haber fichas válidas entre ellas. No se compararon los capítulos 7, 9, 13 y 15.

## Qué tiene que decidir el dueño

1. **Secciones 15 de Kobold Press.** Conseguir la página de `ccdx`, `tob`, `tob-2023`, `tob2`, `tob3`, `toh`, `vom` y `deepm` en un ejemplar propio. **Sin resolver.**
2. **Contenido reservado.** Resuelto: se quitan las 21 fichas. Falta decidir qué hacer con las menciones y las dos fichas de 2016 que se nombran arriba.
3. **`vom`.** Cotejar los 15 objetos de `reviewRecords` con el índice del libro. **Sin resolver.**
4. **`tdcs`.** No encontré la declaración de contenido abierto de Green Ronin. Solo hay un aviso de «All rights reserved». **Sin resolver.**
5. **`deepmx`, `kp` y `wz`.** Hay que verificar cada conjuro contra un libro, o dejarlos en inglés.
6. **`open5e`.** Varias subclases dicen que se comparan con las del libro básico y dos conjuros dicen que reemplazan a otros que no son del SRD. Hay que decidir si eso es aceptable antes de adaptarlos.
7. **Línea propia en la sección 15.** La OGL pide título, año y titular del contenido abierto original que se agregue. Falta que el dueño defina esos datos si las traducciones de fuentes OGL se publican.
8. **Nombres de los libros `book-*`.** Se muestran como procedencia, con «Wizards RPG Team» como autor. Hay que decidir si eso choca con el pedido de no agregar atribuciones.

## Después de unir las ramas

1. Correr `pnpm catalog:import`. Se regeneran `NOTICE.txt`, `sources.json`, `manifest.json`, los índices y los paquetes, en una carpeta de versión nueva. En una prueba aparte, con los datos guardados, quedaron 10.380 de las 10.401 fichas: 3.526 monstruos, 3.457 objetos, 2.278 hechizos y 1.119 opciones. Hasta regenerarlo, las 21 siguen en la app.
2. Correr `pnpm catalog:check` y las pruebas.
3. Hacer que el armado de traducciones de `idiomas-catalogo` use `canPrepareTranslation` al preparar y `canTranslate` al publicar, en lugar de su lista propia. **Hecho:** lo controlan `pnpm catalog:check` y `tests/catalogTranslations.test.ts`.
4. En la pantalla de fuentes, mostrar el campo nuevo `openGameContent` de `sources.json` y agregarlo al tipo de `frontend/src/lib/api/catalog.ts`. El aviso `modifications` llega en español y necesita versión en cada idioma. No hace falta nada más: la sección 15 y las atribuciones usan campos que ya se muestran.
5. Al unir, revisar los cambios chicos de esta rama en `catalog.ts`, `combat.ts`, `CombatantSheetModal`, `SummonModal`, `CharacterSpellbook` y `CastDialog`: los avisos nuevos están en español y necesitan versión en cada idioma.
6. En las traducciones, conservar en inglés los avisos legales y las licencias.
