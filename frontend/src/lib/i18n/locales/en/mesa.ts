import { formatNumber } from '../../format';

export default {
  title: 'Table',
  link: 'Map',
  opening: 'Opening the map…',
  loadFailed: 'The map could not be loaded.',
  saveFailed: 'The change was not saved.',
  offline: 'You are offline. This is the last thing that arrived.',
  offlinePending: 'You are offline. Your changes will be saved when you reconnect: keep this page open.',
  noMaps: 'There are no maps yet',
  noMapsHint: 'Upload an image and move the characters over it. Players see nothing until you show it to them.',
  nothingShown: 'There is no map on the table',
  nothingShownHint: 'When the DM shows one, it appears here by itself.',
  untitled: 'Untitled map',
  tooMany: (count: number) => `Each campaign can have ${formatNumber(count)} maps. Delete one to add another.`,
  mapLabel: 'Map. With a token selected, the arrow keys move it; without one, or with Shift, they move the map. Plus and minus zoom. Zero shows everything.',
  feet: (feet: number) => `${formatNumber(feet)} ft`,
  undo: 'Undo',
  color: 'Color',
  pictureLoading: 'Loading the image…',
  zoom: { own: 'Go to my token', in: 'Zoom in', out: 'Zoom out', all: 'See everything' },
  tools: {
    label: 'Map tools',
    select: 'Move', selectHelp: 'Drag a token to move it. Drag the background to move the map.', selectHelpPlayer: 'Drag your token to move it. Drag the background to move the map.',
    ruler: 'Ruler', rulerHelp: 'Tap each stop, or drag. Use two fingers to move the map.',
    route: 'Try a move', routeHelp: 'Tap each stop of the path. The token does not move until you confirm.',
    area: 'Area', areaHelp: 'Drag the area to move it and the white dot to turn it. Only you see it until you show it.',
    selectHelpLights: 'Drag a token or a light. Tap a door to open or close it. Drag the background to move the map.',
    selectHelpSight: 'Drag your token: when you drop it you see what is there. Drag the background to move the map.',
    wall: 'Wall', wallHelp: 'Drag to draw it. The ends stick to other walls and to the grid.',
    door: 'Door', doorHelp: 'Drag to draw it, on a wall if you like. Then tap it with Move to open it.',
    secret: 'Secret door', secretHelp: 'While it is closed, players get a plain wall. When you open it they see it.',
    light: 'Light', lightHelp: 'Tap where it goes. Then you can change how far it shines.',
    erase: 'Erase', eraseHelp: 'Tap a wall, a door or a light to delete it.'
  },
  measure: {
    total: (feet: number) => `Total: ${formatNumber(feet)} feet`, start: 'Tap the map to start.', last: 'Remove last stop', clear: 'Clear',
    pickToken: 'Tap the token you want to try. It does not move.', other: 'Another token',
    speed: 'Speed, in feet', speedSheet: 'From the sheet, with its effects and conditions.', speedMissing: 'Unknown: enter it to see how much is left.', speedTyped: 'Entered by you, only for this measurement.',
    walk: (used: number, speed: number, left: number) => `Uses ${formatNumber(used)} of ${formatNumber(speed)} feet. ${formatNumber(left)} left.`,
    dash: (used: number, most: number, left: number) => `With a Dash: ${formatNumber(used)} of ${formatNumber(most)} feet. ${formatNumber(left)} left.`,
    beyond: (used: number, most: number, over: number) => `Too far by ${formatNumber(over)} feet: it takes ${formatNumber(used)}, and a Dash reaches ${formatNumber(most)}.`,
    unknown: (used: number) => `The path takes ${formatNumber(used)} feet.`, none: 'Mark the path on the map.',
    hard: 'Mark difficult terrain', hardHelp: 'Tap or drag over the squares that cost double. Tap them again to remove them.', hardClear: 'Clear difficult terrain',
    reach: 'Show how far it can go', reachHint: 'Green: at its speed. Yellow: with a Dash. It goes around the walls and closed doors you know about.',
    blocked: 'There is a wall in the way.', move: 'Move here',
    shape: 'Shape', shapes: { circle: 'Circle', cone: 'Cone', square: 'Square', line: 'Line' }, common: 'Common sizes',
    radius: 'Radius, in feet', length: 'Length, in feet', side: 'Side, in feet', width: 'Width, in feet',
    round: (radius: number, across: number) => `Radius ${formatNumber(radius)} feet, diameter ${formatNumber(across)} feet.`,
    turnLeft: 'Turn left', turnRight: 'Turn right', cells: (count: number) => (count === 1 ? '1 square.' : `${formatNumber(count)} squares.`),
    reaches: (names: string) => `Reaches ${names}.`, reachesNone: 'It reaches no token you can see.', behind: (name: string) => `${name} (behind a wall)`,
    wallNote: 'Hatched squares are behind a wall. Whether they count is up to the table.', rule: 'A square counts if its center is inside the shape.',
    name: 'Name (optional)', share: 'Show to the table', update: 'Update for everyone', full: (count: number) => `You already have ${formatNumber(count)} areas on display. Remove one to show another.`,
    shared: 'On display for everyone', edit: 'Change', remove: 'Remove', sized: (name: string, feet: number) => `${name}, ${formatNumber(feet)} feet`
  },
  maps: {
    title: 'Maps', count: (count: number, most: number) => `${formatNumber(count)} of ${formatNumber(most)}`,
    add: 'Upload a map', name: 'Map name', rename: 'Rename', up: 'Move up', down: 'Move down', delete: 'Delete map', deleteTitle: 'Delete the map',
    confirmDelete: (name: string) => `“${name}” is deleted with its image, its tokens and what each player explored. This cannot be undone.`,
    optionsOf: (name: string) => `Options for ${name}`,
    show: 'Show to players', hide: 'Stop showing', shown: 'Players see it', notShown: 'Only you see it',
    preparing: 'Preparing the image…', saving: 'Saving…', deleting: 'Deleting…',
    imageHint: 'The image is shrunk on this device before it is saved. When you show a map, players also see its name.',
    problems: {
      format: 'This browser cannot read that image. Try a JPG, PNG or WebP.',
      small: 'That image is too small for a map.',
      large: 'That image is too heavy, even compressed. Try a smaller one.'
    }
  },
  grid: {
    title: 'Grid', hint: 'Mark a square on the drawing that covers exactly this many cells. The more cells, the more precise.',
    cells: 'Cells', mark: 'Mark on the map', markHelp: (count: number) => `Drag from corner to corner over ${count} × ${count} cells of the drawing.`,
    across: 'Cells across', feet: 'Feet per cell', right: 'Shift right', below: 'Shift down', show: 'Show the grid on this device'
  },
  play: { title: 'Playing on the map' },
  diagonals: { label: 'Diagonals', hint: 'Applies to every map in the campaign.', simple: '5 feet each', alternate: 'One 5, the next 10', straight: 'In a straight line' },
  notes: { title: 'Your notes', hint: 'Only you can read them.' },
  tokens: {
    add: 'Add tokens', done: 'Done', addOne: 'Add', unselect: 'Clear selection', name: 'Name', nameHint: 'Players read it if they see the token.',
    size: 'Size',
    visible: 'Visible', hidden: 'Hidden', lock: 'Lock', locked: 'Locked', lockAll: 'Players cannot move their tokens', allLockedPlayer: 'The DM locked the tokens for now.',
    ofPlayer: 'Its player can move it.', remove: 'Remove from the map',
    characters: 'Characters', allHere: 'All the characters are already on this map.', noCharacters: 'There are no characters in the campaign yet.',
    addHidden: 'Add creatures and objects hidden from players', creatures: 'Creatures', searchCreature: 'Search a creature',
    objects: 'Objects and others', objectName: 'Chest, cart, hooded figure…', tooMany: (count: number) => `This map already has ${formatNumber(count)} tokens, the most it can hold.`,
    darkvision: 'Darkvision, in feet', darkvisionFrom: (feet: number) => `According to the sheet: ${formatNumber(feet)} ft.`, darkvisionUnknown: 'The sheet does not say it: check it.', carries: 'Carries a light'
  },
  light: {
    title: 'Light and vision', ambient: 'Ambient light', day: 'Bright: day, lit room', dim: 'Dim: dusk, moonlight', dark: 'Darkness: dungeon, night',
    fog: 'Players see only what their tokens see', fogHint: 'Turn it off for a landscape or a world map: they see the whole image and every token that is not hidden.',
    one: 'Light', bright: 'Bright, in feet', dimMore: 'Dim, in more feet', on: 'Lit', preset: 'Usual lights',
    presets: { candle: 'Candle', torch: 'Torch', lamp: 'Lamp', lantern: 'Hooded lantern' },
    door: 'Door', open: 'Open', secret: 'Secret', remove: 'Delete'
  },
  sight: {
    title: 'What players can find out',
    kept: 'Protected: hidden tokens and the light they carry, your notes, the maps you do not show, and secret doors while they are closed. None of that reaches their devices.',
    open: 'Not protected: the whole image, walls, ordinary doors, lights, and tokens that are not hidden, even behind a wall. The screen keeps them dark, but someone with technical knowledge can get them out of the browser.',
    advice: 'If something has to be a surprise, keep it hidden until it appears.',
    viewAs: 'See it as', viewAsMe: 'The DM', viewing: (name: string) => `This is how ${name} sees it. Here you cannot move anything.`,
    clear: 'Erase what was explored', clearConfirm: 'Every player forgets what they saw on this map, except what they are seeing now. This cannot be undone.', clearDo: 'Erase it',
    noToken: 'You have no token on this map yet, that is why everything is dark. The DM can add it.'
  }
};
