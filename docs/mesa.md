# Mesa: mapas para jugar

Las etapas 1 (mapa para el rol) y 2 (luces y visión) están conectadas en `/campaigns/[id]/mesa`, con las herramientas
para medir. Se entra desde Combate, con un enlace provisorio. El combate sobre el mapa es la etapa 3 y no está hecho.

El motor vive en `frontend/src/lib/mesa/` y no sabe de Firebase ni de idiomas; la pantalla, en
`components/mesa/`; lo guardado, en `api/maps.ts`. Todo se descarga recién al abrir la Mesa. La página de prueba del
motor sigue en [probar-local.md](probar-local.md).

## Lo que decidió el dueño

- Se acepta que un jugador con conocimientos técnicos pueda espiar el mapa. Se dice en la pantalla de quien dirige.
- Lo explorado es de cada jugador, y lo nuevo se ve **al soltar** la ficha, no mientras se arrastra.
- La imagen va adentro, comprimida. Cada quien mueve su ficha y quien dirige puede trabarlas; solo quien dirige abre
  puertas. Las diagonales cuentan 5 pies, con opción por campaña. Hay 20 mapas por campaña.

## Cómo se guarda

| Documento | Contenido | Quién lo lee |
| --- | --- | --- |
| `map_tables/{campaña}` | Qué mapa está a la vista, cómo cuentan las diagonales, si las fichas están trabadas | La campaña |
| `maps/{campaña_lugar}` | Nombre, medidas, grilla, luz, paredes y puertas publicadas, luces | Quien dirige; la campaña, si está a la vista |
| `map_images/{mapa}` | La imagen, hasta 700 KB. No cambia nunca | Igual que el mapa |
| `map_secrets/{mapa}` | Notas, las paredes de verdad si hay puertas secretas, qué criatura es cada ficha | Quien dirige |
| `map_tokens/{ficha}` | Una ficha, también las ocultas | Quien dirige; la campaña, si no está oculta y el mapa está a la vista |
| `map_explored/{mapa_persona}` | Lo que ya vio, un bit por marca, 8 KB como mucho | Esa persona y quien dirige |
| `map_areas/{mapa_persona_lugar}` | Un área que alguien mostró a la mesa. Cinco lugares por persona | Igual que el mapa |

- El lugar del mapa (0 a 19) va en el identificador: el límite de 20 no cuesta lecturas.
- Una regla entrega un documento entero o nada, así que lo secreto va siempre en otro documento. Una puerta secreta
  cerrada se publica como pared, unida a las vecinas: agregarla o cerrarla deja el mismo texto que si no existiera.
- Borrar lo explorado es una sola escritura: sube la cuenta `epoch` del mapa y lo guardado con la anterior no vale.
- La imagen se achica en el dispositivo, a 2048 px o menos y en WebP (o JPEG si el navegador no sabe). Probado: un PNG
  de 12000 × 8000 queda en 10 KB; uno de puro ruido de 35 MB, en 615 KB a 1600 px. HEIC y archivos dañados se rechazan
  con un aviso. Una imagen cortada por la mitad entra, con la parte que falta vacía.
- La copia de seguridad lleva mapas, imagen, notas y fichas; no lleva lo explorado ni las áreas a la vista.

## Lecturas y escrituras

Medido en el emulador, con quien dirige y dos jugadores a la vez. Cada documento se cuenta una vez por versión: el
emulador manda de nuevo toda la consulta en cada cambio, y Firestore real cobra solo lo que cambió.

| | Escrituras | Lecturas |
| --- | --- | --- |
| Abrir la Mesa: jugador, con 6 fichas a la vista (más lo explorado) | 0 | 10 |
| Abrir la Mesa: quien dirige, con 7 fichas y 2 mapas | 0 | 12 |
| Mover una ficha | 1 | 1 por persona |
| Abrir una puerta, en un mapa con puertas secretas | 2 | 2 quien dirige, 1 cada jugador |
| Medir, marcar un recorrido o acomodar un área | 0 | 0 |
| Mostrar un área y sacarla | 2 | 1 por persona |

A eso se suman las lecturas que hacen las reglas, que el emulador no cuenta: por cada consulta o escritura, 1 o 2.

Con esas medidas, la estimación para 4 horas, 1 persona dirigiendo y 5 jugando, con 25 fichas, queda así. La cantidad
de movimientos y puertas es un supuesto alto.

| | Escrituras | Lecturas |
| --- | --- | --- |
| 600 movimientos (los reciben 6 y las reglas leen 2 documentos) | 600 | 4.800 |
| 60 cambios de puertas y luces, con puertas secretas | 120 | 480 |
| Explorado: hasta una vez por minuto por jugador | 1.200 | 1.200 |
| 40 áreas mostradas y sacadas | 80 | 400 |
| 24 entradas o reconexiones, de unas 35 lecturas | 0 | 840 |
| **Mapa** (la propuesta decía 1.860 y 7.170) | **2.000** | **7.720** |
| Combate, como hoy: unas 300 acciones | 1.200 | 9.000 |
| **Sesión** | **3.200 (16 %)** | **16.720 (33 %)** |

Los límites gratuitos son 20.000 escrituras y 50.000 lecturas por día, y 10 GiB de descarga por mes. **Son de toda la
aplicación, no de cada campaña**: alcanzan para unas 3 mesas como esta el mismo día. Se renuevan a medianoche del
Pacífico; la página de planes avisa, además, que pasarse puede cortar el servicio hasta el mes siguiente. Las imágenes
gastan unos 15 MB por sesión. Transmitir el arrastre en vivo, a 5 envíos por segundo, sumaría unas 9.000 escrituras
y más de 54.000 lecturas: por eso se guarda al soltar.

