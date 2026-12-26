import type { Translation } from '../../types';
import type en from '../en/table';

export default {
  opening: 'Abrindo a Mesa…',
  loadFailed: 'Não foi possível carregar a Mesa.',
  mapFailed: 'Não foi possível baixar o mapa. Você pode continuar jogando sem ele.',
  dayFailed: 'Não foi possível avançar o dia.',
  empty: 'A Mesa está vazia',
  wayMap: 'Coloque um mapa',
  wayMapHint: 'Envie uma imagem e mova os personagens sobre ela. Serve para explorar e para lutar, e você decide quando os jogadores a veem.',
  wayFight: 'Comece um combate',
  wayFightHint: 'Iniciativa, turnos, pontos de vida e condições. Não precisa de mapa, e você pode adicionar um no meio.',
  openMap: 'Abrir um mapa',
  withoutMap: 'Continuar sem mapa',
  nothingYet: 'Ainda não há nada na Mesa',
  nothingYetHint: 'Quando o DM mostrar um mapa ou iniciar um combate, aparecerá aqui sozinho.',
  parts: 'Partes da Mesa',
  side: 'O que ver ao lado do mapa',
  turns: 'Turnos',
  mapSide: 'Opções do mapa',
  showTurns: 'Mostrar painel',
  hideTurns: 'Ocultar painel',
  build: 'Ferramentas para montar o mapa'
} satisfies Translation<typeof en>;
