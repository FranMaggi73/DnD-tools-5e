import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/encounter';
import { plural } from './plural';

export default {
  list: ', ',
  noData: 'Sin dato',
  challenge: 'Desafío',
  hideStats: 'Reservar la vida y la CA',
  save: 'Guardar',
  saving: 'Guardando…',
  saveFailed: 'No se pudo guardar.',

  add: {
    title: 'Agregar al combate',
    failed: 'No se pudo agregar. Reintentá.',
    catalogFailed: 'No se pudo cargar el catálogo. Podés reintentar la búsqueda o crear la criatura manualmente.',
    sheetFailed: 'No se pudo cargar la ficha completa. Volvé a seleccionarla.',
    tabs: 'Tipo de combatiente',
    party: 'Grupo',
    monster: 'Monstruo',
    partyIntro: 'Escribí la iniciativa que sacó cada uno, tirá por ellos o pediles que tiren desde su pantalla.',
    askEach: 'Que tire cada uno',
    rollAll: 'Tirar por todos',
    playerLine: (initiative, current, max) => `Iniciativa ${initiative}, vida ${current} de ${max}`,
    initiativeOf: (name) => `Iniciativa de ${name}`,
    rollInitiative: 'Tirar iniciativa',
    rollInitiativeOf: (name) => `Tirar iniciativa de ${name}`,
    missing: (count) => plural(count, { one: `Falta la iniciativa de ${formatNumber(count)} personaje.`, other: `Falta la iniciativa de ${formatNumber(count)} personajes.` }),
    allFighting: 'Todo el grupo ya está en el combate.',
    noCharacters: 'Todavía no hay personajes creados en esta campaña.',
    search: 'Buscar una criatura',
    searchHint: 'Entre las tuyas y en el catálogo, en español o en inglés. También la podés cargar a mano, acá abajo.',
    yours: 'Tuyas:',
    moreOwn: (count) => `y ${formatNumber(count)} más: buscalas por nombre.`,
    searching: 'Buscando criaturas…',
    noneFound: 'No hay criaturas con ese nombre.',
    ownType: (type) => `${type}, tuya`,
    challengeOf: (challenge) => `Desafío ${challenge}`,
    name: 'Nombre',
    nameHint: 'Los jugadores ven este nombre.',
    maxHp: 'Vida máxima',
    ac: 'CA',
    count: 'Cantidad',
    countLabel: 'Cantidad de criaturas',
    initiativeBonus: 'Bono de iniciativa',
    bonusRange: 'Entre −30 y 30.',
    initiative: 'Iniciativa',
    legendary: 'Legendarias',
    legendaryLabel: 'Acciones legendarias por ronda',
    side: 'De qué lado pelea',
    dmSide: 'Es del DM',
    summonOf: (name) => `Invocación de ${name}`,
    summonHint: (name) => `${name} va a poder abrir su ficha y tirar sus ataques. La vida la llevás vos.`,
    follow: (name) => `Actúa justo después de ${name}`,
    keep: 'Guardarla en tus criaturas',
    keepHint: 'Para usarla de nuevo y completarle los ataques después.',
    rollTheirs: 'Tirar su iniciativa',
    rollTheirsGroup: 'Tirar su iniciativa, una sola para todas',
    hide: 'Ocultar al grupo',
    statsHidden: 'Los jugadores ven solo si está herido, maltrecho o caído.',
    statsShown: 'Los jugadores van a ver los números.',
    addMore: 'Agregar y seguir',
    adding: 'Agregando…',
    add: 'Agregar',
    addAll: (count) => `Agregar a los ${formatNumber(count)}`
  },

  settings: {
    subtitle: 'Ajustes y notas. Los jugadores no ven esta ventana.',
    ac: 'CA en este combate',
    legendary: 'Acciones legendarias por ronda',
    acHint: 'La CA vale solo en este combate: la ficha no cambia.',
    hide: 'Ocultar a los jugadores',
    hideHint: 'No aparece en su lista de combate.',
    statsHint: 'Ven solo si está herido, maltrecho o caído.',
    notes: 'Notas privadas'
  },

  difficulty: {
    summary: (difficulty) => ['Dificultad: ', { tag: 'strong', text: difficulty }],
    noData: 'sin datos',
    uncounted: ', con criaturas sin contar',
    one: (xp, low, moderate, high) => `Las criaturas suman ${xp} de experiencia. Para este personaje, el presupuesto es ${low} si es bajo, ${moderate} si es moderado y ${high} si es alto.`,
    group: (count, xp, low, moderate, high) => `Las criaturas suman ${xp} de experiencia. Para este grupo de ${count}, el presupuesto es ${low} si es bajo, ${moderate} si es moderado y ${high} si es alto.`,
    over: (xp) => `Pasa el presupuesto alto por ${xp}: puede ser mortal.`,
    missing: (names) => `Sin desafío cargado: ${names}. Se lo podés poner desde «Ajustes y notas».`
  },

  templates: {
    title: (count) => `Plantillas de encuentros (${formatNumber(count)})`,
    intro: 'Guardan las criaturas con su vida completa y cómo las preparaste. Los personajes se suman al iniciar. El nombre lo ves solo vos.',
    saveCurrent: 'Guardar las criaturas de este encuentro',
    placeholder: 'Nombre de la plantilla',
    save: 'Guardar plantilla',
    rollCreatures: 'Tirar la iniciativa de las criaturas al iniciar',
    askPlayers: 'Pedirle la suya a cada jugador',
    start: 'Iniciar',
    delete: (name) => `Eliminar plantilla ${name}`,
    confirmDelete: '¿Eliminar esta plantilla?',
    startFailed: 'No se pudo iniciar.',
    deleteFailed: 'No se pudo quitar.',
    empty: 'Todavía no guardaste ninguna.'
  },

  summon: {
    subtitle: 'Tu invocación',
    failed: 'No se pudo cargar su ficha. Cerrá esta ventana y volvé a intentar.',
    dmTracks: 'Su vida y sus estados los lleva el DM.',
    loading: 'Cargando la ficha…'
  }
} satisfies Translation<typeof en>;
