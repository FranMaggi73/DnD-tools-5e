# Traducir un paquete

Instrucciones completas para quien traduzca **un paquete en los tres idiomas**: español, portugués de Brasil y chino simplificado. Un paquete son de 2 a 5 lotes de la misma familia de fuentes, para que las frases se repitan. Se pueden repartir muchos a la vez: ningún texto está en dos lotes y ningún archivo está en dos paquetes.

Reemplazá `PAQUETE` por el paquete asignado (por ejemplo `srd-2014-monsters`), `LOTE` por cada uno de sus lotes e `IDIOMA` por `es`, `pt-BR` o `zh-Hans`.

## Para quien coordina

- Los nombres de las tres etapas ya están traducidos y revisados. Los demás textos los citan («dos ataques de mordisco»), así que todos tienen que partir de una rama que ya los tenga.
- `node scripts/catalog/i18n/packages.mjs` muestra los paquetes, su tamaño y lo hecho por idioma. Se calcula a partir de los archivos traducidos: no hay ninguna lista para mantener a mano.
- Conviene terminar la etapa 1 antes de repartir la 2, que reutiliza esas frases y esos términos.
- **Solo quien coordina cambia** `glossary.json`, `phrases.txt`, las herramientas y los nombres. Entre etapas, lee las tablas de `docs/i18n/informes/`, decide los términos, los agrega y rehace `glosario.md` con `review.mjs`.
- Después de unir los lotes, corré `pnpm catalog:translate` y `pnpm catalog:check`, y guardá lo que cambió en `frontend/static/catalog`. Eso los muestra en la app; no hay que tocar código. Quien traduce un paquete no lo corre.
- La etapa 3 (Kobold Press) **no se traduce**, por decisión del dueño. Sus paquetes no aparecen en el reparto ni cuentan como pendientes. Los nombres ya hechos quedan en la memoria y `build.mjs` no los publica.

## Límites

- Traducí vos. Sin servicios externos y sin programas que reemplacen palabra por palabra. Sí podés escribir una vez una frase de reglas entera en cada idioma y repetirla con las cifras de cada ficha.
- **Los avisos legales y las licencias quedan en inglés,** palabra por palabra. No están en las hojas; si encontrás uno, no lo traduzcas e informalo.
- Escribí solo los archivos que muestra `packages.mjs --package PAQUETE`: los de `memory/`, siempre con `apply.mjs`, y tu informe. No toques el glosario, las frases, las herramientas, el catálogo ni otros lotes.
- No copies traducciones de libros sin licencia abierta. El SRD oficial en español es CC-BY-4.0 y sirve de referencia, pero usa metros y otra versión del texto: no lo pegues.
- No hagas push ni pull request. Guardá en git **después de cada lote**, solo tus archivos: si se corta el trabajo, no se pierde nada.

## Pasos

Hace falta una versión de Node que lea TypeScript directamente; se probó con la 26.15. Todo se corre desde la raíz del repositorio.

1. Mirá qué te toca y por dónde seguir. Si el trabajo se cortó, este mismo comando dice cuál es el próximo lote y en qué idiomas falta:

   ```
   node scripts/catalog/i18n/packages.mjs --package PAQUETE
   ```

2. Copiá `docs/i18n/informes/PLANTILLA.md` como `docs/i18n/informes/PAQUETE.md` y anotá ahí todo lo que haya que decidir.
3. Leé `scripts/catalog/i18n/glossary.json`. Son los términos obligatorios, incluidos los nombres de los conjuros del SRD.

Después, para cada lote:

4. Pedí la hoja, en un idioma y después en los otros para ver sus nombres:

   ```
   node scripts/catalog/i18n/batches.mjs --batch LOTE --lang IDIOMA
   ```

   - `12 [actions.0.desc] "..."`: texto 12, hay que traducirlo.
   - `name [...] "Bite" => Mordisco`: nombre ya traducido de esa ficha. Usalo igual cuando el texto lo cite.
   - `done [...] "..." => ...`: ya está en otro lote. No lo incluyas.
   - `NOT TRANSLATED YET`: falta un nombre. Pará y avisá.

