<script lang="ts">
  import RollText from './RollText.svelte';
  import { CREATURE_SIZES, CREATURE_TYPES, isOwn } from '$lib/rules/creatures';
  import type { Monster, Combatant } from '$lib/types';
  import { formatModifier, getAbilityModifier } from '$lib/types';
  import { dice, rollCheck } from '$lib/stores/dice.svelte';
  import { ABILITY_KEYS, ABILITY_NAMES, ABILITY_SHORT, skillLabel } from '$lib/utils/sheetLabels';
  
  interface Props {
    monster: Monster;
    // Sin combatiente (biblioteca) se muestran los valores base de la criatura.
    combatant?: (Pick<Combatant, 'name' | 'currentHp' | 'maxHp' | 'armorClass' | 'initiative'> & Partial<Combatant>) | null;
    author?: string;
    large?: boolean;
  }

  let { monster, combatant = null, author: signature = '', large = false }: Props = $props();
  // Las del catálogo están en inglés de punta a punta; las propias, en castellano.
  let own = $derived(isOwn(monster.slug));
  let traits = $derived([own ? CREATURE_SIZES[monster.size] || monster.size : monster.size, `${own ? CREATURE_TYPES[monster.type] || monster.type : monster.type}${monster.subtype ? ` (${monster.subtype})` : ''}`, monster.alignment].filter(Boolean).join(' · '));
  let author = $derived(combatant?.name || signature || monster.name);
  let secret = $derived(!!combatant?.hidden);
  // Las habilidades del catálogo vienen en minúscula y con guion bajo: «sleight_of_hand».
  const skillName = (name: string) => skillLabel(name.replace(/_/g, ' ').replace(/\b(?!of\b)[a-z]/g, letter => letter.toUpperCase()));
  const speedLabels: Record<string,string> = {walk:'Caminar',fly:'Volar',swim:'Nadar',burrow:'Excavar',climb:'Trepar'};
  let saves = $derived(ABILITY_KEYS.flatMap(key => {
    const bonus = monster[`${key}_save` as keyof Monster];
    return typeof bonus === 'number' ? [{ label: `Salvación de ${ABILITY_NAMES[key]}`, short: ABILITY_SHORT[key], bonus }] : [];
  }));
  let skills = $derived(Object.entries(monster.skills || {}).map(([name, bonus]) => ({ label: skillName(name), short: skillName(name), bonus: Number(bonus) })));
  let sections = $derived([
    {label:'Rasgos',entries:monster.special_abilities}, {label:'Acciones',entries:monster.actions},
    {label:'Acciones adicionales',entries:monster.bonus_actions}, {label:'Reacciones',entries:monster.reactions},
    {label:'Acciones legendarias',entries:monster.legendary_actions}
  ]);
</script>

{#snippet checks(list: { label: string; short: string; bonus: number }[])}
  {#each list as { label, short, bonus }, index}{#if index}{' '}{/if}{#if dice.campaignId}<button type="button" class="check" aria-label={`Tirar ${label} (${formatModifier(bonus)})`} onclick={() => rollCheck(label, bonus, { author, secret })}>{short} {formatModifier(bonus)}</button>{:else}{short} {formatModifier(bonus)}{#if index < list.length - 1},{/if}{/if}{:else}—{/each}
{/snippet}

<div class={['space-y-4', large && 'large']}>
  <div>
    <h3 class="text-xl">{monster.name}</h3>
    <p>{traits}</p>
    <p class="text-ink-soft">{monster.challenge_rating ? `Desafío ${monster.challenge_rating}` : 'Sin desafío cargado'}. {#if monster.catalogSource}<a class="link" href={`/sources#${monster.catalogSource.key}`}>{monster.document__title || 'Open5e'}, {monster.catalogSource.edition}</a>{:else}{monster.document__title || 'Open5e'}{/if}</p>
  </div>
  <div class="figures">
    {#if combatant}
      <div><small>Vida actual</small><strong>{combatant.currentHp}/{combatant.maxHp}</strong></div>
      <div><small>CA actual</small><strong>{combatant.armorClass}</strong></div>
      <div><small>Iniciativa</small><strong>{combatant.initiative}</strong></div>
      {#if combatant.temporaryHp}<div><small>Vida temporal</small><strong>{combatant.temporaryHp}</strong></div>{/if}
    {:else}
      <div><small>Vida</small><strong>{monster.hit_points}</strong>{#if monster.hit_dice}<small>{monster.hit_dice}</small>{/if}</div>
      <div><small>CA</small><strong>{monster.armor_class}</strong>{#if monster.armor_desc}<small>{monster.armor_desc}</small>{/if}</div>
    {/if}
  </div>
  <p><strong>Velocidad:</strong> {Object.entries(monster.speed || {}).filter(([,value]) => typeof value === 'number').map(([key,value]) => `${speedLabels[key] || key} ${value} pies`).join(' · ') || '—'}</p>
  <div class="abilities">
    {#each ABILITY_KEYS as key}
      {@const bonus = getAbilityModifier(monster[key])}
      <svelte:element this={dice.campaignId ? 'button' : 'div'} {...(dice.campaignId ? { type: 'button', onclick: () => rollCheck(ABILITY_NAMES[key], bonus, { author, secret }), 'aria-label': `Tirar ${ABILITY_NAMES[key]} (${formatModifier(bonus)})` } : {})} class="ability"><small>{ABILITY_SHORT[key]}</small><strong>{formatModifier(bonus)}</strong><small>{monster[key]}</small></svelte:element>
    {/each}
  </div>
  <dl class="space-y-1.5">
    <div><dt class="font-bold inline">Salvaciones:</dt> <dd class="inline">{@render checks(saves)}</dd></div>
    {#if skills.length}<div><dt class="font-bold inline">Habilidades:</dt> <dd class="inline">{@render checks(skills)}</dd></div>{/if}
    {#each [['Vulnerabilidades', monster.damage_vulnerabilities], ['Resistencias', monster.damage_resistances], ['Inmunidades al daño', monster.damage_immunities], ['Inmunidades a condiciones', monster.condition_immunities]] as [label, value]}
      {#if value}<div><dt class="font-bold inline">{label}:</dt> <dd class="inline">{value}</dd></div>{/if}
    {/each}
    <div><dt class="font-bold inline">Sentidos:</dt> <dd class="inline">{monster.senses || '—'}</dd></div>
    <div><dt class="font-bold inline">Idiomas:</dt> <dd class="inline">{monster.languages || '—'}</dd></div>
  </dl>
  {#each sections as section}
    {#if section.entries?.length}
      <section>
        <h3 class="group-title">{section.label}</h3>
        {#if section.label === 'Acciones legendarias' && monster.legendary_desc}<p class="mb-2 whitespace-pre-line">{monster.legendary_desc}</p>{/if}
        {#each section.entries as action}
          <article class="border-t border-ink/20 py-2.5"><h4>{action.name}</h4><p class="whitespace-pre-line leading-relaxed"><RollText text={action.desc} label={action.name} {author} {secret} {large} /></p></article>
        {/each}
      </section>
    {/if}
  {/each}
  {#if monster.spell_list?.length}<p><strong>Conjuros:</strong> {monster.spell_list.join(', ')}</p>{/if}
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
