<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName, translated } from '$lib/api/catalogText';
  import EnglishOnly from './EnglishOnly.svelte';
  import RollText from './RollText.svelte';
  import { ACTION_LISTS, CREATURE_SIZES, CREATURE_TYPES, SPEEDS, type ActionList } from '$lib/rules/creatures';
  import { actionText } from '$lib/rules/monsters';
  import type { Monster, Combatant } from '$lib/types';
  import { formatModifier, getAbilityModifier } from '$lib/types';
  import { rollLabel, type RollWhat } from '$lib/rules/rollLabel';
  import { dice, rollCheck } from '$lib/stores/dice.svelte';
  import { ABILITY_KEYS, ABILITY_NAMES, ABILITY_SHORT, skillLabel } from '$lib/utils/sheetLabels';
  
  interface Props {
    monster: Monster;
    // Sin combatiente (biblioteca) se muestran los valores base de la criatura.
    combatant?: (Pick<Combatant, 'name' | 'currentHp' | 'maxHp' | 'armorClass' | 'initiative'> & Partial<Combatant>) | null;
    author?: string;
    large?: boolean;
  }

  let { monster: original, combatant = null, author: signature = '', large = false }: Props = $props();
  /** La que se lee. Lo que se manda a la mesa sale de `original`: se guarda en inglés. */
  let monster = $derived(translated('monsters', original));
  let traits = $derived([CREATURE_SIZES[monster.size] || monster.size, `${CREATURE_TYPES[monster.type] || monster.type}${monster.subtype ? ` (${monster.subtype})` : ''}`, monster.alignment].filter(Boolean).join(' · '));
  let author = $derived(combatant?.name || signature || original.name);
  let secret = $derived(!!combatant?.hidden);
  // Las habilidades del catálogo vienen en minúscula y con guion bajo: «sleight_of_hand».
  const skillKey = (name: string) => name.replace(/_/g, ' ').replace(/\b(?!of\b)[a-z]/g, letter => letter.toUpperCase());
  let speedLabels: Record<string, string> = $derived({ ...SPEEDS });
  let saves = $derived(ABILITY_KEYS.flatMap(key => {
    const bonus = monster[`${key}_save` as keyof Monster];
    return typeof bonus === 'number' ? [{ what: { kind: 'save' as const, key }, short: ABILITY_SHORT[key], bonus }] : [];
  }));
  let skills = $derived(Object.entries(monster.skills || {}).map(([name, bonus]) => ({ what: { kind: 'skill' as const, key: skillKey(name) }, short: skillLabel(skillKey(name)), bonus: Number(bonus) })));
  let sections = $derived((Object.keys(ACTION_LISTS) as ActionList[]).map((key) => ({ key, label: ACTION_LISTS[key], entries: monster[key] })));
</script>

