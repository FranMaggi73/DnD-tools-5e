# Informe del paquete srd-2024-monsters

## Avance

| Lote | es | pt-BR | zh-Hans | Releído completo |
|---|---|---|---|---|
| srd-2024-monsters-02 | 435/435 | 435/435 | 435/435 | sí |
| srd-2024-monsters-03 | 401/401 | 401/401 | 401/401 | sí |
| srd-2024-monsters-04 | 150/150 | 150/150 | 150/150 | sí |

## Términos nuevos

| English | es | pt-BR | zh-Hans | Dónde aparece | Por qué |
|---|---|---|---|---|---|
| Swim Speed | velocidad nadando | Deslocamento de Natação | 游泳速度 | pulpo gigante, caballito de mar | Sigue a «velocidad volando» del glosario |
| Long Jump | salto de longitud | Salto em Distância | 跳远 | rana, sapo, león | Término de reglas de 2024 |
| High Jump | salto de altura | Salto em Altura | 跳高 | rana, sapo | Término de reglas de 2024 |
| running start | carrerilla | corrida | 助跑 | rana, sapo, león | |
| Heavily Obscured | zona muy oscura | Totalmente Obscurecido | 重度遮蔽 | pulpo gigante | |
| Cube / Cylinder | cubo / cilindro | Cubo / Cilindro | 立方区域 / 柱状区域 | áreas | Completa la serie cono, línea, esfera |
| Ethereal Plane / Border Ethereal | Plano Etéreo / Frontera Etérea | Plano Etéreo / Fronteira Etérea | 以太位面 / 边界以太 | fantasma | |
| Elemental Plane of Air / Fire | Plano Elemental del Aire / del Fuego | Plano Elemental do Ar / do Fogo | 气元素位面 / 火元素位面 | genios | |
| stat block | perfil | bloco de estatística | 数据卡 | semidragón, íncubo | |
| Failure by 5 or More: | Fallo por 5 o más: | Falha por 5 ou mais: | 失败且低于DC至少5点： | homúnculo | |
| Hit or Miss: | Impacto o fallo: | Acerto ou erro: | 命中或未命中： | diablo gélido | |
| Verbal / Somatic component | componente verbal / somático | componente Verbal / Somático | 言语成分 / 姿势成分 | acechador invisible, naga | |
| ichor | icor | icor | 脓液 | demonios | |
| Vampire Form Only (y las demás formas) | Solo en forma de vampiro | Somente em forma de vampiro | 仅限吸血鬼形态 | vampiro, licántropos | Campo `limited_to_form` |
| X-humanoid hybrid form | forma híbrida de X y humanoide | forma híbrida de X e humanoide | X与类人混合形态 | licántropos | |
| Forbiddance / Running Water / Stake to the Heart / Sunlight | Prohibición / Agua corriente / Estaca en el corazón / Luz del sol | Proibição / Água Corrente / Estaca no Coração / Luz do Sol | 禁入 / 流水 / 木桩穿心 / 阳光 | vampiro, engendro vampírico | Debilidades; no están en la hoja de nombres |
| resting place | lugar de descanso | local de descanso | 安息之所 | vampiro | |
| Holy Water | agua bendita | Água Benta | 圣水 | vrock | |

## Frases que conviene fijar

Todas con el formato de `phrases.txt`:

```
@^N makes two attacks, using X or Y in any combination.|@^N realiza dos ataques, usando su X o su Y en cualquier combinación.|@^N faz dois ataques, usando X ou Y em qualquer combinação.|@N发动两次攻击，可任意组合使用X或Y。
It can replace one attack with a use of X.|Puede sustituir un ataque por un uso de X.|Ele pode substituir um ataque por um uso de X.|它可以将其中一次攻击替换为使用“X”。
If @N dies outside the Abyss, its body dissolves into ichor, and it gains a new body instantly, reviving with all its Hit Points somewhere in the Abyss.|Si @N muere fuera del Abismo, su cuerpo se disuelve en icor, obtiene un cuerpo nuevo al instante y revive con todos sus puntos de golpe en algún lugar del Abismo.|Se @N morrer fora do Abismo, seu corpo se dissolve em icor, e ele recebe um novo corpo instantaneamente, revivendo com todos os seus Pontos de Vida em algum lugar do Abismo.|若@N死于无底深渊之外，其尸体会化作脓液，它会立即获得一具新的身体，并以全部生命值在无底深渊的某处复活。
While in sunlight, @N has Disadvantage on ability checks and attack rolls.|Mientras está bajo la luz del sol, @N tiene desventaja en las pruebas de característica y las tiradas de ataque.|Enquanto está sob a luz do sol, @N tem Desvantagem em testes de atributo e jogadas de ataque.|@N处于阳光下时，其属性检定和攻击检定具有劣势。
_Trigger:_ @^N is hit by a melee attack roll while holding a weapon.|_Detonante:_ Una tirada de ataque cuerpo a cuerpo impacta @aN mientras empuña un arma.|_Gatilho:_ @^N é atingido por uma jogada de ataque corpo a corpo enquanto empunha uma arma.|_触发：_ @N持握武器时被一次近战攻击检定命中。
```

