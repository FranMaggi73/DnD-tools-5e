import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/mesa';

export default {
  title: 'Mesa',
  link: 'Mapa',
  opening: 'Abrindo o mapa…',
  loadFailed: 'Não foi possível carregar o mapa.',
  saveFailed: 'A alteração não foi salva.',
  offline: 'Você está sem conexão. Isto é o último que chegou.',
  offlinePending: 'Você está sem conexão. Suas alterações serão salvas quando ela voltar: não feche esta página.',
  noMaps: 'Ainda não há mapas',
  noMapsHint: 'Envie uma imagem e mova os personagens sobre ela. Os jogadores não veem nada até você mostrar.',
  nothingShown: 'Não há um mapa na mesa',
  nothingShownHint: 'Quando o DM mostrar um, ele aparece aqui sozinho.',
  untitled: 'Mapa sem nome',
  tooMany: (count) => `Cada campanha pode ter ${formatNumber(count)} mapas. Exclua um para adicionar outro.`,
  mapLabel: 'Mapa. Com uma ficha selecionada, as setas a movem; sem ficha, ou com Shift, movem o mapa. Mais e menos aproximam e afastam. Zero mostra tudo.',
  feet: (feet) => `${formatNumber(feet)} pés`,
  undo: 'Desfazer',
  color: 'Cor',
  pictureLoading: 'Carregando a imagem…',
  zoom: { own: 'Ir para a minha ficha', in: 'Aproximar', out: 'Afastar', all: 'Ver tudo' },
  tools: {
    label: 'Ferramentas do mapa',
    select: 'Mover', selectHelp: 'Arraste uma ficha para movê-la. Arraste o fundo para mover o mapa.', selectHelpPlayer: 'Arraste a sua ficha para movê-la. Arraste o fundo para mover o mapa.',
    ruler: 'Régua', rulerHelp: 'Toque em cada parada, ou arraste. Com dois dedos você move o mapa.',
    route: 'Testar um movimento', routeHelp: 'Toque em cada parada do caminho. A ficha não se move até você confirmar.',
    area: 'Área', areaHelp: 'Arraste a área para movê-la e o ponto branco para girá-la. Só você a vê até mostrá-la.',
    selectHelpLights: 'Arraste uma ficha ou uma luz. Toque em uma porta para abri-la ou fechá-la. Arraste o fundo para mover o mapa.',
    selectHelpSight: 'Arraste a sua ficha: ao soltá-la, você vê o que há ali. Arraste o fundo para mover o mapa.',
    wall: 'Parede', wallHelp: 'Arraste para desenhá-la. As pontas grudam em outras paredes e na grade.',
    door: 'Porta', doorHelp: 'Arraste para desenhá-la, também sobre uma parede. Depois, toque nela com Mover para abri-la.',
    secret: 'Porta secreta', secretHelp: 'Enquanto está fechada, os jogadores recebem uma parede comum. Ao abri-la, eles a veem.',
    light: 'Luz', lightHelp: 'Toque onde ela vai. Depois você pode mudar o quanto ilumina.',
    erase: 'Apagar', eraseHelp: 'Toque em uma parede, uma porta ou uma luz para apagá-la.'
  },
  measure: {
    total: (feet) => `Total: ${formatNumber(feet)} pés`, start: 'Toque no mapa para começar.', last: 'Tirar a última parada', clear: 'Limpar',
    pickToken: 'Toque na ficha que você quer testar. Ela não se move.', other: 'Outra ficha',
    speed: 'Deslocamento, em pés', speedSheet: 'Segundo a ficha, com seus efeitos e condições.', speedMissing: 'Não se sabe: escreva para ver quanto resta.', speedTyped: 'Escrito por você, só para esta medida.',
    walk: (used, speed, left) => `Gasta ${formatNumber(used)} de ${formatNumber(speed)} pés. Restam ${formatNumber(left)}.`,
    dash: (used, most, left) => `Correndo: ${formatNumber(used)} de ${formatNumber(most)} pés. Restam ${formatNumber(left)}.`,
    beyond: (used, most, over) => `Passa por ${formatNumber(over)} pés: são ${formatNumber(used)}, e correndo chega a ${formatNumber(most)}.`,
    unknown: (used) => `O caminho custa ${formatNumber(used)} pés.`, none: 'Marque o caminho no mapa.',
    hard: 'Marcar terreno difícil', hardHelp: 'Toque ou arraste sobre os quadrados que custam o dobro. Toque de novo para tirá-los.', hardClear: 'Limpar o terreno difícil',
    reach: 'Mostrar até onde chega', reachHint: 'Verde: com seu deslocamento. Amarelo: correndo. Contorna as paredes e portas fechadas que você conhece.',
    blocked: 'Há uma parede no caminho.', move: 'Mover para cá',
    shape: 'Forma', shapes: { circle: 'Círculo', cone: 'Cone', square: 'Quadrado', line: 'Linha' }, common: 'Medidas comuns',
    radius: 'Raio, em pés', length: 'Comprimento, em pés', side: 'Lado, em pés', width: 'Largura, em pés',
    round: (radius, across) => `Raio ${formatNumber(radius)} pés, diâmetro ${formatNumber(across)} pés.`,
    turnLeft: 'Girar para a esquerda', turnRight: 'Girar para a direita', cells: (count) => (count === 1 ? '1 quadrado.' : `${formatNumber(count)} quadrados.`),
    reaches: (names) => `Alcança ${names}.`, reachesNone: 'Não alcança nenhuma ficha que você veja.', behind: (name) => `${name} (atrás de uma parede)`,
    wallNote: 'O que está riscado fica atrás de uma parede. Se conta ou não, a mesa decide.', rule: 'Um quadrado conta se o centro dele fica dentro da figura.',
    name: 'Nome (opcional)', share: 'Mostrar à mesa', update: 'Mudar para todos', full: (count) => `Você já tem ${formatNumber(count)} áreas à vista. Tire uma para mostrar outra.`,
    shared: 'À vista de todos', edit: 'Mudar', remove: 'Tirar', sized: (name, feet) => `${name}, ${formatNumber(feet)} pés`
  },
  maps: {
    title: 'Mapas', count: (count, most) => `${formatNumber(count)} de ${formatNumber(most)}`,
    add: 'Enviar um mapa', name: 'Nome do mapa', rename: 'Renomear', up: 'Subir na lista', down: 'Descer na lista', delete: 'Excluir o mapa', deleteTitle: 'Excluir o mapa',
    confirmDelete: (name) => `“${name}” é excluído com a imagem, as fichas e o que cada jogador explorou. Não dá para desfazer.`,
    optionsOf: (name) => `Opções de ${name}`,
    show: 'Mostrar aos jogadores', hide: 'Parar de mostrar', shown: 'Os jogadores veem', notShown: 'Só você vê',
    preparing: 'Preparando a imagem…', saving: 'Salvando…', deleting: 'Excluindo…',
    imageHint: 'A imagem é reduzida neste dispositivo antes de ser salva. Quando você mostra um mapa, os jogadores também veem o nome dele.',
    problems: {
      format: 'Este navegador não consegue ler essa imagem. Tente um JPG, um PNG ou um WebP.',
      small: 'Essa imagem é pequena demais para um mapa.',
      large: 'Essa imagem é pesada demais, mesmo comprimida. Tente uma menor.'
    }
  },
  grid: {
    title: 'Grade', hint: 'Marque sobre o desenho um quadrado que cubra exatamente estas casas. Quanto mais casas, mais preciso.',
    cells: 'Casas', mark: 'Marcar no mapa', markHelp: (count) => `Arraste de canto a canto sobre ${count} × ${count} casas do desenho.`,
    across: 'Casas na largura', feet: 'Pés por casa', right: 'Deslocar à direita', below: 'Deslocar para baixo', show: 'Mostrar a grade neste dispositivo'
  },
  play: { title: 'Como se joga no mapa' },
  diagonals: { label: 'Diagonais', hint: 'Vale para todos os mapas da campanha.', simple: '5 pés cada uma', alternate: 'Uma 5, a seguinte 10', straight: 'Em linha reta' },
  notes: { title: 'Suas anotações', hint: 'Só você pode lê-las.' },
  tokens: {
    add: 'Adicionar fichas', done: 'Pronto', addOne: 'Adicionar', unselect: 'Desmarcar', name: 'Nome', nameHint: 'Os jogadores o leem se virem a ficha.',
    size: 'Tamanho',
    visible: 'Visível', hidden: 'Oculta', lock: 'Travar', locked: 'Travada', lockAll: 'Os jogadores não podem mover as fichas deles', allLockedPlayer: 'O DM travou as fichas por enquanto.',
    ofPlayer: 'Quem joga com ela pode movê-la.', remove: 'Tirar do mapa',
    characters: 'Personagens', allHere: 'Todos os personagens já estão neste mapa.', noCharacters: 'Ainda não há personagens na campanha.',
    addHidden: 'Adicionar criaturas e objetos ocultos para os jogadores', creatures: 'Criaturas', searchCreature: 'Buscar uma criatura',
    objects: 'Objetos e outros', objectName: 'Baú, carroça, encapuzado…', tooMany: (count) => `Este mapa já tem ${formatNumber(count)} fichas, o máximo.`,
    darkvision: 'Visão no Escuro, em pés', darkvisionFrom: (feet) => `Segundo a ficha: ${formatNumber(feet)} pés.`, darkvisionUnknown: 'A ficha não diz: confira.', carries: 'Leva uma luz'
  },
  light: {
    title: 'Luz e visão', ambient: 'Luz ambiente', day: 'Luz Plena: dia, sala iluminada', dim: 'Penumbra: entardecer, luar', dark: 'Escuridão: masmorra, noite',
    fog: 'Os jogadores veem só o que as fichas deles veem', fogHint: 'Desative para uma paisagem ou um mapa do mundo: eles veem a imagem inteira e todas as fichas que não estiverem ocultas.',
    one: 'Luz', bright: 'Luz Plena, em pés', dimMore: 'Penumbra, em pés a mais', on: 'Acesa', preset: 'Luzes comuns',
    presets: { candle: 'Vela', torch: 'Tocha', lamp: 'Lâmpada', lantern: 'Lanterna com capuz' },
    door: 'Porta', open: 'Aberta', secret: 'Secreta', remove: 'Excluir'
  },
  sight: {
    title: 'O que os jogadores podem descobrir',
    kept: 'Protegido: as fichas ocultas e a luz que levam, suas anotações, os mapas que você não mostra e as portas secretas enquanto estão fechadas. Nada disso chega aos dispositivos deles.',
    open: 'Não protegido: a imagem inteira, as paredes, as portas comuns, as luzes e as fichas que não estiverem ocultas, mesmo atrás de uma parede. A tela as deixa no escuro, mas alguém com conhecimento técnico pode tirá-las do navegador.',
    advice: 'Se algo tem que ser surpresa, deixe oculto até aparecer.',
    viewAs: 'Ver como', viewAsMe: 'O DM', viewing: (name) => `É assim que ${name} vê. Aqui nada se move.`,
    clear: 'Apagar o explorado', clearConfirm: 'Cada jogador esquece o que viu neste mapa, menos o que está vendo agora. Não dá para desfazer.', clearDo: 'Apagar',
    noToken: 'Você ainda não tem uma ficha neste mapa, por isso está tudo escuro. O DM pode adicioná-la.'
  }
} satisfies Translation<typeof en>;
