<script lang="ts">
  import { getCreature } from '$lib/api/creatures';
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import type { Monster } from '$lib/types';
  import Dialog from './Dialog.svelte';
  import MonsterSheet from './MonsterSheet.svelte';
  interface Props {
    fighter: PublicCombatant;
    onClose: () => void;
  }

  // La ficha de una invocación, para quien la trajo: ve sus números y tira sus ataques.
  let { fighter, onClose }: Props = $props();
  let monster = $state.raw<Monster | null>(null);
  let error = $state('');
  let slug = $derived(fighter.monsterSlug || '');
  $effect(() => {
    const wanted = slug;
    monster = null;
    error = '';
    getCreature(wanted).then((found) => { if (wanted === slug) monster = found; }, () => { if (wanted === slug) error = 'No se pudo cargar su ficha. Cerrá esta ventana y volvé a intentar.'; });
  });
  /** Si el DM reservó su vida y su CA, quedan las de la ficha de referencia. */
  let numbers = $derived(fighter.currentHp === null || fighter.maxHp === null || fighter.armorClass === null ? null
    : { name: fighter.name, currentHp: fighter.currentHp, maxHp: fighter.maxHp, armorClass: fighter.armorClass, initiative: fighter.initiative });
</script>

<Dialog title={fighter.name} subtitle="Tu invocación" size="lg" layer={60} closeOnBackdrop {onClose}>
  {#if error}<p class="notice" role="alert">{error}</p>
  {:else if monster}<MonsterSheet {monster} combatant={numbers} author={fighter.name} large /><p class="mt-4 text-ink-soft">Su vida y sus condiciones las lleva el DM.</p>
  {:else}<p class="flex items-center justify-center gap-2 py-6" role="status"><span class="loading loading-spinner loading-sm"></span> Cargando la ficha…</p>{/if}
</Dialog>
