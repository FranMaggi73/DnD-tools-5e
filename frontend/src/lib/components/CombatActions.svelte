<script lang="ts">
  import { untrack } from 'svelte';
  import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import { dice } from '$lib/stores/dice.svelte';
  import type { Combatant } from '$lib/types';
  import CombatActionCard from './CombatActionCard.svelte';
  let { campaignId }: { campaignId: string } = $props();

  // En cualquier página de la campaña: si quien dirige está leyendo una ficha, el ataque de un jugador se resuelve igual.
  let master = $derived(dice.campaignId === campaignId && dice.isDM);
  $effect(() => { if (master) return combatActions.watch(campaignId); });
  let first = $derived(combatActions.waiting[0]);
  let encounterId = $derived(first?.encounterId ?? '');
  let fighters = $state.raw<Combatant[] | null>(null);
  // La misma consulta que la Mesa: si está abierta, no se lee dos veces.
  $effect(() => {
    if (!encounterId) return;
    const stop = onSnapshot(query(collection(db, 'combatants'), where('encounterId', '==', encounterId), orderBy('initiative', 'desc')), (rows) => { fighters = rows.docs.map((entry) => fromDoc<Combatant>(entry)); }, (cause) => (combatActions.error = cause));
    return () => { stop(); fighters = null; };
  });
  $effect(() => { if (fighters) combatActions.resolve(fighters); });
  // Si vuelve a atacar, su fallo anterior ya no espera nada: taparía el ataque nuevo.
  let past = $derived(combatActions.waiting.find((entry) => entry.outcome === 'miss' && !entry.damage && combatActions.waiting.some(({ fighterId, createdAt }) => fighterId === entry.fighterId && createdAt > entry.createdAt)));
  $effect(() => { const entry = past; if (master && entry) untrack(() => combatActions.remove(entry).catch((cause) => (combatActions.error = cause))); });
</script>

{#if master && first && fighters}{#key `${first.id}:${first.createdAt}`}<CombatActionCard action={first} {fighters} left={combatActions.waiting.length - 1} />{/key}{/if}
