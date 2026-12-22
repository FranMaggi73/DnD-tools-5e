<script lang="ts">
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
  <legend class="font-bold px-1">{isShield ? 'Datos del escudo' : 'Datos de la armadura'}</legend>
  <label class="field">{isShield ? 'CA que suma, sin el bono mágico' : 'CA base, sin el bono mágico'}
    <input type="number" min="0" max="99" step="1" bind:value={form.baseAC} class="input" />
  </label>
  <MagicItemFields bind:isMagical={form.isMagical} bind:requiresAttunement={form.requiresAttunement} bind:magicBonus={form.magicBonus} maxBonus={3} bonusLabel="Bono mágico de CA" {disabled} />
  <p class="text-ink-soft">Al desmarcar «Mágica» se borran el bono y la sintonización.</p>
  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
</fieldset>