5. Pedí las frases fijas que aparecen en ese lote, y usalas tal cual:

   ```
   node scripts/catalog/i18n/phrases.mjs --batch LOTE
   ```

   `$1` es un número o unos dados, `%1` un daño, `&1` un tamaño, `~` una tirada de salvación, `@N` la criatura con su artículo («el dragón»), `@^N` lo mismo con mayúscula y `@dN` «del dragón». Ajustá género y contracciones: «n@N» es «no dragão».

6. Si una frase o un término no está ahí, buscá cómo se tradujo antes:

   ```
   node scripts/catalog/i18n/phrases.mjs --find "Frightful Presence" --max 10
   ```

   Si tampoco aparece, elegí vos, usalo igual en todo el paquete y anotalo en «Términos nuevos» de tu informe.

7. Escribí las traducciones en tres archivos JSON **fuera del repositorio**, con el número de cada texto: `{"1":"...","2":"..."}`. Los números son los mismos en los tres idiomas.
8. Convertí cada uno en su archivo. Si falta o sobra un número, lo dice y no escribe nada:

   ```
   node scripts/catalog/i18n/apply.mjs --batch LOTE --lang IDIOMA --from HOJA.json
   ```

9. Validá y anotá en el informe el resultado de la **primera** pasada:

   ```
   node scripts/catalog/i18n/validate.mjs --batch LOTE --lang IDIOMA
   ```

   - Cada `ERROR` se corrige en la hoja y se repite el paso 8. No cambies el validador: si creés que se equivoca, informalo.
   - Cada `note` se mira. Puede ser una falsa alarma, pero hay que decir por qué.

10. **Releé todo contra el inglés,** en los tres idiomas. El validador no entiende el significado. Buscá lo que figura en «Qué revisar».
11. Validá otra vez, actualizá el informe y guardá en git los tres archivos del lote y el informe.

Un lote está terminado con 0 errores, los avisos explicados y todo releído. El paquete, cuando `packages.mjs --package PAQUETE` dice que no falta ninguno. Ese comando solo cuenta textos: no reemplaza al validador ni a la relectura.

## Reglas para los tres idiomas

- **Cifras y formato iguales al inglés:** números, dados, CD, `**`, `_`, listas, tablas y líneas en blanco. Dados con espacios: `2d8 + 5`.
- **Pies y libras,** sin convertir. Las millas también quedan.
- **Un mismo texto, una misma traducción.** Las frases de reglas se repiten cientos de veces: usá las de `phrases.mjs` y las de la tabla tal cual.
- **Los nombres citados son los de la ficha.** Si la acción se llama «Constreñir», el texto dice «usa Constreñir».
- **Un nombre puede servir a muchas criaturas.** «Gore» es del jabalí y también del minotauro: elegí una palabra que valga para todas.
- **No arregles las reglas.** Si el inglés está mal, traducí lo que dice e informalo. Sí se completa la puntuación: «First Failure The target…» lleva dos puntos.
- `limited_to_form` se traduce como frase corta. Los usos por día y el costo de las acciones legendarias no aparecen en la hoja: los arma la interfaz.
- **Libros con nombres propios:** los de personas y lugares inventados no se traducen.
- V, S y M quedan igual en los componentes; se traduce el material entre paréntesis.

## Frases fijas

