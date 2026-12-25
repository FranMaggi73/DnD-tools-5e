# Informe del paquete a5e-spells

## Avance

| Lote | es | pt-BR | zh-Hans | Releído completo |
|---|---|---|---|---|
| a5e-spells-01 | 139 | 139 | 139 | sí |
| a5e-spells-02 | 142 | 142 | 142 | sí |
| a5e-spells-03 | 132 | 132 | 132 | sí |
| a5e-spells-04 | 119 | 119 | 119 | sí |
| a5e-spells-05 | 7 | 7 | 7 | sí |

## Términos nuevos

Términos propios de A5E que no estaban en el glosario ni en las frases. La misma propuesta se usa en `a5e-options`.

| English | es | pt-BR | zh-Hans | Dónde aparece | Por qué |
|---|---|---|---|---|---|
| Narrator | Narrador | Narrador | 叙事者 | casi todos los conjuros que piden una decisión | A5E no usa «DM» |
| expertise die | dado de pericia | dado de especialização | 专精骰 | calculate, ceremony | sigue a «expertise» |
| ongoing damage | daño continuo | dano contínuo | 持续伤害 | acid-arrow | |
| maneuver DC | CD de maniobra | CD de manobra | 战技DC | arcane-hand | |
| group attack rolls | tiradas de ataque en grupo | jogadas de ataque em grupo | 群体攻击检定 | animate-dead, create-undead | |
| line of effect | línea de efecto | linha de efeito | 效果线 | charm-monster, command | |
| herald (clase) | heraldo | arauto | 传令者 | arcanists-magic-aura | clase de A5E |
| heritage | herencia | herança | 血统 | alter-self | reemplaza a «race» |
| rattled | alterado | abalado | 慌乱 | confusion, contagion | estado de A5E |
| confused | confundido | confuso | 困惑 | confusion, contagion | estado de A5E |
| strife | angustia | angústia | 纷扰 | contact-other-plane | se cuenta por niveles |
| Supply | Suministro(s) | Suprimento(s) | 补给 | create-food-and-water | recurso con mayúscula |
| The Dreaming | el Ensueño | o Sonhar | 梦境界 | conjure-fey, conjure-woodland-beings | plano |
| Engineering (habilidad) | Ingeniería | Engenharia | 工程 | calculate | habilidad de A5E |
| slowed | ralentizado | lento | 缓速 | flesh-to-stone, infernal-weapon | estado de A5E |
| fatigue | fatiga | fadiga | 疲乏 | dream, greater-restoration | se cuenta por niveles; no es «exhaustion» |
| grove swarm | enjambre arbóreo | enxame de arvoredo | 树丛集群 | forest-army | criatura del conjuro |
| weakened | debilitado | enfraquecido | 虚弱 | ray-of-enfeeblement | palabra corriente; no se marca como estado |
| concentration check | prueba de concentración | teste de concentração | 专注检定 | mental-grip | regla de maniobras de A5E |
| maintenance check | prueba de mantenimiento | teste de manutenção | 维护检定 | mending | |
| rod of cancellation | vara de cancelación | bastão do cancelamento | 抹消权杖 | prismatic-wall | objeto mágico sin ficha propia |

## Frases que conviene fijar

- `until the spell ends|hasta que el conjuro termine|até a magia terminar|在法术结束前`
- `On a failed save, … or half as much on a successful one|… si la falla o la mitad de ese daño si la supera|… se falhar ou metade desse dano se tiver sucesso|豁免失败则……，豁免成功则伤害减半`
- `If not given a command, the undead only defends itself.|Si no recibe ninguna orden, el muerto viviente solo se defiende.|Se não receber um comando, o Morto-Vivo apenas se defende.|若未得到命令，该亡灵只会自卫。`

## Nombres para corregir

- Hecho: «Draconic Smite» (a5e-mm_dragonbound-warrior) pasa de «Destruição dracônica» / 龙族惩击 a «Punição dracônica» / 龙族斩, como Divine Smite. El español ya decía «Castigo».
- Pendiente para la etapa 3: los nombres de Kobold con «Destruição» o 惩击 (Bloody Smite, Draconic Smite y otros cuatro en `names-3-02.json`) siguen igual. Mientras tanto, «Draconic Smite» se llama distinto en A5E y en Kobold.

## Dudas para hablantes

- «Feérico» en portugués queda como está en el glosario; conviene que lo revise un hablante, porque las ediciones oficiales usan también «Fada».
- zh: 梦境界 (The Dreaming), 纷扰 (strife) y 慌乱 (rattled) no tienen traducción oficial.

