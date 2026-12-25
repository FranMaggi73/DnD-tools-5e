import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/encounter';
import { plural } from './plural';

export default {
  list: ', ',
  noData: 'Sem dados',
  challenge: 'Desafio',
  hideStats: 'Manter PV e CA ocultos',
  save: 'Salvar',
  saving: 'Salvando…',
  saveFailed: 'Não foi possível salvar.',

  add: {
    title: 'Adicionar ao combate',
    failed: 'Não foi possível adicionar. Tente de novo.',
    catalogFailed: 'Não foi possível carregar o catálogo. Você pode repetir a busca ou criar a criatura manualmente.',
    sheetFailed: 'Não foi possível carregar a ficha completa. Selecione-a de novo.',
    tabs: 'Tipo de combatente',
    party: 'Grupo',
    monster: 'Monstro',
    partyIntro: 'Escreva a iniciativa que cada um tirou, role por eles ou peça que rolem na própria tela.',
    askEach: 'Cada um rola a sua',
    rollAll: 'Rolar por todos',
    playerLine: (initiative, current, max) => `Iniciativa ${initiative}, PV ${current} de ${max}`,
    initiativeOf: (name) => `Iniciativa de ${name}`,
    rollInitiative: 'Rolar iniciativa',
    rollInitiativeOf: (name) => `Rolar iniciativa de ${name}`,
    missing: (count) => plural(count, { one: `Falta a iniciativa de ${formatNumber(count)} personagem.`, other: `Falta a iniciativa de ${formatNumber(count)} personagens.` }),
    allFighting: 'O grupo inteiro já está no combate.',
    noCharacters: 'Ainda não há personagens criados nesta campanha.',
    search: 'Buscar uma criatura',
    searchHint: 'Entre as suas e no catálogo, em português ou em inglês. Você também pode preenchê-la à mão, aqui embaixo.',
    yours: 'Suas:',
    moreOwn: (count) => `e mais ${formatNumber(count)}: busque pelo nome.`,
    searching: 'Buscando criaturas…',
    noneFound: 'Não há criaturas com esse nome.',
    ownType: (type) => `${type}, sua`,
    challengeOf: (challenge) => `ND ${challenge}`,
    name: 'Nome',
    nameHint: 'Os jogadores veem este nome.',
    maxHp: 'PV máximos',
    ac: 'CA',
    count: 'Quantidade',
    countLabel: 'Quantidade de criaturas',
    initiativeBonus: 'Bônus de iniciativa',
    bonusRange: 'Entre −30 e 30.',
    initiative: 'Iniciativa',
    legendary: 'Lendárias',
    legendaryLabel: 'Ações lendárias por rodada',
    side: 'De que lado luta',
    dmSide: 'Do DM',
    summonOf: (name) => `Invocação de ${name}`,
    summonHint: (name) => `${name} vai poder abrir a ficha dela e rolar os ataques. Você controla os PV.`,
    follow: (name) => `Age logo depois de ${name}`,
    keep: 'Salvar nas suas criaturas',
    keepHint: 'Para usá-la de novo e completar os ataques depois.',
    rollTheirs: 'Rolar a iniciativa dela',
    rollTheirsGroup: 'Rolar a iniciativa delas, uma só para todas',
    hide: 'Ocultar do grupo',
    statsHidden: 'Os jogadores só veem se está ferida, sangrando ou abatida.',
    statsShown: 'Os jogadores vão ver os números.',
    addMore: 'Adicionar e continuar',
    adding: 'Adicionando…',
    add: 'Adicionar',
    addAll: (count) => `Adicionar os ${formatNumber(count)}`
  },

  settings: {
    subtitle: 'Ajustes e notas. Os jogadores não veem esta janela.',
    ac: 'CA neste combate',
    legendary: 'Ações lendárias por rodada',
    acHint: 'A CA vale só neste combate: a ficha não muda.',
    hide: 'Ocultar dos jogadores',
    hideHint: 'Não aparece na lista de combate deles.',
    statsHint: 'Eles só veem se está ferido, sangrando ou abatido.',
    notes: 'Notas privadas'
  },

  difficulty: {
    summary: (difficulty) => ['Dificuldade: ', { tag: 'strong', text: difficulty }],
    noData: 'sem dados',
    uncounted: ', com criaturas não contadas',
    one: (xp, low, moderate, high) => `As criaturas somam ${xp} XP. Para este personagem, o orçamento é ${low} para baixa, ${moderate} para moderada e ${high} para alta.`,
    group: (count, xp, low, moderate, high) => `As criaturas somam ${xp} XP. Para este grupo de ${count}, o orçamento é ${low} para baixa, ${moderate} para moderada e ${high} para alta.`,
    over: (xp) => `Passa do orçamento alto em ${xp}: pode ser mortal.`,
    missing: (names) => `Sem nível de desafio informado: ${names}. Você pode defini-lo em “Ajustes e notas”.`
  },

  templates: {
    title: (count) => `Modelos de encontros (${formatNumber(count)})`,
    intro: 'Guardam as criaturas com os PV completos e do jeito que você as preparou. Os personagens entram ao iniciar. Só você vê o nome.',
    saveCurrent: 'Salvar as criaturas deste encontro',
    placeholder: 'Nome do modelo',
    save: 'Salvar modelo',
    rollCreatures: 'Rolar a iniciativa das criaturas ao iniciar',
    askPlayers: 'Pedir a de cada jogador',
    start: 'Iniciar',
    delete: (name) => `Excluir modelo ${name}`,
    confirmDelete: 'Excluir este modelo?',
    startFailed: 'Não foi possível iniciar.',
    deleteFailed: 'Não foi possível remover.',
    empty: 'Você ainda não salvou nenhum.'
  },

  summon: {
    subtitle: 'Sua invocação',
    failed: 'Não foi possível carregar a ficha dela. Feche esta janela e tente de novo.',
    dmTracks: 'O DM controla os PV e as condições dela.',
    loading: 'Carregando a ficha…'
  }
} satisfies Translation<typeof en>;
