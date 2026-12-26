# Probar la aplicación en esta computadora

Abre la aplicación con emuladores y datos de ejemplo. No usa el proyecto real de Firebase, no pide cuenta de Google
y no toca datos de nadie.

En una terminal, desde la carpeta del repositorio que tiene esta rama:

```sh
node scripts/demo/start.mjs
```

En unos 20 segundos se abre <http://127.0.0.1:5190>. Con `--no-open` no abre el navegador.

1. En la barra verde de arriba, elegí con quién entrar: Marina (DM), Tomás (Lyra) o Ana (Bruna). Cada pestaña guarda
   su propia sesión, así que podés tener a la DM y a un jugador a la vez.
2. Abrí la campaña «Las ruinas de Valdehondo».
3. Cambiá el idioma desde el menú de la cuenta. La aplicación abre en inglés.

Qué conviene mirar:

- **Mesa, sin mapa**: el lobo y el lich se leen en el idioma elegido. Nihileth es de Kobold Press y avisa que su ficha está
  solo en inglés.
- **Calendario**: la fecha también se ve en Inicio. Como DM, avanzá una semana: llegan un evento secreto y uno visible.
  Como jugador, el secreto no aparece. Después de Noche Honda hay un festival de dos días, con un baile. Al elegir «Frío
  extremo» u otro clima extremo, el DM ve la regla del SRD.
- **Mesa, con mapa**: entrá como la DM en una pestaña y como Tomás en otra: mové a Lyra y mirá que lo nuevo
  aparece al soltarla. Abrí una puerta tocándola como la DM. Probá Regla, Probar un movimiento y Área, y «Mostrar a la
  mesa». «Ver como» muestra a la DM lo que ve cada jugador.
- **Combate sobre el mapa**: como la DM, tocá «Iniciar encuentro» y dejá marcadas las fichas que pelean. En el turno de Lyra,
  como Tomás, marcá un recorrido, tocá su ficha, elegí un ataque y tocá al lobo. A la DM le aparece el daño para confirmar,
  cambiar o descartar, y después lo puede deshacer. Probá también un conjuro de área y ocultar una criatura.
- **Personajes**: conjuros, contadores de clase e inventario de Lyra y Bruna.
- **Biblioteca**: buscá con y sin acentos, y también por el nombre en inglés.

Para cerrar, Ctrl+C en la terminal. Al cerrar se borra todo lo cargado, y la próxima vez arranca con los datos de
ejemplo.

Hace falta Node, las dependencias instaladas (`pnpm install` en la raíz y en `frontend`) y Java 21. Si Java o el
emulador están en `.tools`, los encuentra solo. Si avisa que un puerto está ocupado, cerrá la otra prueba abierta.

## Probar solo el motor del mapa

El motor tiene además su propia página de prueba, que no se publica. No usa emuladores ni Java, y no guarda nada.

```sh
node scripts/demo/mapa.mjs
```

Abre <http://127.0.0.1:5195>. Si ese puerto está ocupado, agregá `--port=5196`. En una pantalla ancha muestra la vista
de quien dirige y la de jugador a la vez; en una angosta se cambia con un botón.

- **Como jugador**: arrastrá a Bruna hasta la puerta de la derecha. No pasa hasta que quien dirige la abre, tocándola.
- **Como quien dirige**: dibujá paredes, puertas y luces, o cambiá la luz ambiente. El ícono de una flecha hacia atrás
  deshace.
- **Lyra** ve en la oscuridad y **Bruna** no: cambiá quién juega y compará.
- «Usar una imagen tuya» abre un mapa de tu computadora para probar la grilla. La imagen no sale de ahí.
- «Medir rendimiento» usa 300 paredes, 12 luces y 20 fichas, y dice cuántos cuadros por segundo salen.
