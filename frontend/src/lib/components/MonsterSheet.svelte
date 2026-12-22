<script lang="ts">
  import RollText from './RollText.svelte';
  import type { Monster, Combatant } from '$lib/types';
  import { formatModifier, getAbilityModifier } from '$lib/types';
  import { dice, rollCheck } from '$lib/stores/dice.svelte';
  import { ABILITY_KEYS, ABILITY_NAMES, ABILITY_SHORT, skillLabel } from '$lib/utils/sheetLabels';
  
  interface Props {
    monster: Monster;
    // Sin combatiente (biblioteca) se muestran los valores base de la criatura.
    combatant?: Combatant | null;
  }

  let { monster, combatant = null }: Props = $props();
  let author = $derived(combatant?.name || monster.name);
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
  {#each list as { label, short, bonus }, index}{#if index}{' · '}{/if}{#if dice.campaignId}<button type="button" class="check" aria-label={`Tirar ${label} (${formatModifier(bonus)})`} onclick={() => rollCheck(label, bonus, { author, secret })}>🎲 {short} {formatModifier(bonus)}</button>{:else}{short} {formatModifier(bonus)}{/if}{:else}—{/each}
{/snippet}

<div class="space-y-4 text-neutral">
  <div>
    <h3 class="font-medieval text-xl font-bold">{monster.name}</h3>
    <p class="text-sm text-neutral/70">{monster.size} · {monster.type}{monster.subtype ? ` (${monster.subtype})` : ''} · {monster.alignment}</p>
    <p class="text-xs text-neutral/60 mt-1">Referencia: {monster.document__title || 'Open5e'} · Desafío {monster.challenge_rating}</p>
    {#if monster.catalogSource}<a class="link text-xs text-primary" href={`/sources#${monster.catalogSource.key}`}>{monster.catalogSource.edition} · Fuente y licencia</a>{/if}
  </div>
  {#if combatant}
  <div class="grid grid-cols-3 gap-2 text-center">
    <div class="rounded border border-info/30 bg-info/10 p-2"><p class="text-xs">CA actual</p><p class="font-bold text-lg">{combatant.armorClass}</p></div>
    <div class="rounded border border-success/30 bg-success/10 p-2"><p class="text-xs">HP actuales</p><p class="font-bold text-lg">{combatant.currentHp}/{combatant.maxHp}</p></div>
    <div class="rounded border border-primary/30 bg-primary/10 p-2"><p class="text-xs">Iniciativa</p><p class="font-bold text-lg">{combatant.initiative}</p></div>
  </div>
  {:else}
  <div class="grid grid-cols-2 gap-2 text-center">
    <div class="rounded border border-info/30 bg-info/10 p-2"><p class="text-xs">CA</p><p class="font-bold text-lg">{monster.armor_class}</p>{#if monster.armor_desc}<p class="text-xs">{monster.armor_desc}</p>{/if}</div>
    <div class="rounded border border-success/30 bg-success/10 p-2"><p class="text-xs">HP</p><p class="font-bold text-lg">{monster.hit_points}</p>{#if monster.hit_dice}<p class="text-xs">{monster.hit_dice}</p>{/if}</div>
  </div>
  {/if}
  <p class="text-sm">Velocidad: {Object.entries(monster.speed || {}).filter(([,value]) => typeof value === 'number').map(([key,value]) => `${speedLabels[key] || key} ${value} pies`).join(' · ') || '—'}</p>
  <div class="grid grid-cols-3 min-[380px]:grid-cols-6 gap-2">
    {#each ABILITY_KEYS as key}
      {@const bonus = getAbilityModifier(monster[key])}
      <svelte:element this={dice.campaignId ? 'button' : 'div'} {...(dice.campaignId ? { type: 'button', onclick: () => rollCheck(ABILITY_NAMES[key], bonus, { author, secret }), 'aria-label': `Tirar ${ABILITY_NAMES[key]} (${formatModifier(bonus)})` } : {})} class="ability rounded border border-primary/30 bg-primary/10 p-2 text-center"><p class="text-xs">{ABILITY_SHORT[key]}</p><p class="font-bold text-lg">{formatModifier(bonus)}</p><p class="text-xs">({monster[key]})</p></svelte:element>
    {/each}
  </div>
  <dl class="text-sm space-y-2">
    <div><dt class="font-bold inline">Salvaciones:</dt> <dd class="inline">{@render checks(saves)}</dd></div>
    {#if skills.length}<div><dt class="font-bold inline">Habilidades:</dt> <dd class="inline">{@render checks(skills)}</dd></div>{/if}
    {#if monster.damage_vulnerabilities}<div><dt class="font-bold inline">Vulnerabilidades:</dt> <dd class="inline">{monster.damage_vulnerabilities}</dd></div>{/if}
    {#if monster.damage_resistances}<div><dt class="font-bold inline">Resistencias:</dt> <dd class="inline">{monster.damage_resistances}</dd></div>{/if}
    {#if monster.damage_immunities}<div><dt class="font-bold inline">Inmunidades al daño:</dt> <dd class="inline">{monster.damage_immunities}</dd></div>{/if}
    {#if monster.condition_immunities}<div><dt class="font-bold inline">Inmunidades a condiciones:</dt> <dd class="inline">{monster.condition_immunities}</dd></div>{/if}
    <div><dt class="font-bold inline">Sentidos:</dt> <dd class="inline">{monster.senses || '—'}</dd></div>
    <div><dt class="font-bold inline">Idiomas:</dt> <dd class="inline">{monster.languages || '—'}</dd></div>
  </dl>
  {#each sections as section}
    {#if section.entries?.length}
      <section class="space-y-2">
        <h3 class="font-medieval text-lg border-b border-primary/30">{section.label}</h3>
        {#if section.label === 'Acciones legendarias' && monster.legendary_desc}<p class="text-sm whitespace-pre-line">{monster.legendary_desc}</p>{/if}
        {#each section.entries as action}
          <article class="rounded border border-primary/20 bg-primary/5 p-3"><h4 class="font-bold">{action.name}</h4><p class="text-sm whitespace-pre-line mt-1"><RollText text={action.desc} label={action.name} {author} {secret} /></p></article>
        {/each}
      </section>
    {/if}
  {/each}
  {#if monster.spell_list?.length}<p class="text-sm"><strong>Conjuros:</strong> {monster.spell_list.join(', ')}</p>{/if}
  {#if monster.desc}<p class="text-sm whitespace-pre-line">{monster.desc}</p>{/if}
</div>

<style>
  .check {
    padding: 0.05rem 0.35rem;
    border: 1px solid #8b4513;
    border-radius: 0.375rem;
    background: rgba(218, 165, 32, 0.25);
    font-weight: 700;
    white-space: nowrap;
  }
  .check:hover, button.ability:hover { background: rgba(218, 165, 32, 0.5); }
  .check:focus-visible, .ability:focus-visible { outline: 2px solid #654321; outline-offset: 1px; }
</style>
