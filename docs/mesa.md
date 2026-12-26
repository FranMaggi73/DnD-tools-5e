# Mesa: propuesta para la etapa 2

La etapa 1 dejó el motor en `frontend/src/lib/mesa/` y una página de prueba (ver [probar-local.md](probar-local.md)).
Nada de eso está conectado a la aplicación. Esto es lo que falta decidir para conectarlo.

Con 300 paredes, 12 luces y 20 fichas, la vista de jugador da 75 cuadros por segundo a 360 px con el procesador seis
veces más lento, y 20 si además se dibuja sin placa de video. Falta probarla en un celular de verdad.

## Cómo se guarda

| Documento | Contenido | Quién lo lee | Tamaño |
| --- | --- | --- | --- |
| `maps/{mapa}` | Nombre, medidas, grilla, luz ambiente, paredes, puertas y luces | La campaña, si el mapa está a la vista | 300 paredes: 6 KB compactas |
| `map_images/{mapa}` | La imagen comprimida. No cambia nunca | Igual que el mapa | Hasta 700 KB |
| `map_tokens/{ficha}` | Una ficha: lugar, tamaño, visión, luz, dueño | Igual que el mapa | Menos de 1 KB |
| `map_secrets/{mapa}` | Notas, puertas secretas y fichas ocultas | Solo quien dirige | Pocos KB |
| `map_explored/{mapa_persona}` | Lo que ya vio, un bit por marca | Esa persona y quien dirige | 8 KB como mucho |

La imagen va aparte para que abrir una puerta no la mande de nuevo. Paredes, imagen y explorado se excluyen de los
índices. El límite es 1 MiB por documento.

**La imagen: ¿adentro de Firestore o por enlace?** Storage quedó descartado: desde febrero de 2026 exige el plan pago.

| | Adentro, comprimida | Por enlace |
| --- | --- | --- |
| Calidad | WebP de 2048 px. Medido: 82 a 114 KB el mapa de ejemplo; 426 a 645 KB con mucho grano agregado | La original |
| Se rompe | No | Si el sitio la borra, la cambia o bloquea el uso desde otras páginas |
| CORS | No aplica | Se puede dibujar sin permiso, pero no comprimir ni copiar |
| Privacidad | Solo la campaña | El sitio ve la conexión de cada jugador, y la dirección puede contar de más |
| Costo | 1 GiB para todo el proyecto: unos 1.700 mapas de 600 KB | Nada |

Recomiendo guardarla adentro. Si no entra en 700 KB, se baja la calidad y después el tamaño, y se avisa.

## Lecturas y escrituras

Estimación para 4 horas, 1 persona dirigiendo y 5 jugando, un mapa y 25 fichas. Son supuestos altos, no mediciones.

| | Escrituras | Lecturas |
| --- | --- | --- |
| 600 movimientos, guardados al soltar (los reciben 6 y las reglas leen 2 documentos) | 600 | 4.800 |
| 60 cambios de puertas y luces (las reglas leen 1) | 60 | 420 |
| Explorado: hasta una vez por minuto por jugador (las reglas leen 1) | 1.200 | 1.200 |
| 24 entradas o reconexiones, de unas 31 lecturas | 0 | 750 |
| **Mapa** | **1.860** | **7.170** |
| Combate, como hoy: unas 300 acciones | 1.200 | 9.000 |
| **Sesión** | **3.060 (15 %)** | **16.170 (32 %)** |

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

1. **Mapa para el rol:** subir la imagen, ajustar la grilla, mover fichas. Sin paredes. Incluye reglas y los 4 idiomas.
2. **Luces:** paredes, puertas, luces, visión y zonas exploradas.
3. **Mesa:** nombre nuevo, combate sobre el mapa, ocultos e invocaciones.
4. **Comodidades:** transformaciones, copiar mapas, plantillas con fichas.

## Lo que tenés que decidir

| Decisión | Recomiendo |
| --- | --- |
| ¿Imagen adentro o por enlace? | Adentro, comprimida |
| ¿Se acepta que un jugador con conocimientos pueda espiar el mapa? | Sí, dicho claro en la pantalla de quien dirige |
| ¿Lo explorado es de cada jugador o del grupo? | De cada uno: si el grupo se separa, no se cuentan solos lo que vieron |
| ¿El jugador ve mientras arrastra o recién al soltar? | Mientras arrastra, como en la prueba. Permite asomarse y volver |
| ¿Quién mueve las fichas de los jugadores fuera de su turno? | Cada uno la suya, siempre; quien dirige puede trabarlas |
| ¿Quién abre las puertas? | Solo quien dirige, al principio |
| ¿Cómo cuentan las diagonales? | 5 pies cada una, como la regla básica; opción por campaña |
| ¿Cuántos mapas por campaña? | 20, para cuidar el espacio gratuito |