## Errores del texto en inglés

- a5e-ag_control-water: «20-foottall» sin separar, y «Redirect Flow» sin viñeta ni negrita. La traducción conserva el formato.
- a5e-ag_color-spray: «any affect» por «any effect».
- a5e-ag_animal-shapes: «effect … end early» por «ends».
- a5e-ag_circular-breathing: el componente dice solo «S, M (material)».
- a5e-ag_conjure-woodland-beings: llama «minor woodland being» a las estadísticas que antes son «a woodland being».
- Los conjuros de conjurar, a5e-ag_control-weather y a5e-ag_creation remiten a perfiles o tablas «detailed below» que no están en la ficha.
- a5e-ag_animate-dead y a5e-ag_create-undead remiten a la página 454 del libro.
- a5e-ag_detect-thoughts «1, 000 miles» y a5e-ag_floating-disk «2, 000» y «16, 000 pounds»: sobra el espacio. La traducción usa «1 000» para que las cifras coincidan.
- a5e-ag_feeblemind y a5e-ag_glibness: barra invertida suelta («1\.» y «15\.»), conservada.
- a5e-ag_guards-and-wards: `</ li>` suelto, «Stinking clouds» sin viñeta y «Any creature that passes through it subjected» sin verbo.
- a5e-ag_glyph-of-warding: «targeting creature» y «200 gold» sin la moneda.
- a5e-ag_guardian-of-faith: «sheild». a5e-ag_earthquake: dos viñetas que son continuación de la anterior.
- a5e-ag_darkness: el componente dice solo «V, M (material)».
- a5e-ag_planar-ally: «1, 000 gold» y «10, 000 gold» con espacio de más.
- a5e-ag_invigorated-strikes y a5e-ag_rage-of-the-meek: barra invertida suelta («1d6\.» y «6d8\.»), conservada.
- a5e-ag_legend-lore: «up-todate». a5e-ag_magic-weapon: «becomes +1 magic weapon» sin artículo. a5e-ag_raise-hell: «until the start its next turn».
- a5e-ag_prismatic-spray: el rayo violeta dice que al fallar el objetivo cambia de plano «and is no longer blind»; se tradujo tal cual.
- a5e-ag_storm-of-vengeance: carácter roto «�» en «Round 5�10» y «20�50 miles» (se tradujo como «5–10» y «20 a 50») y barra invertida suelta tras cada número de asalto, conservada.
- a5e-ag_slow «d20\.» y a5e-ag_storm-kick «d6\.»: barra invertida suelta, conservada.
- a5e-ag_teleport «1, 000 miles», a5e-ag_time-stop «1, 000 feet» y a5e-ag_true-resurrection «50, 000 gold»: sobra el espacio. a5e-ag_teleport cita una tabla que no está en la ficha.
- a5e-ag_rope-trick «3-foot-by- 5-foot» y a5e-ag_wall-of-stone «10-foot-by-20- foot»: guion y espacio de más.
- a5e-ag_seed-bomb: «Pinecone.» quedó pegado al párrafo anterior.
- a5e-ag_symbol: la opción «Confused» no sigue la forma de las demás (nombres); se tradujo como «Confusión».
- a5e-ag_wish: «25, 000 gold» con espacio de más, y la viñeta «Up to 20 creatures that you can see to regain» con un «to» que sobra.
- a5e-ag_wormway: la cúpula se llama a la vez «hemisphere» y «sphere»; se tradujo tal cual.
- a5e-ag_writhing-transformation: el tiempo de lanzamiento dice «1week» sin espacio. a5e-ag_zone-of-truth: falta el punto final.

## Validación

| Lote | Errores en la primera pasada (es / pt-BR / zh-Hans) | Al final | Corregidos al releer |
|---|---|---|---|
| a5e-spells-01 | 4 / 2 / 0 | 0 | 12 |
| a5e-spells-02 | 4 / 0 / 0 | 0 | 4 |
| a5e-spells-03 | 0 / 0 / 1 | 0 | 6 |
| a5e-spells-04 | 4 / 1 / 2 | 0 | 4 |
| a5e-spells-05 | 0 / 0 / 0 | 0 | 1 |

Los errores fueron de forma, no de cifras: un número demasiado cerca de «CD de …» o de «al ataque» se leía como otra CD u otra tirada. Los avisos que quedan son falsas alarmas: «is» dentro de «declaráis» o «estáis», y «once» leído como el número once.
