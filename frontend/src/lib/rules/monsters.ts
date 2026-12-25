import { m } from '$lib/i18n';
import { DAMAGE_TYPES, type DamageType } from './2024';
import { getAbilityModifier, type AbilityKey, type Monster, type MonsterAction } from '$lib/types';

/**
 * Bono de iniciativa de las criaturas de 2024 que suman algo más que su Destreza (SRD 5.2, vía Open5e).
 * El catálogo se importó sin ese dato; las demás criaturas usan el modificador de Destreza.
 */
const INITIATIVE_2024: Record<string, number> = {
  'aboleth': 7,
  'adult-black-dragon': 12,
  'adult-blue-dragon': 10,
  'adult-brass-dragon': 10,
  'adult-bronze-dragon': 10,
  'adult-copper-dragon': 11,
  'adult-gold-dragon': 14,
  'adult-green-dragon': 11,
  'adult-red-dragon': 12,
  'adult-silver-dragon': 10,
  'adult-white-dragon': 10,
  'ancient-black-dragon': 16,
  'ancient-blue-dragon': 14,
  'ancient-brass-dragon': 12,
  'ancient-bronze-dragon': 14,
  'ancient-copper-dragon': 15,
  'ancient-gold-dragon': 16,
  'ancient-green-dragon': 15,
  'ancient-red-dragon': 14,
  'ancient-silver-dragon': 14,
  'ancient-white-dragon': 12,
  'animated-armor': 2,
  'animated-flying-sword': 4,
  'animated-rug-of-smothering': 4,
  'archmage': 7,
  'assassin': 10,
  'balor': 14,
  'black-dragon-wyrmling': 4,
  'blue-dragon-wyrmling': 2,
  'bone-devil': 7,
  'brass-dragon-wyrmling': 2,
  'bronze-dragon-wyrmling': 2,
  'chain-devil': 5,
  'clay-golem': 3,
  'cloaker': 5,
  'cloud-giant': 4,
  'copper-dragon-wyrmling': 3,
  'darkmantle': 3,
  'dragon-turtle': 6,
  'erinyes': 7,
  'fire-giant': 3,
  'frost-giant': 2,
  'gargoyle': 2,
  'giant-ape': 5,
  'giant-elk': 6,
  'giant-shark': 3,
  'glabrezu': 6,
  'gladiator': 5,
  'gold-dragon-wyrmling': 4,
  'green-dragon-wyrmling': 3,
  'guard-captain': 4,
  'half-dragon': 5,
  'hezrou': 6,
  'hill-giant': 2,
  'hobgoblin-captain': 4,
  'hobgoblin-warrior': 3,
  'horned-devil': 7,
  'hydra': 4,
  'ice-devil': 7,
  'invisible-stalker': 7,
  'iron-golem': 9,
  'kraken': 14,
  'lich': 17,
  'mammoth': 2,
  'marilith': 10,
  'medusa': 6,
  'mimic': 3,
  'mummy-lord': 10,
  'nalfeshnee': 5,
  'night-hag': 5,
  'pirate': 5,
  'pirate-captain': 7,
  'pit-fiend': 14,
  'planetar': 10,
  'purple-worm': 3,
  'rakshasa': 8,
  'red-dragon-wyrmling': 2,
  'remorhaz': 5,
  'roc': 8,
  'roper': 5,
  'silver-dragon-wyrmling': 2,
  'solar': 20,
  'sphinx-of-lore': 10,
  'sphinx-of-valor': 12,
  'spy': 4,
  'stone-giant': 5,
  'stone-golem': 3,
  'storm-giant': 7,
  'tarrasque': 18,
  'treant': 3,
  'tyrannosaurus-rex': 3,
  'unicorn': 8,
  'vampire': 14,
  'vampire-familiar': 5,
  'warrior-veteran': 3,
  'werebear': 3,
  'wereboar': 2,
  'werewolf': 4,
  'white-dragon-wyrmling': 2,
  'wight': 4,
  'young-black-dragon': 5,
  'young-blue-dragon': 4,
  'young-brass-dragon': 3,
  'young-bronze-dragon': 3,
  'young-copper-dragon': 4,
  'young-gold-dragon': 6,
  'young-green-dragon': 4,
  'young-red-dragon': 4,
  'young-silver-dragon': 4,
  'young-white-dragon': 3
};

export function monsterInitiative(monster: Pick<Monster, 'slug' | 'dexterity' | 'initiative_bonus'>): number {
  if (Number.isInteger(monster.initiative_bonus)) return monster.initiative_bonus!;
  const known = monster.slug.startsWith('srd-2024_') ? INITIATIVE_2024[monster.slug.slice('srd-2024_'.length)] : undefined;
  return known ?? Math.floor((monster.dexterity - 10) / 2);
}

/** El bono de una salvación: el que dice su ficha o, si no lo dice, el de la característica. */
export function monsterSave(monster: Monster, ability: AbilityKey): number {
  const bonus = monster[`${ability}_save` as keyof Monster];
  return typeof bonus === 'number' ? bonus : getAbilityModifier(monster[ability]);
}

export interface Defenses { resistances: DamageType[]; vulnerabilities: DamageType[]; immunities: DamageType[] }

