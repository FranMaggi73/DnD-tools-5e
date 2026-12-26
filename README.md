# D&D Tools 5e — Firebase Spark

Aplicación estática SvelteKit para campañas de D&D 5e. Usa Firebase Authentication
(Google), Cloud Firestore y Firebase Hosting. No necesita ejecutar el backend Go,
Redis, Cloud Functions, Cloud Run ni habilitar Blaze. Open5e sigue siendo la fuente
externa de criaturas, condiciones y objetos.

## Proyecto configurado

Esta copia usa **dnd5etools-73** (DnD5eTools), con el alias `default` en
`.firebaserc`. La configuración web está en `frontend/.env.local`, que Git ignora.
La publicación web es https://dnd5etools-73.web.app.

## Configuración para otro proyecto

1. Creá un proyecto en la [consola de Firebase](https://console.firebase.google.com/)
   y mantenelo en el plan **Spark**. No enlaces una cuenta de facturación.
2. Registrá una aplicación web y copiá su configuración a `frontend/.env.local`,
   usando `frontend/.env.example` como base. Estos valores identifican la app web;
   no uses una clave privada de cuenta de servicio.
3. Habilitá **Authentication → Sign-in method → Google**. Configurá el correo de
   soporte y revisá los dominios autorizados: el dominio de Hosting y `localhost`
   para desarrollo. Las invitaciones por correo requieren un email verificado.
4. Creá una base **Cloud Firestore Standard, Native mode**. Elegí la región antes
   de crearla; la aplicación funciona con una base `(default)`. No actives acceso
   público ni uses las reglas de prueba.
5. Instalá Node.js 22 y pnpm 11.25.0. Desde la raíz del repositorio:

```sh
pnpm install --frozen-lockfile
pnpm exec firebase login
pnpm exec firebase use --add
```

Elegí el proyecto deseado y asignale el alias `default` para reemplazar la selección
actual. El `projectId` del archivo `.env.local` debe
coincidir con el proyecto elegido en la CLI.

## Desarrollo y publicación

Para probarla con datos de ejemplo, sin tocar el proyecto real: `node scripts/demo/start.mjs`.
Está explicado en [docs/probar-local.md](docs/probar-local.md).

```sh
pnpm dev
pnpm build
pnpm deploy
```

El comando de publicación despliega reglas, índices y Hosting; su hook compila
el frontend automáticamente. También se puede indicar el proyecto explícitamente:

```sh
pnpm exec firebase deploy --project TU_PROJECT_ID --only "firestore,hosting"
```

Ese comando sube todo a la vez y no garantiza que las reglas nuevas ya se apliquen
cuando se abre la aplicación nueva. Si una versión escribe campos que las reglas
anteriores rechazan, hay que publicar en dos pasos, como se explica en
[Publicar los cuatro idiomas](#publicar-los-cuatro-idiomas).

Esperá a que los índices terminen de crearse antes de probar las consultas. El
directorio publicado es `frontend/build`; las rutas de campañas y `/join/CODIGO`
usan el fallback estático de Hosting. Toda la aplicación se publica como archivos
estáticos; los permisos y la validación de datos se despliegan como reglas de Firestore.
El proyecto Android de Capacitor usa el frontend empaquetado en `frontend/build`,
con la misma configuración de Firebase que la versión web.

### Publicar los cuatro idiomas

La bitácora guarda dos campos nuevos, `kind` y `paramsJson`, que las reglas publicadas
antes no aceptan. La primera vez, **las reglas van antes que la aplicación**:

1. Publicá solo las reglas. La versión anterior de la aplicación sigue andando con ellas:

   ```sh
   pnpm exec firebase deploy --project TU_PROJECT_ID --only firestore:rules
   ```

2. Esperá 10 minutos. Un cambio de reglas puede tardar eso en llegar a las pestañas abiertas.
3. Publicá la aplicación. Los índices no cambiaron:

   ```sh
   pnpm exec firebase deploy --project TU_PROJECT_ID --only hosting
   ```

4. Si repartís la versión de Android, generala y entregala recién ahora.

No uses `pnpm deploy` para esta publicación. Si la aplicación sale antes que las reglas, todo
lo que escribe en la bitácora falla con un error de permisos: daño, descansos, hechizos,
tiradas compartidas y el comienzo de un combate. No queda nada guardado a medias, y se arregla
publicando las reglas. Si hay que volver atrás, volvé la aplicación y dejá las reglas nuevas:
sirven para las dos versiones.

### Publicar el calendario

El calendario usa tres colecciones nuevas, y las reglas publicadas antes no las conocen. También acá **las reglas van
antes que la aplicación**, con los mismos pasos de arriba. No cambian ninguna regla que ya existía: las pestañas que
quedaron abiertas con la versión anterior siguen andando. No hay índices nuevos. Si la aplicación sale antes, Inicio se ve
sin la línea de la fecha y Calendario avisa que falta permiso; el resto funciona.

### Publicar los mapas

Los mapas y el combate sobre ellos usan ocho colecciones nuevas (`map_tables`, `maps`, `map_images`, `map_secrets`,
`map_tokens`, `map_explored`, `map_areas` y `combat_actions`). Las reglas solo se agregan y van **antes que la aplicación**, junto con
`firestore.indexes.json`, que excluye de los índices los campos pesados: paredes, imagen y explorado. La versión ya
publicada sigue andando con las reglas nuevas. Si la aplicación sale antes, la Mesa avisa que falta permiso para los
mapas y no se puede ocultar ni mostrar a un combatiente; el resto del combate sin mapa funciona.

Combate pasó a llamarse Mesa. Los enlaces a `/combat` llevan solos a `/mesa`, y los encuentros en curso siguen donde
estaban. Conviene pedir a la mesa que recargue la página.

### Pruebas en GitHub

`.github/workflows/pruebas.yml` corre con cada cambio que se sube: revisa los tipos y
el catálogo, compila, y ejecuta las pruebas de reglas de juego y permisos contra el
emulador. No usa claves ni toca el proyecto real, y no publica nada.

## Idiomas

La interfaz abre en inglés y se puede cambiar a español, portugués de Brasil o chino
simplificado. Cómo se agregan textos está en [docs/idiomas.md](docs/idiomas.md), y lo que falta,
repartido en lotes, en
[docs/idiomas-pendientes.md](docs/idiomas-pendientes.md).

## Reglas base 2024

La ficha conserva competencia y pericia (★) en habilidades; las salvaciones tienen
competencia, sin pericia. Los cálculos incluyen iniciativa desde Destreza,
Percepción pasiva, media competencia del bardo en habilidades no entrenadas y
penalizaciones de agotamiento.

Los controles de vida gestionan daño por tipo, resistencias, vulnerabilidades,
inmunidades, HP temporales, muerte por daño masivo, estabilidad y salvaciones de
muerte (1 y 20 naturales). También permiten registrar inspiración heroica,
agotamiento y concentración con salvación pendiente al recibir daño.

Un monstruo muere al llegar a 0 de vida y deja de tener turnos; el DM puede dejarlo
inconsciente o devolverle vida desde Vida y estados. Los personajes a 0 siguen en
el orden de iniciativa para tirar sus salvaciones. Las criaturas del catálogo
entran al combate con sus resistencias, vulnerabilidades e inmunidades, que se
aplican cuando el daño lleva tipo, y con el bono de iniciativa de su ficha 2024.
Las criaturas iguales que se agregan juntas tiran una sola iniciativa.
`rules/monsters.ts` guarda los bonos del SRD 5.2 que no coinciden con la Destreza.

En combate, las condiciones admiten hasta diez efectos con origen y duración,
medida en turnos propios al inicio o final. Los cambios se sincronizan con el
personaje. Los encuentros finalizados conservan su registro y no pueden modificar
la ficha actual; recrear un personaje tampoco lo enlaza a combatientes anteriores.

Fuera del combate, los descansos cortos gastan dados de golpe y los largos
recuperan vida y dados, eliminan HP temporales y reducen un nivel de agotamiento.
Ambos requieren al menos 1 HP al iniciarse. El DM confirma el tiempo transcurrido,
las interrupciones y los requisitos narrativos; un descanso no mueve la fecha del
calendario. Con dos o más clases, los dados de golpe se juntan por tamaño y se elige
cuántos gastar de cada uno.
Un descanso no elimina condiciones indefinidas.

Las fichas anteriores se leen con valores iniciales y se actualizan al guardarlas,
sin borrar datos. Las habilidades se almacenan como rangos validados y los efectos
con un formato compacto para respetar los límites de evaluación de Firestore.

Referencia: [glosario oficial de reglas 2024](https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary/).

## Catálogo propio de monstruos y objetos

El catálogo base se distribuye en `frontend/static/catalog/`, mediante Firebase
Hosting. Las búsquedas descargan solo un índice y cada ficha carga un bloque de
hasta 50 registros; el cliente conserva una caché acotada de bloques. Los datos no
se consultan en Open5e durante el uso de la aplicación y no consumen lecturas de
Firestore. Los inventarios, personajes, encuentros y sus personalizaciones siguen
guardándose en Firestore.

La importación usa Open5e V2 y conserva equivalencias de V1 para las referencias
ya guardadas. Las variantes de distintas publicaciones o ediciones conservan IDs
separados y muestran su fuente. Los índices priorizan coincidencias exactas y,
entre resultados equivalentes, contenido de 2024. Los datos no se
convierten automáticamente de una edición a otra. No se descargan ilustraciones.

Las fichas originales quedan solo en inglés. Las traducciones van aparte, en `catalog/i18n`:
se descargan solo las del idioma elegido y lo que falta se ve en inglés. Salen de
`scripts/catalog/i18n/memory`; al sumar textos, corré `pnpm catalog:translate`. El diseño
está en [docs/i18n/catalogo.md](docs/i18n/catalogo.md). El uso, el coste y la forma de cada acción van en
`usage_limits`, `legendary_action_cost` y `limited_to_form`; la interfaz arma la frase
con `actionText`. `catalog:check` rechaza frases en español y restos de 5etools.

```sh
pnpm catalog:import   # Generar desde las descargas en caché, si existen
pnpm catalog:refresh  # Actualizar desde la API pública
pnpm catalog:translate # Rehacer solo las traducciones publicadas
pnpm catalog:check    # Validar archivos, hashes, fuentes, referencias y traducciones
pnpm build
```

Las descargas originales y el informe quedan en `.tools/catalog-raw/` (ignorado
por Git). Los archivos publicados y sus textos de licencia sí pertenecen al
proyecto. La importación verifica la paginación completa, usa dos descargas
concurrentes como máximo, conserva copyright y atribuciones y reporta fuentes no
reconocidas en vez de incluirlas silenciosamente.

Cada importación genera una carpeta identificada por su contenido; el manifiesto
se escribe al final. Los bloques se cachean como inmutables y el manifiesto se
revalida. Se conserva solo la versión actual: con el manifiesto nuevo ya escrito, la
importación borra las carpetas de las versiones anteriores. A cambio, si una pestaña
quedó abierta durante una actualización, puede que no encuentre alguna ficha y haya
que recargarla. No se deben editar los JSON generados directamente: hay que
regenerarlos para actualizar sus hashes. El build comprueba la integridad antes de
producir una versión publicable.

La ruta pública `/sources` contiene las fuentes, ediciones, atribuciones y textos
de licencia, junto con un archivo `NOTICE.txt` descargable. La aplicación no
reclama propiedad sobre el contenido de sus autores ni aplica su licencia de
código al catálogo. Referencias: [API de Open5e](https://open5e.com/api-docs/),
[datos originales](https://github.com/open5e/open5e-api),
[licencia del repositorio](https://github.com/open5e/open5e-api/blob/staging/LICENSE.md).

## Creador y ficha ampliada

El creador tiene seis pasos: origen, características, combate, competencias,
rasgos y hechizos. El catálogo local incluye especies y subespecies, clases y
subclases, trasfondos, dotes y hechizos, filtrados por edición. Solo incluye el
contenido abierto publicado por Open5e; no replica manuales comerciales completos.
Las variantes incluidas como texto dentro de una especie se registran en Linaje.

Elegir una clase aplica su nombre, dado de golpe, competencias de salvación y
característica de lanzamiento conocida. Las habilidades de clase se eligen a
partir de su texto; el trasfondo puede añadir competencias fijas. Las referencias
muestran los rasgos y la tabla del nivel actual. Se pueden agregar dotes y rasgos
personalizados, entrenamiento, idiomas y notas de elecciones. Cambiar una clase
no elimina habilidades ya elegidas: deben revisarse en el paso Competencias.

Las características aceptan matriz estándar, compra por puntos o entrada manual;
el asistente separa base y aumentos y verifica los aumentos del trasfondo 2024.
El cálculo opcional de vida usa el dado máximo al primer nivel y el promedio
posterior, con mínimo 1 por nivel. Los bonos de rasgos se ingresan explícitamente.
No es un motor que resuelva automáticamente todas las interacciones de rasgos,
requisitos de dotes o equipo inicial.

### Multiclase y subida de nivel

Sumar otra clase agrega una fila con su nivel y su subclase; la primera es la del
nivel 1. El nivel total define el bono de competencia, y el nivel en cada clase, sus
rasgos, sus usos y su subclase. La app suma los niveles de lanzador para los espacios
(en 2024, la mitad de paladín, explorador y artificiero se redondea hacia arriba),
deja aparte la magia de pacto y muestra CD, ataque y lista de hechizos por clase.
Los requisitos de 13 en la característica principal se avisan, pero no bloquean.

Al editar el nivel, el formulario muestra qué cambia: rasgos, vida, espacios y usos.
La vida suma el promedio del dado sobre la que ya tenía la ficha, así no se pierden
los dados tirados ni los ajustes a mano. Los contadores que siguen a la regla cambian
su máximo al guardar; los que la persona modificó o quitó quedan como estaban.

Las sugerencias incluyen los usos propios de las subclases de 2024 y de 2014, también
las de los otros libros oficiales, como el samurái (`rules/classResources.ts`). Salen
de dos wikis de aficionados, dnd2024.wikidot.com y dnd5e.wikidot.com, no de los
manuales: si algo no coincide con tu libro, vale el libro y el contador se edita.

### Armadura puesta

En el inventario se marca qué armadura y qué escudo lleva puestos el personaje, uno de
cada uno. La app calcula la CA con la Destreza, los bonos mágicos, la defensa sin
armadura de la clase y un campo para otros bonos. La CA de la ficha acompaña si venía
siguiendo esa cuenta; una escrita a mano se respeta y se ofrece usar la calculada. En
combate la CA la cambia el DM.

### Sintonización

Cada objeto que la pide se sintoniza o se suelta desde el inventario. El límite es 3;
el artificiero llega a 4, 5 y 6 en los niveles 10, 14 y 18 de su clase, y el ladrón de
2024 a 4 en el nivel 13 de pícaro. No se suman entre sí: vale el mayor. La mesa puede
ajustarlo. Sin lugar, la app pregunta cuál soltar, y nunca suelta nada sola.

El libro permite buscar por clase y nivel, consultar componentes, ritual,
concentración, duración, alcance y escalado; guarda hechizos, trucos y preparados
junto con hechizos personalizados. CD y ataque mágico se calculan a partir de
la característica elegida. Los espacios máximos pueden cargarse desde la tabla
de clase; pacto usa campos separados. **Lanzar** gasta el espacio elegido, propone el
contador si la ficha todavía no lo lleva y avisa si ya se está concentrando en otro.
También permite lanzarlo sin gastar, por un rasgo o un objeto.
Las elecciones que conceden magia adicional deben registrarse explícitamente.

En Personajes, quien lanza conjuros o ya tiene alguno cargado ve la pestaña **Conjuros**
junto a Ficha e Inventario: CD, ataque mágico, espacios y conjuros por nivel, con su
detalle y el botón para lanzarlos. Si todavía no hay ninguno, un botón abre el editor
directo en ese paso.

La ficha ampliada se guarda como texto JSON acotado en `characters.buildJson`.
No contiene permisos ni sustituye los campos de combate validados. Se normaliza
al leer y antes de escribir, admite documentos anteriores y limita listas y
textos personalizados. Los textos se presentan escapados, sin ejecutar HTML.
Los límites de tamaño y el acceso siguen protegidos por las reglas de Firestore.

## Referencias mecánicas adicionales y control de calidad

El catálogo incorpora referencias mecánicas de la publicación pública de 5etools
`v2.39.0`, fijada al commit `8790755429c346d20020eed7826d312d484c393f`.
`reference.mjs` conserva solo nombres, identificadores, competencias estructuradas,
valores numéricos, tablas por nivel y relaciones entre clases y hechizos. Descarta
los textos de rasgos, efectos, capítulos e ilustraciones. Su caché es un archivo
de hechos normalizados, no una copia íntegra de los libros. Estas fichas indican
«Datos mecánicos» o «Referencia», enlazan la publicación y no se etiquetan como
CC/OGL. Los textos abiertos y sus licencias siguen procediendo de Open5e.

Las fuentes distinguen Oficial, Pruebas, Terceros y Homebrew. La búsqueda del
creador usa Oficial por defecto; cambiar el filtro conserva las selecciones de
la ficha. Las publicaciones sin clasificación conocida se apartan. Las ediciones
2014 y 2024, y las relaciones padre de subclases, conservan IDs independientes.
Las entradas entre ediciones no se convierten automáticamente. Sidekicks sin
dado de golpe fijo se excluyen del selector de clases de jugador.

Artificer de Tasha's (2014) y Artificer de Eberron: Forge of the Artificer
(reglas 2024, publicado en 2025) son opciones distintas. «Artificiero» funciona
como alias de búsqueda. Dados, salvaciones, competencias y espacios se conservan;
las descripciones editoriales se consultan mediante las referencias enlazadas.

La importación compara dados, columnas de progresión y niveles de hechizos con
las referencias y se detiene ante discrepancias. No verifica todas las reglas
ni interacciones. `corrections.mjs` documenta la corrección de cinco tablas de
2014 donde Open5e duplicaba el nivel 4 y omitía el nivel 3 para espacios de nivel
2. También se eliminan filas completamente idénticas. Una corrección rechaza
cambios inesperados de la entrada para no esconder errores nuevos. También corrige
salvaciones, niveles y nombres de rasgos de clase que Open5e publica distinto del SRD.
Para 2024, `tests/support/classReference2024.ts` tiene las tablas de las 13 clases
cargadas a mano, y los tests comparan con ellas el catálogo y la ficha en los 20 niveles.

El manifiesto y `/sources` muestran los controles y correcciones. Los informes
locales están en `.tools/catalog-raw/reference-report.json` e `import-report.json`.
`catalog:refresh` actualiza Open5e y vuelve a extraer los hechos de la revisión
fijada; actualizar 5etools exige cambiar el commit y volver a validar.

## Ejecución de pruebas

La revisión de duplicados del catálogo se puede repetir con `pnpm catalog:audit`.
Genera `.tools/catalog-duplicates.md` y `.tools/catalog-duplicates.json` sin
modificar registros. Comprueba IDs y nombres dentro de una publicación y compara
contenido completo entre fuentes de la misma edición. Los nombres compartidos
entre publicaciones, ediciones o sistemas se señalan como candidatos de revisión,
sin asumir equivalencia ni eliminar sus referencias o licencias. Esta comparación
no certifica equivalencia semántica entre textos diferentes.

`pnpm catalog:audit-items` compara los endpoints actuales de objetos V2 y V1 de
Open5e con los identificadores, equivalencias y campos normalizados del catálogo
local. Genera `.tools/item-coverage/report.md` y `report.json` sin alterar el
catálogo ni Firestore. Distingue cobertura de registros de funciones del inventario.

Instalá Java 21 o superior para el emulador de Firestore y ejecutá:

```sh
pnpm test:rules
```

Las pruebas usan proyectos de demostración (`demo-dnd-…`) y el emulador local en el puerto
8085. Cubren la API cliente real y las reglas: permisos, campañas ajenas, datos
privados, invitaciones, carreras por el último uso de un código, límites de
campañas, eliminación, inventario y combate. No usan un proyecto real ni claves.
El SDK de Authentication se sustituye únicamente en las pruebas para representar
identidades con tokens verificados o no verificados.

## Permisos y comportamiento

### Juego en mesa

La sección Mesa sirve para el rol y para el combate, con mapa o sin mapa. El encuentro tiene iniciativa,
participantes y controles del DM. Con un mapa, los turnos van al costado (en el celular, en otra pestaña) y se ataca
tocando las fichas: el DM confirma cada daño antes de que se aplique. El detalle está en [docs/mesa.md](docs/mesa.md). Cada card del DM tiene un botón visible
**Ver ficha**; para los jugadores, ese acceso aparece en su propio personaje.
La ficha rápida deja siempre a la vista vida, CA, estados, salvaciones pendientes y las
**acciones rápidas**; ataques, conjuros, tiradas y recursos están en pestañas. Los rasgos,
la edición y el inventario se consultan en **Personajes**.
El botón **Ver mi ficha** también está disponible sin un encuentro activo.

Las acciones rápidas son hasta 12 ataques, conjuros y recursos que el jugador elige y
ordena con **Personalizar**. Sin elegir nada, aparecen sus armas y trucos. Lanzar un
conjuro de nivel siempre pide confirmar antes de gastar el espacio, y un recurso gastado
de más se devuelve ahí mismo. El ataque y el daño de un truco solo se ofrecen cuando el
catálogo los describe sin ambigüedad; si no, se abre su texto. La selección se guarda en
`buildJson`, con el resto de la ficha.

Las fichas de Personajes mantienen altura máxima, desplazamiento interno y
secciones desplegables. Las plantillas y la bitácora se mantienen plegadas en
la Mesa; ya no hay una pestaña En mesa independiente.

Los contadores se configuran desde Ver ficha o el desplegable Recursos de Personajes,
con máximo y recuperación manual, corta
o larga. Sus cambios se guardan en `character_resources`, separados de la ficha;
los descansos recuperan salud y recursos juntos. Las sugerencias salen de las clases
y su nivel, con su recuperación, y se pueden agregar todas juntas. Su nombre sale en el
idioma de quien mira; uno escrito a mano queda como está. La revisión del creador señala elecciones pendientes
y permite confirmar las elecciones manuales al subir de nivel.

La ficha arma los ataques con las armas del inventario y el golpe sin armas: característica,
competencia, bono mágico, dado a dos manos y alcance. Se tira el ataque y el daño, con
lo que se quiera sumar en ese golpe, y el crítico duplica los dados.

Un jugador con su personaje a 0 de vida ve sus éxitos y fallos y tira la salvación de
muerte en su turno; también resuelve sus salvaciones de concentración. En los dos
casos puede tirar en la app o cargar lo que sacó con sus dados. El resto de la vida y
los estados durante el combate los maneja el DM.

El DM puede añadir hasta 20 criaturas juntas, tirar su iniciativa, ocultarlas y
guardar notas privadas. La vida y la CA de las criaturas entran reservadas: los
jugadores ven solo si está ilesa, herida, malherida (la mitad o menos) o caída. El DM
puede mostrar los números de cualquiera. Puede guardar las criaturas de un
encuentro como plantilla e iniciar otro con vida completa. Las plantillas son
privadas del DM y no incluyen personajes de jugadores.

El DM también arma criaturas propias, desde cero o a partir de una del catálogo, con sus
ataques, salvaciones y defensas. Son suyas y no de una campaña: las usa en todas las que
dirige y salen primeras al agregar. Los textos se pueden escribir en castellano: la app
entiende «+5 para impactar» y «resistencia al fuego» para tirar y para aplicar el daño.

Quien se transforma en una bestia, por Forma salvaje o por un conjuro como Polymorph, la
elige del catálogo y la ficha pasa a usar sus números: CA, velocidad, características,
salvaciones, habilidades y ataques. La ficha propia no se modifica y vuelve con un botón.
Con las reglas de 2024 el druida conserva su vida y gana vida temporal; con las de 2014, y
con Polymorph, la vida temporal es la de la bestia y al terminarse la app avisa que vuelve
a su forma. Los límites por nivel se avisan y no se imponen.

Una criatura puede entrar como invocación de un personaje: actúa justo después de él, se
mueve con él si le cambia la iniciativa, y quien la trajo abre su ficha y tira sus ataques.
La vida la lleva el DM. No cuenta para la dificultad ni entra en las plantillas.

El DM le puede pedir una tirada al grupo: una salvación o una prueba. A cada jugador le
aparece el botón, con su bono ya sumado, y contesta una sola vez. La dificultad la ve
solo el DM, salvo que la muestre. Con los resultados se reparte el daño: entero, la mitad
o nada. Al empezar un combate se pide igual la iniciativa, y cada uno entra al orden al
tirar.

El DM también puede:

- ver a todo el grupo en una sola tabla: vida, CA, pasivas, salvaciones, CD de los
  conjuros y una habilidad a elección;
- aplicar daño o curación a varios a la vez, entero o la mitad para quien superó la
  salvación; las resistencias de cada uno se tienen en cuenta;
- deshacer los últimos diez pasos: vida, condiciones, CA, reacciones, turnos, iniciativa,
  y también sumar o sacar participantes. Quien vuelve lo hace con todo lo que tenía. Si
  alguien cambió después lo mismo, la app no lo pisa y lo avisa;
- cambiar la CA de una criatura, marcar su reacción y sus acciones legendarias, que
  vuelven solas cuando le toca el turno;
- ver la dificultad del encuentro según el nivel del grupo, con el presupuesto de
  experiencia de 2024. Las criaturas sin desafío cargado se avisan y no se cuentan.

El fondo del grupo guarda el oro y los objetos compartidos. Lo maneja toda la mesa y cada
movimiento queda en la bitácora; las monedas se pueden repartir en partes iguales. Un
jugador también le puede pasar objetos o monedas a otro sin ver qué lleva.

Al entregar un objeto, el DM puede marcarlo sin identificar: el jugador ve el nombre y
la descripción que el DM elija. Lo que es de verdad queda en `item_secrets`, que solo
lee el DM, hasta que lo identifica. Una nota también puede ir a un solo jugador, que ve
un aviso en Notas hasta que la abre.

El nombre de un encuentro lo ve solo el DM, salvo que elija mostrarlo al crearlo; el
de una plantilla nunca se muestra. Mientras le toca a una criatura oculta, los
jugadores siguen viendo el turno anterior.

Cada persona elige quién ve sus tiradas: toda la mesa, solo el DM o nadie más. Las del
DM empiezan reservadas y las de una criatura oculta nunca se comparten.

Dentro de una campaña, la biblioteca muestra a los jugadores solo las bestias, que
necesitan para formas salvajes, familiares y monturas. El DM puede abrirles el resto
desde la misma biblioteca, en Monstruos. Es una reserva de la interfaz: el catálogo
es público y no se puede impedir que alguien lo consulte por afuera.

`combatants` contiene los detalles privados del DM; `combat_public` contiene
exclusivamente lo que ven los jugadores. `encounter_turns` guarda el nombre real del
encuentro y el turno con las criaturas ocultas; `encounters` lleva solo la versión
pública. `character_public` es el resumen de cada personaje que ven sus compañeros y
se escribe junto con la ficha; las fichas anteriores lo publican al abrir Personajes.
La página del DM actualiza automáticamente
los encuentros anteriores al abrirlos por primera vez. `encounters.characterIds`
permite comprobar si un personaje participa sin leer los detalles privados. Al
desplegar esta versión deben publicarse reglas, índices y Hosting juntos; las
pestañas antiguas deben recargarse. Para el cambio de la bitácora, el orden está en
[Publicar los cuatro idiomas](#publicar-los-cuatro-idiomas).

La bitácora registra nuevas operaciones de combate, vida, descansos y recursos;
los eventos privados solo los lee el DM. Cada entrada guarda el tipo de suceso y sus
datos, y la frase se arma en el idioma de quien la lee; las anteriores a ese cambio
quedan en español. La interfaz consulta las últimas 100
entradas al abrirla, pero no hay borrado automático de entradas históricas. La
biblioteca permite filtrar por libro, edición y tipo, consultar sin cerrar el
creador y guardar hasta 200 favoritos y 12 búsquedas recientes por usuario en
`catalog_preferences`.

Los índices estáticos incluyen propiedades, manos, daño, magia, sintonización,
categoría de armadura, sigilo y datos de lanzamiento. La biblioteca combina estos
subfiltros con clase, nivel y escuela de hechizos antes de limitar a 60 resultados,
sin descargar los textos completos para filtrar. Las búsquedas recientes conservan
también los subfiltros; el importador los regenera desde datos estructurados.

- Los miembros ven campaña, miembros y la versión pública del combate de su propia
  campaña. De los demás personajes ven un resumen: nombre, clase, nivel, vida, CA y
  condiciones. Solo el dueño del personaje y el DM pueden leer su ficha completa y leer
  o modificar su inventario y monedas.
- Las notas personales solo las ve su autor. Las que el DM manda a un jugador las ven
  ellos dos. Las compartidas son visibles para los
  miembros y solo el DM puede crearlas o compartirlas. Se pueden guardar textos vacíos.
- Solo el DM administra encuentros y combatientes, con dos excepciones. El dueño de un
  personaje puede guardar su propia salvación de muerte o de concentración, y las reglas
  comprueban que el cambio corresponda a una sola tirada. También puede transformarse o
  volver, que cambia solo su CA y su vida temporal, y tiene que quedar
  igual en su ficha. El origen de una condición queda solo en el combatiente, que lee el DM. Los cambios de HP, condiciones,
  HP temporales y salvaciones se guardan junto con el personaje en una transacción.
- Hay hasta tres campañas activas por DM, mediante slots cuya asignación verifican
  las reglas. Un usuario puede participar como jugador en otras campañas.
- Cada usuario tiene un personaje por campaña; su ID determinista evita duplicados.
- Las invitaciones por correo aparecen dentro de la app cuando la persona inicia
  sesión con ese email de Google. **No se envía email** ni se busca en un directorio
  público de usuarios. La persona no necesita haberse registrado antes.
- Los códigos son aleatorios de 192 bits, se consultan por ID y no se pueden listar
  fuera del DM. Aceptarlos crea una membresía determinista y consume un uso en una
  transacción; las reglas comprueban también vencimiento, límite y operación conjunta.
- Expulsar a un jugador revoca el acceso, pero conserva sus personajes y notas. Un
  código aún válido puede permitirle volver: desactivá los links si no querés permitirlo.
- Eliminar una campaña hace una **eliminación lógica irreversible desde la app**:
  revoca acceso a su contenido y libera el slot. La campaña deja de mostrarse; los
  documentos permanecen almacenados y cuentan para la cuota. Para una purga física,
  usá la consola con una cuenta administradora y eliminá los documentos asociados de
  `event_members`, `characters`, `character_public`, `encounter_turns`, `inventory_items`, `item_secrets`, `currencies`, `encounters`,
  `combatants`, `combat_public`, `character_resources`, `campaign_activity`,
  `encounter_templates`, `combat_actions`, `roll_requests`, `roll_secrets`, `roll_answers`, `notes`,
  `campaign_calendars`, `calendar_events`, `calendar_secrets`,
  `invitations` e `invitation_links`, y finalmente el documento de `events`. No hay un proceso automático de limpieza ni copias automáticas.
- Las criaturas propias están en `dm_creatures`, por DM y no por campaña: purgar una
  campaña no las toca. Las lee solo su autor, salvo las que usó como invocación de un
  jugador (`shared`), que se pueden abrir conociendo su dirección pero no listar.
- El fondo del grupo vive en `inventory_items` y `currencies` con `party_<id de la campaña>` como dueño.
- El límite de 500 objetos es una ayuda de la interfaz, no una cuota de seguridad
  garantizada por las reglas. Las reglas sí validan cantidades, monedas, HP, roles
  e identidades. Spark no aporta un rate limiter personalizado ni cron jobs.

### Calendario del mundo

Cada campaña puede llevar la fecha del mundo del juego. Lo crea y lo maneja el DM; los jugadores miran la fecha, la
estación, el clima y los eventos visibles. Empieza con un calendario genérico de doce meses de 30 días, dos festivales y
semana de siete, con nombres inventados para esta app: no copia el de ningún mundo publicado. Mientras no se les cambie el
nombre, meses, festivales, días y estaciones se leen en el idioma de cada persona.

- El DM avanza un día, una semana (la de ese calendario) o los días que quiera, retrocede o elige una fecha. No hay fechas
  antes del año 1 ni años bisiestos.
- Un festival es un tramo de uno o más días que va entre dos meses, al principio o al final del año, y no pertenece a
  ninguno. Se agrega, ordena y borra en el editor. Por defecto no cuenta para la semana: el día siguiente la retoma donde
  había quedado; se puede elegir que sí cuente. En la vista del mes es una franja arriba o abajo de la grilla. Si queda
  entre dos estaciones, sigue en la que venía. «Avanzar una semana» llega al mismo día de la semana que viene, aunque haya un
  festival en el medio.
- El clima de cada fecha se sortea según el clima típico de su estación. Se puede sortear otro, elegirlo o escribirlo. Al
  volver a una fecha sale otra vez el sorteado, no el que se eligió a mano.
- Con un clima extremo (calor, frío, lluvia o nevada intensa, viento fuerte, tormenta o ventisca) el DM ve un resumen de la
  regla del SRD 5.2.1 para decidir si la usa. No se aplica nada solo, y los jugadores no lo ven. El SRD 5.1 no trae esas
  reglas, y la pantalla lo aclara; ninguno tiene una para la tormenta ni la ventisca, así que se muestran las de lo que
  traen. La nieve, la lluvia, la helada, el viento y el calor comunes no muestran nada. De dónde sale cada regla está en
  `WEATHER_RULES`, en `lib/rules/calendar.ts`.
- Un evento puede durar varios días y repetirse todos los años. Nace secreto. Al llegar su fecha, también si se avanzaron
  muchos días de golpe, el DM ve un aviso que queda hasta que lo marca como visto. Los jugadores no reciben avisos.
- Al sacar un mes o un festival, sus eventos pasan a lo que tenía al lado. Al acortarlo, los que quedan afuera se ven en el
  último día y vuelven a su lugar si se alarga.

Son tres documentos por campaña, con su mismo id: `campaign_calendars` (meses, festivales, estaciones, fecha y clima),
`calendar_events` (los eventos visibles) y `calendar_secrets` (los secretos y los avisos pendientes, que solo lee el
DM). No hay un documento por día ni por evento, así que el costo no crece con el calendario. Contando las lecturas que
hacen las reglas:

| Uso | Lecturas | Escrituras |
| --- | --- | --- |
| Abrir Inicio (lo que suma el calendario) | 2 | 0 |
| Abrir Calendario, un jugador | 6 | 0 |
| Abrir Calendario, el DM | 8 | 0 |
| Cambiar la fecha | 7 | 1, o 2 si llegó un evento |
| Crear el calendario | 3 | 1 |
| Crear, cambiar o borrar un evento | 5 | 1, o 2 si pasa de secreto a visible |
| Cambiar el clima o cerrar los avisos | 1 | 1 |
| Editar los meses, los festivales o las estaciones | 3, o 7 si se sacó un mes o un festival | 1 a 3 |

A eso se suma una lectura por cada pestaña que tenga abierto el documento que cambió. Son estimaciones: la consola muestra
el consumo real.

### Mapas

La Mesa admite hasta 20 mapas por campaña, con su imagen, grilla, fichas, paredes, puertas, luces y lo
que ya vio cada jugador. El DM elige cuál se ve; los jugadores mueven su ficha y ven lo nuevo al soltarla. Todos pueden
medir distancias, probar un movimiento sin hacerlo y ubicar áreas.

Lo oculto, las notas, los mapas sin mostrar y las puertas secretas cerradas no llegan a los dispositivos de los jugadores. El resto
del mapa sí llega al navegador de los jugadores, aunque la pantalla lo muestre a oscuras. Cómo se guarda, cuánto
consume y qué límites tiene: [docs/mesa.md](docs/mesa.md).

### Copias de seguridad

**Descargar una copia** baja un archivo con la campaña entera, desde sus opciones, o con
un personaje, desde las suyas. **Cargar una copia** muestra qué trae antes de tocar nada.

- La copia de la campaña la hace el DM: personajes con inventario, monedas y contadores,
  el fondo del grupo, el calendario con sus eventos secretos, los mapas, las criaturas propias, plantillas y las
  notas que él puede leer. Las notas personales de los jugadores no van.
- Cargar un personaje reemplaza el que haya; quien lo juega tiene que estar en la campaña
  y el personaje, fuera de combate. El fondo del grupo y el calendario también se reemplazan.
  Criaturas, plantillas, notas y mapas se suman sin repetir los iguales; los mapas vuelven sin mostrar.
- La copia de un solo personaje no dice qué son los objetos sin identificar.
- El archivo se revisa entero antes de guardar: uno cortado o ajeno se rechaza.
- No incluye combates, bitácora ni invitaciones.

## Cuotas gratuitas

Spark tiene límites de almacenamiento, lecturas, escrituras y transferencia; no
equivale a capacidad ilimitada. Los listeners en tiempo real y las lecturas hechas
por reglas consumen cuota. La lista de invitaciones usa un listener en lugar de
consultar cada 30 segundos. Revisá el consumo en la consola, en especial si dejás
varias pestañas abiertas o mantenés muchas campañas eliminadas.

Referencias: [planes](https://firebase.google.com/pricing),
[cuotas de Firestore](https://firebase.google.com/docs/firestore/quotas),
[transacciones y getAfter](https://firebase.google.com/docs/firestore/manage-data/transactions),
[reglas de seguridad](https://firebase.google.com/docs/firestore/security/rules-conditions).
