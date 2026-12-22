<script lang="ts">
  import { DAMAGE_TYPES } from '$lib/rules/2024';
  import { DAMAGE_LABELS, WEAPON_DICE, validateWeaponForm, type WeaponForm } from '$lib/utils/weaponForm';
  import MagicItemFields from './MagicItemFields.svelte';
  interface Props {
    form: WeaponForm;
    disabled?: boolean;
  }

  let { form = $bindable(), disabled = false }: Props = $props();
  let error = $derived(validateWeaponForm(form));
</script>

<fieldset {disabled} class="panel space-y-3">
  <legend class="font-bold px-1">Datos del arma</legend>
  <label class="field">Uso del arma
    <select bind:value={form.handling} class="select">
      <option value="one-handed">Una mano</option>
      <option value="two-handed">Dos manos</option>
      <option value="versatile">Versátil (una o dos manos)</option>
    </select>
  </label>
  <p class="font-bold">Daño a {form.handling === 'two-handed' ? 'dos manos' : 'una mano'}</p>
  <label class="field">Modo de daño
    <select bind:value={form.damageMode} class="select"><option value="dice">Dados</option><option value="fixed">Daño fijo</option></select>
  </label>
  {#if form.damageMode === 'fixed'}
    <label class="field">Daño fijo <input type="number" min="0" max="999" step="1" bind:value={form.fixedDamage} class="input" /></label>
  {:else}
  <div class="grid grid-cols-2 gap-3">
    <label class="field">Cantidad de dados
      <input type="number" min="1" max="100" step="1" bind:value={form.diceCount} class="input" />
    </label>
    <label class="field">Dado de daño
      <select bind:value={form.dieSize} class="select">{#each WEAPON_DICE as die}<option value={die}>d{die}</option>{/each}</select>
    </label>
  </div>
  {/if}
  {#if form.handling === 'versatile'}
    <p class="font-bold">Daño a dos manos</p>
    <div class="grid grid-cols-2 gap-3">
      <label class="field">Cantidad de dados
        <input aria-label="Cantidad de dados a dos manos" type="number" min="1" max="100" step="1" bind:value={form.twoHandedDiceCount} class="input" />
      </label>
      <label class="field">Dado de daño
        <select aria-label="Dado de daño a dos manos" bind:value={form.twoHandedDieSize} class="select">{#each WEAPON_DICE as die}<option value={die}>d{die}</option>{/each}</select>
      </label>
    </div>
  {/if}
  <label class="field">Tipo de daño
    <select bind:value={form.damageType} class="select">{#each DAMAGE_TYPES as type}<option value={type}>{DAMAGE_LABELS[type]}</option>{/each}</select>
  </label>
  <MagicItemFields bind:isMagical={form.isMagical} bind:requiresAttunement={form.requiresAttunement} bind:magicBonus={form.magicBonus} maxBonus={5} {disabled} />
  <p class="text-ink-soft">Al desmarcar «Mágica» se borran el bono y la sintonización.</p>
  {#if error}<p class="field-error" role="alert">{error}</p>{:else}
    <div class="font-bold space-y-1">
      <p>{form.handling === 'two-handed' ? 'Dos manos' : 'Una mano'}: {form.damageMode === 'fixed' ? form.fixedDamage : `${form.diceCount}d${form.dieSize}`}{form.magicBonus> 0 ? ` + ${form.magicBonus}` : ''} {DAMAGE_LABELS[form.damageType].toLowerCase()}</p>
      {#if form.handling === 'versatile'}<p>Dos manos: {form.twoHandedDiceCount}d{form.twoHandedDieSize}{form.magicBonus> 0 ? ` + ${form.magicBonus}` : ''} {DAMAGE_LABELS[form.damageType].toLowerCase()}</p>{/if}
    </div>
  {/if}
</fieldset>