const PHYSICAL = ['bludgeoning', 'piercing', 'slashing'];
/** El catálogo está en inglés y las criaturas propias las escribe el DM en su idioma. Las palabras van sin acentos. */
const WORDS: Record<string, string> = {
  acido: 'acid', contundente: 'bludgeoning', frio: 'cold', fuego: 'fire', fuerza: 'force', relampago: 'lightning', electrico: 'lightning', electricidad: 'lightning', necrotico: 'necrotic',
  perforante: 'piercing', veneno: 'poison', psiquico: 'psychic', radiante: 'radiant', cortante: 'slashing', trueno: 'thunder',
  mientras: 'while', excepto: 'except', salvo: 'except', solo: 'only', magico: 'magic', magica: 'magic', plata: 'silver', plateada: 'silver', adamantina: 'adamantine', arma: 'weapon', ataque: 'attack',
  // Portugués: solo lo que no se escribe igual que en español.
  concussao: 'bludgeoning', gelido: 'cold', fogo: 'fire', igneo: 'fire', energia: 'force', energetico: 'force', forca: 'force', eletrico: 'lightning', eletricidade: 'lightning',
  perfurante: 'piercing', venenoso: 'poison', trovejante: 'thunder', trovao: 'thunder', enquanto: 'while', exceto: 'except', apenas: 'only', somente: 'only', prata: 'silver', prateada: 'silver'
};
/** El chino no separa las palabras, así que se buscan adentro del texto. */
const CHINESE: [RegExp, string][] = [
  [/强酸/g, 'acid'], [/钝击/g, 'bludgeoning'], [/寒铁/g, 'cold iron'], [/寒冷/g, 'cold'], [/火焰/g, 'fire'], [/力场/g, 'force'], [/闪电/g, 'lightning'], [/暗蚀|黯蚀/g, 'necrotic'],
  [/穿刺/g, 'piercing'], [/毒素/g, 'poison'], [/心灵/g, 'psychic'], [/光耀/g, 'radiant'], [/挥砍/g, 'slashing'], [/雷鸣/g, 'thunder'],
  [/当|期间/g, 'while'], [/除/g, 'except'], [/仅|只/g, 'only'], [/魔法/g, 'magic'], [/银/g, 'silver'], [/精金/g, 'adamantine'], [/武器/g, 'weapon'], [/攻击/g, 'attack'], [/；/g, ';']
];
const inEnglish = (text: string) => CHINESE.reduce((result, [pattern, word]) => result.replace(pattern, word === ';' ? word : ` ${word} `), text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/hierro frio|ferro frio/g, 'cold iron')
  .replace(/[a-z]+/g, (word) => WORDS[word] ?? WORDS[word.replace(/e?s$/, '')] ?? word);
/**
 * Tipos de daño del texto de una ficha. Lo que depende del arma («from nonmagical attacks») o de la
 * situación no se aplica solo: lo decide el DM con la ficha a la vista.
 */
function damageTypes(text = ''): DamageType[] {
  const found = inEnglish(text).split(';').flatMap((part) => {
    if (/\b(while|except|unless|only)\b/.test(part)) return [];
    const byWeapon = /magic|silver|adamantine|cold iron|attack|weapon|\bfrom\b/.test(part);
    // «cold iron» es un material, no daño de frío.
    const words: string[] = part.replace(/cold iron/g, '').match(/[a-z]+/g) || [];
    return DAMAGE_TYPES.filter((type) => words.includes(type) && !(byWeapon && PHYSICAL.includes(type)));
  });
  return DAMAGE_TYPES.filter((type) => found.includes(type));
}
export function monsterDefenses(monster: Pick<Monster, 'damage_resistances' | 'damage_vulnerabilities' | 'damage_immunities'>): Defenses {
  return {
    resistances: damageTypes(monster.damage_resistances),
    vulnerabilities: damageTypes(monster.damage_vulnerabilities),
    immunities: damageTypes(monster.damage_immunities),
  };
}

export const CHALLENGES = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, index) => String(index + 1))];
/** El valor de desafío como «1/4» o «5»; lo que no sea uno de los del juego queda vacío. */
export function challenge(value: unknown): string {
  const text = String(value ?? '').trim();
  const known = ({ '0.125': '1/8', '0.25': '1/4', '0.5': '1/2' } as Record<string, string>)[text] || text;
  return CHALLENGES.includes(known) ? known : '';
}
/** El texto de una acción con su coste, su uso y su forma adelante. El catálogo los trae en campos aparte. */
export function actionText({ desc, legendary_action_cost: cost, usage_limits: usage, limited_to_form: form }: Partial<MonsterAction>): string {
  const text = m.rules.creatures.actionNotes;
  const notes = [
    !!cost && cost > 1 && text.cost(cost),
    usage && (usage.type === 'PER_DAY' ? text.perDay(usage.param || 1) : text.recharge(String(usage.param || usage.type))),
    form && text.form(form)
  ].filter(Boolean);
  return [...notes, typeof desc === 'string' ? desc : ''].join('\n');
}
/** Acciones legendarias por ronda. Lo habitual son tres; algunas fichas dicen otra cantidad en el texto. */
export function monsterLegendary(monster: Pick<Monster, 'legendary_actions' | 'legendary_desc'>): number {
  if (!monster.legendary_actions?.length) return 0;
  const text = [monster.legendary_desc || '', ...monster.legendary_actions.map((action) => action.desc || '')].join(' ');
  const stated = Number(/can take (\d) legendary action/i.exec(text)?.[1]);
  return stated >= 1 && stated <= 10 ? stated : 3;
}
