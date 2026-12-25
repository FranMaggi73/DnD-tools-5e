import { formatNumber } from '../../format';
import type { Part } from '../../types';
import { plural } from './plural';

export default {
  list: ', ',
  noData: 'Not set',
  challenge: 'Challenge',
  hideStats: 'Keep HP and AC private',
  save: 'Save',
  saving: 'Saving…',
  saveFailed: 'Could not save.',

  add: {
    title: 'Add to combat',
    failed: 'Could not add. Try again.',
    catalogFailed: 'The catalog could not be loaded. You can retry the search or create the creature by hand.',
    sheetFailed: 'The full stat block could not be loaded. Select it again.',
    tabs: 'Type of combatant',
    party: 'Party',
    monster: 'Monster',
    partyIntro: 'Enter the initiative each one rolled, roll for them, or ask them to roll from their own screen.',
    askEach: 'Let everyone roll',
    rollAll: 'Roll for all',
    playerLine: (initiative: string, current: number, max: number) => `Initiative ${initiative}, HP ${current} of ${max}`,
    initiativeOf: (name: string) => `${name}’s initiative`,
    rollInitiative: 'Roll initiative',
    rollInitiativeOf: (name: string) => `Roll initiative for ${name}`,
    missing: (count: number) => plural(count, { one: `${formatNumber(count)} character still needs initiative.`, other: `${formatNumber(count)} characters still need initiative.` }),
    allFighting: 'The whole party is already in combat.',
    noCharacters: 'This campaign has no characters yet.',
    search: 'Search for a creature',
    searchHint: 'Among yours and in the catalog. You can also enter it by hand, below.',
    yours: 'Yours:',
    moreOwn: (count: number) => `and ${formatNumber(count)} more: search for them by name.`,
    searching: 'Searching creatures…',
    noneFound: 'No creatures have that name.',
    ownType: (type: string) => `${type}, yours`,
    challengeOf: (challenge: string) => `CR ${challenge}`,
    name: 'Name',
    nameHint: 'Players see this name.',
    maxHp: 'Maximum HP',
    ac: 'AC',
    count: 'Quantity',
    countLabel: 'Number of creatures',
    initiativeBonus: 'Initiative bonus',
    bonusRange: 'Between −30 and 30.',
    initiative: 'Initiative',
    legendary: 'Legendary',
    legendaryLabel: 'Legendary actions per round',
    side: 'Which side it fights on',
    dmSide: 'The DM’s',
    summonOf: (name: string) => `Summoned by ${name}`,
    summonHint: (name: string) => `${name} will be able to open its stat block and roll its attacks. You keep track of its HP.`,
    follow: (name: string) => `Acts right after ${name}`,
    keep: 'Save it to your creatures',
    keepHint: 'To use it again and fill in its attacks later.',
    rollTheirs: 'Roll its initiative',
    rollTheirsGroup: 'Roll their initiative, one roll for all',
    hide: 'Hide from the party',
    statsHidden: 'Players only see whether it’s hurt, bloodied or down.',
    statsShown: 'Players will see the numbers.',
    addMore: 'Add and continue',
    adding: 'Adding…',
    add: 'Add',
    addAll: (count: number) => `Add all ${formatNumber(count)}`
  },

  settings: {
    subtitle: 'Settings and notes. Players don’t see this window.',
    ac: 'AC in this combat',
    legendary: 'Legendary actions per round',
    acHint: 'The AC only applies in this combat: the sheet doesn’t change.',
    hide: 'Hide from players',
    hideHint: 'It doesn’t appear in their combat list.',
    statsHint: 'They only see whether it’s hurt, bloodied or down.',
    notes: 'Private notes'
  },

  difficulty: {
    summary: (difficulty: string): Part[] => ['Difficulty: ', { tag: 'strong', text: difficulty }],
    noData: 'no data',
    uncounted: ', with creatures not counted',
    one: (xp: string, low: string, moderate: string, high: string) => `The creatures add up to ${xp} XP. For this character, the budget is ${low} for low, ${moderate} for moderate and ${high} for high.`,
    group: (count: number, xp: string, low: string, moderate: string, high: string) => `The creatures add up to ${xp} XP. For this party of ${count}, the budget is ${low} for low, ${moderate} for moderate and ${high} for high.`,
    over: (xp: string) => `It exceeds the high budget by ${xp}: it could be deadly.`,
    missing: (names: string) => `No challenge rating set: ${names}. You can set it from “Settings and notes”.`
  },

  templates: {
    title: (count: number) => `Encounter templates (${formatNumber(count)})`,
    intro: 'They keep the creatures at full HP and the way you prepared them. Characters are added when you start. Only you see the name.',
    saveCurrent: 'Save the creatures of this encounter',
    placeholder: 'Template name',
    save: 'Save template',
    rollCreatures: 'Roll the creatures’ initiative at the start',
    askPlayers: 'Ask each player for theirs',
    start: 'Start',
    delete: (name: string) => `Delete template ${name}`,
    confirmDelete: 'Delete this template?',
    startFailed: 'Could not start.',
    deleteFailed: 'Could not remove it.',
    empty: 'You haven’t saved any yet.'
  },

  summon: {
    subtitle: 'Your summoned creature',
    failed: 'Its stat block could not be loaded. Close this window and try again.',
    dmTracks: 'The DM keeps track of its HP and conditions.',
    loading: 'Loading stat block…'
  }
};