| English | es | pt-BR | zh-Hans |
|---|---|---|---|
| Melee Attack Roll: +7, reach 5 ft. | Ataque cuerpo a cuerpo: +7, alcance 5 pies. | Ataque corpo a corpo: +7, alcance 5 pés. | 近战攻击检定：+7，触及5尺。 |
| Ranged Attack Roll: +7, range 80/320 ft. | Ataque a distancia: +7, alcance 80/320 pies. | Ataque à distância: +7, alcance 80/320 pés. | 远程攻击检定：+7，射程80/320尺。 |
| Melee or Ranged Attack Roll: +5, reach 5 ft. or range 30/120 ft. | Ataque cuerpo a cuerpo o a distancia: +5, alcance 5 pies o 30/120 pies a distancia. | Ataque corpo a corpo ou à distância: +5, alcance 5 pés ou 30/120 pés à distância. | 近战或远程攻击检定：+5，触及5尺或射程30/120尺。 |
| Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: | Ataque con arma cuerpo a cuerpo: +4 a impactar, alcance 5 pies, un objetivo. Impacto: | Ataque com arma corpo a corpo: +4 para acertar, alcance 5 pés, um alvo. Acerto: | 近战武器攻击：命中 +4，触及5尺，单一目标。命中： |
| 14 (2d8 + 5) Slashing damage plus 3 (1d6) Fire damage. | 14 (2d8 + 5) de daño cortante más 3 (1d6) de daño de fuego. | 14 (2d8 + 5) de dano cortante mais 3 (1d6) de dano de fogo. | 14（2d8 + 5）点挥砍伤害外加3（1d6）点火焰伤害。 |
| Dexterity Saving Throw: DC 15, each creature in a 60-foot Cone. | Tirada de salvación de Destreza: CD 15, cada criatura en un cono de 60 pies. | Salvaguarda de Destreza: CD 15, cada criatura em um Cone de 60 pés. | 敏捷豁免检定：DC 15，60尺锥状区域内的每个生物。 |
| …in a 60-foot-long, 5-foot-wide Line. | …en una línea de 60 pies de largo y 5 pies de ancho. | …em uma Linha de 60 pés de comprimento e 5 pés de largura. | 长60尺、宽5尺的线状区域内的每个生物。 |
| …in a 5-foot Emanation originating from the azer. | …en una emanación de 5 pies que se origina en el azer. | …em uma Emanação de 5 pés originada no azer. | 以阿泽尔为源点的5尺光环内的每个生物。 |
| one creature the dragon can see within 60 feet | una criatura que el dragón pueda ver a 60 pies o menos | uma criatura que o dragão possa ver a até 60 pés | 60尺内一个巨龙能看见的生物 |
| Failure: / Success: Half damage. / Failure or Success: | Fallo: / Éxito: la mitad del daño. / Fallo o éxito: | Falha: / Sucesso: metade do dano. / Falha ou Sucesso: | 失败： / 成功：伤害减半。 / 失败或成功： |
| First Failure / Second Failure | Primer fallo: / Segundo fallo: | Primeira Falha: / Segunda Falha: | 第一次失败： / 第二次失败： |
| The target has the Prone condition. | El objetivo tiene el estado de derribado. | O alvo fica com a condição Caído. | 目标陷入倒地状态。 |
| the Grappled condition (escape DC 14) | el estado de agarrado (CD 14 para escapar) | a condição Agarrado (CD 14 para escapar) | 受擒状态（逃脱DC 14） |
| until the end of its next turn | hasta el final de su siguiente turno | até o final do próximo turno dele | 直至其下一回合结束 |
| repeats the save at the end of each of its turns, ending the effect on itself on a success | repite la tirada de salvación al final de cada uno de sus turnos; si la supera, se libra del efecto | repete a salvaguarda no final de cada um dos turnos dele, encerrando o efeito sobre si em caso de sucesso | 在其每个回合结束时重复该豁免检定，成功则终止自身受到的该效应 |
| can't take this action again until the start of its next turn | no puede volver a realizar esta acción hasta el principio de su siguiente turno | não pode realizar esta ação novamente até o início do próximo turno dele | 直到其下一回合开始前不能再次执行此动作 |
| makes two Rend attacks | realiza dos ataques de desgarro | faz dois ataques de Dilacerar | 发动两次撕扯攻击 |
| It can replace one attack with a use of Spellcasting to cast Fear. | Puede sustituir un ataque por un uso de Lanzamiento de conjuros para lanzar terror. | Ele pode substituir um ataque por um uso de Conjuração para conjurar Medo. | 它可以将其中一次攻击替换为使用“施法”施展恐惧术。 |
| using Charisma as the spellcasting ability (spell save DC 17, +9 to hit with spell attacks) | usando el Carisma como aptitud mágica (CD de salvación de conjuros 17, +9 a impactar con ataques de conjuro) | usando Carisma como atributo de conjuração (CD de salvaguarda de magia 17, +9 para acertar com ataques de magia) | 并以魅力作为施法属性（法术豁免DC 17，法术攻击命中 +9） |
| requiring no Material components / no spell components | sin necesitar componentes materiales / sin necesitar componentes | sem precisar de componentes Materiais / sem precisar de componentes | 无需材料成分 / 无需法术成分 |
| **At Will:** / **1/Day Each:** | **A voluntad:** / **1/día cada uno:** | **À vontade:** / **1/dia cada:** | **随意：** / **每日各1次：** |
| (level 3 version) | (versión de nivel 3) | (versão de nível 3) | （3环版本） |
| makes a DC 12 Wisdom (Medicine) check | hace una prueba de Sabiduría (Medicina) con CD 12 | faz um teste de Sabedoria (Medicina) CD 12 | 进行一次DC 12的感知（医药）检定 |
| Large or smaller creature | criatura Grande o más pequeña | criatura Grande ou menor | 大型或更小的生物 |
| moved 20+ feet straight toward it | se movió 20 pies o más en línea recta hacia ella | tiver se movido 20 pés ou mais em linha reta na direção dela | 朝目标沿直线移动了至少20尺 |
| (Recharge 4-6) / (3/Day, or 4/Day in Lair) | (recarga 4-6) / (3/día o 4/día en la guarida) | (recarga 4-6) / (3/dia ou 4/dia no covil) | （充能4-6） / （每日3次，巢穴内每日4次） |

