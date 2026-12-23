<script lang="ts">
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

<p>Dados de golpe: quedan {#each pools as { size, max, left }, i}{i ? ' y ' : ''}<strong>{left} de {max}</strong> d{size}{/each}.</p>
<div class="grid grid-cols-2 gap-3">
  {#each pools as { size, left } (size)}
    <label class={['field', pools.length === 1 && 'col-span-2']}>{pools.length === 1 ? 'Dados a gastar en un descanso corto' : `d${size} a gastar`}<input type="number" inputmode="numeric" min="0" max={left} class="input" bind:value={() => Math.min(left, dice[size] ?? 0), (value) => (dice = { ...dice, [size]: value ?? 0 })} /></label>
  {/each}
</div>
