<script lang="ts">
  import { m } from '$lib/i18n';
  import { validateArmorForm, type ArmorForm } from '$lib/utils/armorForm';
  import MagicItemFields from './MagicItemFields.svelte';
  interface Props {
    form: ArmorForm;
    disabled?: boolean;
    isShield?: boolean;
  }

  let { form = $bindable(), disabled = false, isShield = false }: Props = $props();
  let error = $derived(validateArmorForm(form));
</script>

<fieldset {disabled} class="panel space-y-3">
  <legend class="font-bold px-1">{isShield ? m.inventory.armorFields.shield : m.inventory.armorFields.armor}</legend>
  <label class="field">{isShield ? m.inventory.armorFields.shieldBonus : m.inventory.armorFields.base}
    <input type="number" min="0" max="99" step="1" bind:value={form.baseAC} class="input" />
  </label>
  <MagicItemFields bind:isMagical={form.isMagical} bind:requiresAttunement={form.requiresAttunement} bind:magicBonus={form.magicBonus} maxBonus={3} bonusLabel={m.inventory.armorFields.magicBonus} {disabled} />
  <p class="text-ink-soft">{m.inventory.magic.hint}</p>
  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
</fieldset>
