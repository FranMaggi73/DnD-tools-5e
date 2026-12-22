<script lang="ts">
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import { hpBarClass } from '$lib/utils/health';
  import ConditionBadge from './ConditionBadge.svelte';
  interface Props {
    canViewSheet?: boolean;
    fighter: PublicCombatant;
    current?: boolean;
    onViewSheet?: () => void;
  }

  let { canViewSheet = false, fighter, current = false, onViewSheet }: Props = $props();
</script>

<article id={`combatant-${fighter.id}`} class="card-parchment public-card p-3 space-y-2 text-neutral {current ? 'is-current' : ''}" aria-current={current ? 'true' : undefined}>
  <div class="flex items-start gap-2">
    <h3 class="font-medieval font-bold text-lg leading-tight flex-1 min-w-0 break-words">{fighter.name}</h3>
    {#if canViewSheet}<span class="badge badge-ornate shrink-0">Vos</span>{/if}
  </div>
  {#if current}<p class="text-sm font-bold">⚔️ Turno actual</p>{/if}
  <p class="text-sm">Iniciativa <strong>{fighter.initiative}</strong>{#if fighter.armorClass !== null}{' · CA '}<strong>{fighter.armorClass}</strong>{/if}</p>
  {#if fighter.currentHp !== null && fighter.maxHp !== null}
    <div>
      <div class="flex justify-between text-sm mb-1"><span>Vida</span><strong>{fighter.currentHp}/{fighter.maxHp}</strong></div>
      <progress class="progress {hpBarClass(fighter.currentHp, fighter.maxHp)} w-full h-2.5 block" aria-label={`Vida de ${fighter.name}`} value={fighter.currentHp} max={fighter.maxHp}></progress>
    </div>
  {:else}<p class="text-sm">Estadísticas reservadas por el DM</p>{/if}
  {#if fighter.conditions.length}<div class="flex flex-wrap gap-1">{#each fighter.conditions as condition}<ConditionBadge {condition} />{/each}</div>{/if}
  {#if canViewSheet}<button
      type="button"
      class="btn btn-sm btn-outline w-full"
      aria-label={`Ver ficha de ${fighter.name}`}
      onclick={() => onViewSheet?.()}>📋 Ver ficha y tirar</button
    >{/if}
</article>

<style>
  .public-card { scroll-margin-top: 11rem; }
  .is-current { box-shadow: 0 0 0 4px #daa520; }
</style>
