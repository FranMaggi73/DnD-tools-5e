import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/mesa';

export default {
  title: 'Mesa',
  link: 'Mapa',
  opening: 'Abriendo el mapa…',
  loadFailed: 'No se pudo cargar el mapa.',
  saveFailed: 'El cambio no se guardó.',
  offline: 'Estás sin conexión. Esto es lo último que llegó.',
  offlinePending: 'Estás sin conexión. Tus cambios se guardan al volver: no cierres esta página.',
  noMaps: 'Todavía no hay mapas',
  noMapsHint: 'Subí una imagen y mové a los personajes sobre ella. Los jugadores no ven nada hasta que se lo muestres.',
  nothingShown: 'No hay un mapa sobre la mesa',
  nothingShownHint: 'Cuando el DM muestre uno, aparece acá solo.',
  untitled: 'Mapa sin nombre',
  tooMany: (count) => `Cada campaña puede tener ${formatNumber(count)} mapas. Borrá uno para sumar otro.`,
  mapLabel: 'Mapa. Con una ficha elegida, las flechas la mueven; sin ficha, o con Mayúscula, mueven el mapa. Más y menos acercan y alejan. Cero muestra todo.',
  feet: (feet) => `${formatNumber(feet)} pies`,
  undo: 'Deshacer',
  color: 'Color',
  pictureLoading: 'Cargando la imagen…',
  zoom: { own: 'Ir a mi ficha', in: 'Acercar', out: 'Alejar', all: 'Ver todo' },
  tools: {
    label: 'Herramientas del mapa',
    select: 'Mover', selectHelp: 'Arrastrá una ficha para moverla. Arrastrá el fondo para mover el mapa.', selectHelpPlayer: 'Arrastrá tu ficha para moverla. Arrastrá el fondo para mover el mapa.',
    ruler: 'Medir', rulerHelp: 'Arrastrá para medir en pies.',
    selectHelpLights: 'Arrastrá una ficha o una luz. Tocá una puerta para abrirla o cerrarla. Arrastrá el fondo para mover el mapa.',
    selectHelpSight: 'Arrastrá tu ficha: al soltarla ves lo que hay ahí. Arrastrá el fondo para mover el mapa.',
    wall: 'Pared', wallHelp: 'Arrastrá para dibujarla. Las puntas se pegan a otras paredes y a la grilla.',
    door: 'Puerta', doorHelp: 'Arrastrá para dibujarla, también encima de una pared. Después se abre tocándola con Mover.',
    secret: 'Puerta secreta', secretHelp: 'Mientras está cerrada, a los jugadores les llega una pared común. Al abrirla, la ven.',
    light: 'Luz', lightHelp: 'Tocá donde va. Después podés cambiar cuánto alumbra.',
    erase: 'Borrar', eraseHelp: 'Tocá una pared, una puerta o una luz para borrarla.'
  },
  maps: {
    title: 'Mapas', count: (count, most) => `${formatNumber(count)} de ${formatNumber(most)}`,
    add: 'Subir un mapa', name: 'Nombre del mapa', rename: 'Renombrar', up: 'Subir en la lista', down: 'Bajar en la lista', delete: 'Borrar el mapa', deleteTitle: 'Borrar el mapa',
    confirmDelete: (name) => `«${name}» se borra con su imagen, sus fichas y lo que exploró cada jugador. No se puede deshacer.`,
    optionsOf: (name) => `Opciones de ${name}`,
    show: 'Mostrar a los jugadores', hide: 'Dejar de mostrar', shown: 'Lo ven los jugadores', notShown: 'Solo lo ves vos',
    preparing: 'Preparando la imagen…', saving: 'Guardando…', deleting: 'Borrando…',
    imageHint: 'La imagen se achica en este dispositivo antes de guardarla. Cuando mostrás un mapa, los jugadores también ven su nombre.',
    problems: {
      format: 'Este navegador no puede leer esa imagen. Probá con un JPG, un PNG o un WebP.',
      small: 'Esa imagen es muy chica para un mapa.',
      large: 'Esa imagen pesa demasiado, aun comprimida. Probá con una más chica.'
    }
  },
  grid: {
    title: 'Grilla', hint: 'Marcá sobre el dibujo un cuadrado que abarque justo estos casilleros. Cuantos más, más exacto.',
    cells: 'Casilleros', mark: 'Marcar en el mapa', markHelp: (count) => `Arrastrá de esquina a esquina sobre ${count} × ${count} casilleros del dibujo.`,
    across: 'Casilleros a lo ancho', feet: 'Pies por casillero', right: 'Correr a la derecha', below: 'Correr hacia abajo', show: 'Mostrar la grilla en este dispositivo'
  },
  play: { title: 'Cómo se juega en el mapa' },
  diagonals: { label: 'Diagonales', hint: 'Vale para todos los mapas de la campaña.', simple: '5 pies cada una', alternate: 'Una 5, la siguiente 10', straight: 'En línea recta' },
  notes: { title: 'Tus notas', hint: 'Solo las leés vos.' },
  tokens: {
    add: 'Agregar fichas', done: 'Listo', addOne: 'Agregar', unselect: 'Dejar de elegir', name: 'Nombre', nameHint: 'Los jugadores lo leen si ven la ficha.',
    size: 'Tamaño',
    visible: 'A la vista', hidden: 'Oculta', lock: 'Trabar', locked: 'Trabada', lockAll: 'Los jugadores no pueden mover sus fichas', allLockedPlayer: 'El DM trabó las fichas por ahora.',
    ofPlayer: 'La puede mover quien la juega.', remove: 'Sacar del mapa',
    characters: 'Personajes', allHere: 'Todos los personajes ya están en este mapa.', noCharacters: 'Todavía no hay personajes en la campaña.',
    addHidden: 'Agregar criaturas y objetos ocultos para los jugadores', creatures: 'Criaturas', searchCreature: 'Buscar una criatura',
    objects: 'Objetos y otros', objectName: 'Cofre, carro, encapuchado…', tooMany: (count) => `Este mapa ya tiene ${formatNumber(count)} fichas, el máximo.`,
    darkvision: 'Visión en la oscuridad, en pies', darkvisionFrom: (feet) => `Según la ficha: ${formatNumber(feet)} pies.`, darkvisionUnknown: 'La ficha no lo dice: revisalo.', carries: 'Lleva una luz'
  },
  light: {
    title: 'Luz y visión', ambient: 'Luz ambiente', day: 'Brillante: de día, sala iluminada', dim: 'Tenue: atardecer, luna', dark: 'Oscuridad: mazmorra, noche',
    fog: 'Los jugadores ven solo lo que ven sus fichas', fogHint: 'Apagalo para un paisaje o un mapa del mundo: ven toda la imagen y todas las fichas que no estén ocultas.',
    one: 'Luz', bright: 'Brillante, en pies', dimMore: 'Tenue, en pies más', on: 'Encendida', preset: 'Luces comunes',
    presets: { candle: 'Vela', torch: 'Antorcha', lamp: 'Lámpara', lantern: 'Farol con capucha' },
    door: 'Puerta', open: 'Abierta', secret: 'Secreta', remove: 'Borrar'
  },
  sight: {
    title: 'Qué pueden averiguar los jugadores',
    kept: 'Protegido: las fichas ocultas y la luz que llevan, tus notas, los mapas que no mostrás y las puertas secretas mientras están cerradas. Nada de eso llega a sus dispositivos.',
    open: 'No protegido: la imagen completa, las paredes, las puertas comunes, las luces y las fichas que no estén ocultas, aunque haya una pared en el medio. La pantalla las deja a oscuras, pero alguien con conocimientos técnicos puede sacarlas del navegador.',
    advice: 'Si algo tiene que ser sorpresa, dejalo oculto hasta que aparezca.',
    viewAs: 'Ver como', viewAsMe: 'El DM', viewing: (name) => `Así lo ve ${name}. Acá no se mueve nada.`,
    clear: 'Borrar lo explorado', clearConfirm: 'Cada jugador olvida lo que vio en este mapa, salvo lo que está viendo ahora. No se puede deshacer.', clearDo: 'Borrarlo',
    noToken: 'Todavía no tenés una ficha en este mapa, por eso está todo a oscuras. La puede agregar el DM.'
  }
} satisfies Translation<typeof en>;
