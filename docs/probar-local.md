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

- **Combate**: el lobo y el lich se leen en el idioma elegido. Nihileth es de Kobold Press y avisa que su ficha está
  solo en inglés.
- **Calendario**: la fecha también se ve en Inicio. Como DM, avanzá una semana: llegan un evento secreto y uno visible.
  Como jugador, el secreto no aparece. Después de Noche Honda hay un festival de dos días, con un baile. Al elegir «Frío
  extremo» u otro clima extremo, el DM ve la regla del SRD.
- **Personajes**: conjuros, contadores de clase e inventario de Lyra y Bruna.
- **Biblioteca**: buscá con y sin acentos, y también por el nombre en inglés.

Para cerrar, Ctrl+C en la terminal. Al cerrar se borra todo lo cargado, y la próxima vez arranca con los datos de
ejemplo.

Hace falta Node, las dependencias instaladas (`pnpm install` en la raíz y en `frontend`) y Java 21. Si Java o el
emulador están en `.tools`, los encuentra solo. Si avisa que un puerto está ocupado, cerrá la otra prueba abierta.