Fuentes, revisadas el 26 de diciembre de 2026: [precios](https://firebase.google.com/docs/firestore/pricing),
[límites](https://firebase.google.com/docs/firestore/quotas),
[planes](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) y
[Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).

## Qué secretos se protegen de verdad

La visión se calcula en el dispositivo de cada jugador. Lo que llega a ese dispositivo se puede leer con las
herramientas del navegador, aunque la pantalla lo muestre negro.

- **Protegido por reglas:** fichas ocultas y la luz que llevan, notas, mapas sin mostrar, y puertas secretas cerradas.
  Estas se publican como un tramo más de pared, unido a los vecinos; un tramo suelto las delataría.
- **No protegido:** la imagen completa, todas las paredes, puertas comunes y luces, y las fichas **no ocultas** que
  están detrás de una pared. Un jugador con conocimientos podría ver el mapa entero.
- **Tampoco:** que un jugador no atraviese paredes. Las reglas pueden exigir que mueva solo su ficha, no por dónde.

Para una mesa de amigos alcanza. La costumbre a enseñar: lo que tiene que ser sorpresa va oculto hasta que aparece.

Al dejar de mostrar un mapa, quien ya lo tenía abierto deja de verlo en el acto porque la pantalla lo suelta. Las
fichas y el mapa que ya recibió siguen en la memoria de ese navegador hasta que cierra la página.

## Medir

Regla con paradas, recorrido de una ficha y áreas (`measure.ts`). Las usa cualquiera, con y sin combate. Nada se guarda
salvo un área, al tocar «Mostrar a la mesa».

- **Reglas usadas**, del [SRD 5.2.1](https://www.dndbeyond.com/srd): entrar a un casillero vecino, también en diagonal,
  cuesta 1; si es terreno difícil, 2 («Playing on a Grid»). Correr suma otra vez la velocidad («Dash»). Un cono es tan
  ancho como lejos está de su origen; el cubo nace en una de sus caras; la línea tiene largo y ancho.
- **Qué casillero alcanza un área.** El SRD define las figuras, pero **no dice** qué hacer con un casillero cortado.
  Acá cuenta si su **centro** queda dentro. Una ficha está alcanzada si lo está alguno de sus casilleros. Es una elección
  nuestra: si la mesa prefiere otra, cambia `areaCells`. Las áreas son rectas: no usan la cuenta de diagonales.
- **Paredes.** El SRD deja afuera lo que tiene tapadas todas las líneas rectas desde el origen («Area of Effect»). La
  pantalla raya esos casilleros y lo aclara en la lista, pero no los saca: decide la mesa.
- **Velocidad.** La del personaje, con forma, estados y cansancio, como en su ficha. Quien juega la tiene solo del
  suyo; quien dirige, también de las criaturas de la biblioteca, sin sus estados del combate. Si no se sabe, se escribe
  y vale solo en ese dispositivo.
- **Secretos.** El alcance, los avisos de pared y las fichas alcanzadas usan solo las fichas a la vista y las paredes
  que esa persona ya vio. Si «Mover acá» se topa con una que no vio, la ficha queda antes.
- **Para la etapa 3:** `measure.place(lugar, { shape, size, width, label })` abre un área con la medida de un conjuro.
  La emanación del SRD no está: sale de una criatura y se mueve con ella.

## Cómo se une con el combate

- **Vínculo.** La ficha guarda `characterId` y, durante un combate, `combatantId`. El combatiente no cambia, así que se
  puede combatir sin mapa como hoy. Al iniciar, se eligen fichas del mapa y entran sin moverse; al terminar, quedan.
- **Ocultos.** Ocultar un combatiente oculta su ficha en la misma operación, y al revés.
- **Deshacer.** Sacar a alguien del combate no borra su ficha, así que deshacerlo solo la vuelve a vincular. Los
  movimientos tienen su propio deshacer: en el del combate, que guarda 10 pasos, taparían los golpes.
- **Invocaciones.** Aparecen al lado de quien invoca y las mueve su jugador.
- **Transformaciones.** La ficha toma tamaño y visión de la forma, y recupera los suyos al volver.
- **Computadora:** mapa a la izquierda y turnos en una columna plegable a la derecha. Sin mapa, la lista como hoy.
- **Celular:** dos pestañas, Mapa y Turnos, con el turno actual siempre arriba. Tocarlo centra el mapa en esa ficha.

## De Combate a Mesa sin romper nada

1. Se publican primero las reglas nuevas, que solo agregan colecciones. Los encuentros no se tocan: sin mapa, siguen igual.
2. `/combat` sigue existiendo y lleva a `/mesa`, para enlaces guardados.
3. Una pestaña vieja sigue combatiendo, sin ver el mapa. Si desde ahí se oculta a alguien, su ficha queda a la vista
   hasta que quien dirige abra la versión nueva, que la corrige sola. Conviene pedir que se recargue.
4. La copia de seguridad y el borrado de campañas tienen que incluir los mapas.

## Etapas

1. **Mapa para el rol** (hecha): imagen, grilla, fichas, reglas, copia y 4 idiomas.
2. **Luces** (hecha): paredes, puertas, luces, visión, zonas exploradas y medidas.
3. **Mesa:** nombre nuevo, combate sobre el mapa, ocultos e invocaciones, abrir el área desde un conjuro.
4. **Comodidades:** transformaciones, copiar mapas, plantillas con fichas.

## Límites conocidos

- Falta probar en un celular de verdad, en Firefox y en Safari. Todo se probó en Edge, con toques simulados.
- Las fichas grandes no pasan por donde no entran. Las reglas permiten apretarse con terreno difícil: eso lo hace quien
  dirige, que mueve sin límites.
- Las reglas de Firestore no pueden impedir que alguien con conocimientos lleve su propia ficha a través de una pared.