## Nombres para corregir

| Ficha | Nombre actual | Propuesta |
|---|---|---|
| ifrit, diablo astado (*Hurl Flame*) | es: Arrojar llama | Lanzallama o Llama arrojadiza: un sustantivo entra mejor en «usando su…» |

## Dudas para hablantes

- Chino: «巨灵» para *genie* y «脓液» para *ichor*.
- Portugués: «Totalmente Obscurecido» para *Heavily Obscured*.

## Errores del texto en inglés

- `srd-2024_ice-devil`, Ice Spear: «HitomThe spear» es un resto de «Hit or Miss: The spear». Se tradujo con ese sentido.
- `srd-2024_fire-elemental`, Fire Aura: «start Hitazard burning» es un resto de «start burning».
- `srd-2024_ice-devil`, Ice Wall, y `srd-2024_ice-mephit`, Fog Cloud: la lista tiene «At Will:» vacío. Se conservó.
- `srd-2024_merfolk-skirmisher`, `srd-2024_salamander` y `srd-2024_solar`: también tienen «HitomThe» por «Hit or Miss: The».
- `srd-2024_medusa` y `srd-2024_silver-dragon-wyrmling`: «First Failure The target» y «Second Failure The target» sin dos puntos. Se añadieron en las tres lenguas.
- `srd-2024_noble`, Parry: «_Trigger_:» con los dos puntos fuera de la cursiva. `srd-2024_octopus`, Ink Cloud: «Response:» sin cursiva.
- `srd-2024_octopus`, Tentacles: conserva «Hit:», que las demás fichas de 2024 no llevan.
- `srd-2024_rust-monster`: «**Antennae**» en negrita sin motivo. Se conservó.
- `srd-2024_sphinx-of-valor`, Roar: la lista de los tres rugidos quedó en una sola línea. Se conservó.
- `srd-2024_shadow`: «Disadvantage on D20 Test» (falta la s). `srd-2024_rhinoceros`: «If target is» (falta «the»).
- `srd-2024_night-hag`, `srd-2024_oni` y `srd-2024_pit-fiend`: «At Will:» vacío. Además, la saga lista *Protection from Evil and Good* y *Magic Circle* como conjuros suyos, y el texto solo los menciona.
- `srd-2024_young-brass-dragon`, Sleep Breath: el primer resultado dice «Failure:» y debería ser «First Failure:». Se tradujo tal cual.
- `srd-2024_werebear`, Handaxe: «reach 5 ft or range» (falta el punto de «ft.»).

## Validación

- Lote 02, primera pasada: 0 errores y 4 avisos. Los 4 son «once» en Deseos (djinn e ifrit): ahí significa «una vez que» y se tradujo con «depois de» y «后».
- Lote 02, relectura: 51 líneas corregidas, casi todos de concordancia («criatura Mediana») y de «usando su…».
- Lote 03, primera pasada: 0 errores y 0 avisos.
- Lote 03, relectura: 10 frases corregidas (concordancia de tamaño, «ao Nimbo de Horror», «no guardião», enumeraciones de daño y «以魔法返回», que también se cambió en el lote 02).
- Lote 04, primera pasada: 0 errores y 0 avisos.
- Lote 04, relectura: 4 frases corregidas («forma híbrida Mediana», «nube de niebla Mediana» y mayúsculas tras dos puntos).
