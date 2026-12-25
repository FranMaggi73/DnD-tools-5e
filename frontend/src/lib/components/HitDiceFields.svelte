<script lang="ts">
  import { m } from '$lib/i18n';
  import Rich from '$lib/i18n/Rich.svelte';
  import type { Character } from '$lib/types';
  import { hitDicePools } from '$lib/rules/classes';
  interface Props {
    character: Character;
    /** Cuántos dados de cada tamaño se van a gastar. */
    dice: Record<number, number>;
  }

  let { character, dice = $bindable() }: Props = $props();
  let pools = $derived(hitDicePools(character));
  // Con una sola clase, lo más común es gastar uno.
  $effect.pre(() => {
    if (!Object.keys(dice).length && pools.length === 1) dice = { [pools[0].size]: 1 };
  });
</script>

{#snippet each()}{#each pools as { size, max, left }, i}{i ? m.characters.state.and : ''}<Rich parts={m.characters.state.dieLeft(left, max, size)} />{/each}{/snippet}
<p><Rich parts={m.characters.state.diceLeft('')} mark={each} /></p>
<div class="grid grid-cols-2 gap-3">
  {#each pools as { size, left } (size)}
    <label class={['field', pools.length === 1 && 'col-span-2']}>{pools.length === 1 ? m.characters.state.spendDice : m.characters.state.spendDie(size)}<input type="number" inputmode="numeric" min="0" max={left} class="input" bind:value={() => Math.min(left, dice[size] ?? 0), (value) => (dice = { ...dice, [size]: value ?? 0 })} /></label>
  {/each}
</div>
