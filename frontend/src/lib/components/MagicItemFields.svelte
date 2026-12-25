<script lang="ts">
  import { m } from '$lib/i18n';
  interface Props {
    isMagical?: boolean;
    requiresAttunement?: boolean;
    magicBonus?: number;
    maxBonus?: number;
    bonusLabel?: string;
    disabled?: boolean;
  }

  let {
    isMagical = $bindable(false),
    requiresAttunement = $bindable(false),
    magicBonus = $bindable(0),
    maxBonus = 5,
    bonusLabel = '',
    disabled = false
  }: Props = $props();
  function toggleMagic(event: Event) {
    isMagical = (event.currentTarget as HTMLInputElement).checked;
    if (!isMagical) { magicBonus = 0; requiresAttunement = false; }
  }
</script>

<div class="magic-options" role="group" aria-label={m.inventory.magic.label}>
  <label class="magic-check"><input type="checkbox" checked={isMagical} onchange={toggleMagic} {disabled} class="checkbox" /> {m.inventory.magic.magical}</label>
  <label class="magic-check"><input type="checkbox" bind:checked={requiresAttunement} aria-label={m.inventory.magic.needsAttunement} disabled={disabled || !isMagical} class="checkbox" /> {m.inventory.magic.attunement}</label>
  <label class="magic-bonus"><span aria-hidden="true">+</span><input type="number" min="0" max={maxBonus} step="1" bind:value={magicBonus} aria-label={bonusLabel || m.inventory.magic.bonus} disabled={disabled || !isMagical} class="input" /></label>
</div>

<style>
  .magic-options { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 1.25rem; }
  .magic-check { display: flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; cursor: pointer; }
  .magic-bonus { display: flex; align-items: center; gap: 0.375rem; font-weight: 700; }
  .magic-bonus .input { width: 4rem; text-align: center; }
</style>
