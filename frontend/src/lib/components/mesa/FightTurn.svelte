<script lang="ts">
  import { tick } from 'svelte';
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import TurnBar from '$lib/components/TurnBar.svelte';
  import type { Combatant } from '$lib/types';
  import type { Fight } from './fight.svelte';

  // De quién es el turno. Queda fijo arriba mientras se recorre lo demás.
  let { fight, slim = false }: { fight: Fight; /** Con un mapa abajo. */ slim?: boolean } = $props();

  // Al cambiar el turno, la tarjeta activa queda a la vista. No se mueve al abrir la pantalla.
  let shown = '';
  $effect(() => {
    const id = fight.turnId;
    if (!id) return;
    const moved = shown && shown !== id;
    shown = id;
    if (!moved) return;
    tick().then(() => {
      const card = document.getElementById(`combatant-${id}`);
      // Al costado del mapa se desplaza la columna, y no la página.
      if (!card?.offsetParent) return;
      const { top, bottom } = card.getBoundingClientRect();
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const column = card.closest('[data-turns]');
      const box = column && getComputedStyle(column).overflowY === 'auto' ? column.getBoundingClientRect() : null;
      if (box) { if (top < box.top || bottom > box.bottom) column!.scrollBy({ top: top - box.top - 12, behavior: calm ? 'auto' : 'smooth' }); }
      else if (top < 150 || bottom > innerHeight - 80) card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    });
  });
</script>

{#if fight.count}
  <TurnBar
    round={fight.round}
    current={fight.current ? fighterName(fight.current) : ''}
    next={fight.next ? fighterName(fight.next) : ''}
    mine={fight.myTurn}
    summoned={fight.summonTurn}
    mineNext={!fight.isDM && !!fight.mine && fight.next?.characterId === fight.mine.id}
    turnKey={`${fight.round}-${fight.turnId}`}
    note={fight.isDM && (fight.current as Combatant | null)?.hidden ? m.combat.hiddenTurn : ''}
    canAdvance={fight.isDM}
    busy={fight.busy}
    onNext={fight.nextTurn}
    {slim}
  />
{/if}