{#snippet checks(list: { what: RollWhat; short: string; bonus: number }[])}
  {#each list as { what, short, bonus }, index}{#if index}{' '}{/if}{#if dice.campaignId}<button type="button" class="check" aria-label={m.library.sheet.roll(rollLabel(what), formatModifier(bonus))} onclick={() => rollCheck(what, bonus, { author, secret })}>{short} {formatModifier(bonus)}</button>{:else}{short} {formatModifier(bonus)}{#if index < list.length - 1},{/if}{/if}{:else}—{/each}
{/snippet}

<div class={['space-y-4', large && 'large']}>
  <div>
    <h3 class="text-xl">{monster.name}</h3>
    <p>{traits}</p>
    <p class="text-ink-soft">{monster.challenge_rating ? m.library.sheet.challenge(monster.challenge_rating) : m.library.sheet.noChallenge}{m.library.sentence}{#if monster.catalogSource}<a class="link" href={`/sources#${monster.catalogSource.key}`}>{monster.document__title || 'Open5e'}, {monster.catalogSource.edition}</a>{:else}{monster.document__title || 'Open5e'}{/if}</p>
    <EnglishOnly kind="monsters" entryKey={original.slug} />
  </div>
  <div class="figures">
    {#if combatant}
      <div><small>{m.library.sheet.currentHp}</small><strong>{combatant.currentHp}/{combatant.maxHp}</strong></div>
      <div><small>{m.library.sheet.currentAc}</small><strong>{combatant.armorClass}</strong></div>
      <div><small>{m.library.sheet.initiative}</small><strong>{combatant.initiative}</strong></div>
      {#if combatant.temporaryHp}<div><small>{m.library.sheet.temporaryHp}</small><strong>{combatant.temporaryHp}</strong></div>{/if}
    {:else}
      <div><small>{m.library.sheet.hp}</small><strong>{monster.hit_points}</strong>{#if monster.hit_dice}<small>{monster.hit_dice}</small>{/if}</div>
      <div><small>{m.library.sheet.ac}</small><strong>{monster.armor_class}</strong>{#if monster.armor_desc}<small>{monster.armor_desc}</small>{/if}</div>
    {/if}
  </div>
  <p><strong>{m.library.sheet.speed}</strong> {Object.entries(monster.speed || {}).filter(([,value]) => typeof value === 'number').map(([key,value]) => m.library.sheet.speedFeet(speedLabels[key] || key, value as number)).join(' · ') || '—'}</p>
  <div class="abilities">
    {#each ABILITY_KEYS as key}
      {@const bonus = getAbilityModifier(monster[key])}
      <svelte:element this={dice.campaignId ? 'button' : 'div'} {...(dice.campaignId ? { type: 'button', onclick: () => rollCheck({ kind: 'score', key }, bonus, { author, secret }), 'aria-label': m.library.sheet.roll(ABILITY_NAMES[key], formatModifier(bonus)) } : {})} class="ability"><small>{ABILITY_SHORT[key]}</small><strong>{formatModifier(bonus)}</strong><small>{monster[key]}</small></svelte:element>
    {/each}
  </div>
  <dl class="space-y-1.5">
    <div><dt class="font-bold inline">{m.library.sheet.saves}</dt> <dd class="inline">{@render checks(saves)}</dd></div>
    {#if skills.length}<div><dt class="font-bold inline">{m.library.sheet.skills}</dt> <dd class="inline">{@render checks(skills)}</dd></div>{/if}
    {#each [[m.library.sheet.vulnerabilities, monster.damage_vulnerabilities], [m.library.sheet.resistances, monster.damage_resistances], [m.library.sheet.damageImmunities, monster.damage_immunities], [m.library.sheet.conditionImmunities, monster.condition_immunities]] as [label, value]}
      {#if value}<div><dt class="font-bold inline">{label}</dt> <dd class="inline">{value}</dd></div>{/if}
    {/each}
    <div><dt class="font-bold inline">{m.library.sheet.senses}</dt> <dd class="inline">{monster.senses || '—'}</dd></div>
    <div><dt class="font-bold inline">{m.library.sheet.languages}</dt> <dd class="inline">{monster.languages || '—'}</dd></div>
  </dl>
  {#each sections as section}
    {#if section.entries?.length}
      <section>
        <h3 class="group-title">{section.label}</h3>
        {#if section.key === 'legendary_actions' && monster.legendary_desc}<p class="mb-2 whitespace-pre-line">{monster.legendary_desc}</p>{/if}
        {#each section.entries as action, index}
          <article class="border-t border-ink/20 py-2.5"><h4>{action.name}</h4><p class="whitespace-pre-line leading-relaxed"><RollText text={actionText(action)} label={original[section.key]?.[index].name} shown={action.name} {author} {secret} {large} /></p></article>
        {/each}
      </section>
    {/if}
  {/each}
  {#if monster.spell_list?.length}<p><strong>{m.library.sheet.spells}</strong> {monster.spell_list.join(', ')}</p>{/if}
  {#if monster.desc}<p class="whitespace-pre-line">{monster.desc}</p>{/if}
</div>

<style>
  .check { padding: 0.1875rem 0.5rem; margin-block: 0.125rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); font-weight: 700; white-space: nowrap; }
  .large .check { min-height: 2.75rem; }
  .abilities { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.375rem; }
  .ability { padding: 0.375rem 0.25rem; text-align: center; line-height: 1.2; }
  button.ability { border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); }
  .ability strong { display: block; font-size: 1.25rem; }
  .ability small { color: var(--ink-soft); font-size: 0.9375rem; }
  .check:hover, button.ability:hover { background: var(--gold); }
  .check:focus-visible, .ability:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
</style>