Las frases de ataque no se pueden cambiar: la app las lee para armar los botones de tirada. En español nunca «Tirada de ataque cuerpo a cuerpo».

## Español

- «Tú», no «vos» ni «usted». Español neutro.
- Minúscula para ataques, conjuros, estados, tipos de daño, idiomas y criaturas dentro del texto: «dos ataques de mordisco», «lanza terror». Mayúscula inicial para las demás acciones citadas («usa Constreñir»), las características, las habilidades y los tamaños.
- Los conjuros van sin comillas aunque sean verbos: «para lanzar hacer añicos».
- Agarrado por algo: «tiene el estado de agarrado (CD 14 para escapar) por uno de los cuatro tentáculos».
- Teletransportar a otro: primero la distancia y después a quién. «El balor se teletransporta hasta 60 pies, o teletransporta esa misma distancia a un demonio…».

## Portugués de Brasil

- «Você». Portugués de Brasil, no de Portugal.
- Mayúscula para condiciones, Vantagem, Desvantagem, Pontos de Vida, áreas, conjuros y acciones citadas. Minúscula para tipos de daño.
- Los nombres de rasgos y acciones llevan mayúscula solo en la primera palabra; al citarlos en un texto, en todas: nombre «Lâmina elétrica», texto «ataque de Lâmina Elétrica».
- «Dele / dela» cuando «seu» no deja claro de quién es el turno.

## Chino simplificado

- Puntuación china de ancho completo, también en los paréntesis: 14（2d8 + 5）点. Sin espacio entre cifras y caracteres; «DC 14» sí lleva espacio.
- Acciones y rasgos citados entre “”. Ataques y conjuros, sin comillas.
- 尺, 寸, 磅 y 英里. No uses 里 para las millas.
- Escribí con caracteres los números que en inglés van en palabras: 两次, 三次.
- 作为…的盟友行动 para «acts as an ally». 视…为盟友 dice solo que lo considera aliado.
- «推离@，至多30尺»: con la coma, para que 30 pies sea lo que se mueve y no la distancia final.

## Qué revisar

En el piloto el validador pasó con estos problemas adentro:

- El sujeto cambia a mitad de la frase y queda aplicado el estado a quien no es.
- Un límite pierde su alcance: «una vez por criatura» leído como «una vez en total».
- El orden deja una distancia pegada a lo que no corresponde.
- Un arma o un conjuro con un nombre distinto del que tiene en su propia ficha.
- Una palabra fuera de su sentido de juego: *trait*, *save*, *check*, *turn* y *round* no son intercambiables con otras parecidas.
- Números en palabras («three») y «half», «once», «twice». El validador avisa los más comunes, no «one».
- «Puede» o «debe» de más o de menos, y «no más de» por «al menos».

## Qué informar

Todo va en `docs/i18n/informes/PAQUETE.md`, con las secciones de la plantilla. Al terminar, avisá el paquete, el commit, los errores que quedan (tienen que ser 0) y cuántos términos nuevos propusiste. No informes tiempo ni tokens si tu herramienta no los muestra: no los estimes.
