import type { Translation } from '../../types';
import type en from '../en/table';

export default {
  opening: 'Abriendo la Mesa…',
  loadFailed: 'No se pudo cargar la Mesa.',
  mapFailed: 'No se pudo descargar el mapa. Podés seguir jugando sin él.',
  dayFailed: 'No se pudo avanzar el día.',
  empty: 'La Mesa está vacía',
  wayMap: 'Poné un mapa',
  wayMapHint: 'Subí una imagen y mové a los personajes sobre ella. Sirve para explorar y para pelear, y vos decidís cuándo la ven los jugadores.',
  wayFight: 'Empezá un combate',
  wayFightHint: 'Iniciativa, turnos, vida y estados. No hace falta un mapa, y podés sumar uno a mitad de camino.',
  openMap: 'Abrir un mapa',
  withoutMap: 'Seguir sin mapa',
  nothingYet: 'Todavía no hay nada sobre la Mesa',
  nothingYetHint: 'Cuando el DM muestre un mapa o inicie un combate, aparece acá solo.',
  parts: 'Partes de la Mesa',
  side: 'Qué ver al costado del mapa',
  turns: 'Turnos',
  mapSide: 'Opciones del mapa',
  showTurns: 'Mostrar panel',
  hideTurns: 'Ocultar panel',
  build: 'Herramientas para armar el mapa'
} satisfies Translation<typeof en>;
