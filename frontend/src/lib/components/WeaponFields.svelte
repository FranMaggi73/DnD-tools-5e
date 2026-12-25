<script lang="ts">
  import { m } from '$lib/i18n';
  import { DAMAGE_TYPES } from '$lib/rules/2024';
  import { DAMAGE_LABELS, WEAPON_DICE, validateWeaponForm, type WeaponForm } from '$lib/utils/weaponForm';
  import MagicItemFields from './MagicItemFields.svelte';
  interface Props {
    form: WeaponForm;
    disabled?: boolean;
  }

  let { form = $bindable(), disabled = false }: Props = $props();
  let error = $derived(validateWeaponForm(form));
  const total = (dice: string) => `${dice}${form.magicBonus > 0 ? ` + ${form.magicBonus}` : ''} ${DAMAGE_LABELS[form.damageType].toLowerCase()}`;
</script>

<fieldset {disabled} class="panel space-y-3">
  <legend class="font-bold px-1">{m.inventory.weaponFields.title}</legend>
  <label class="field">{m.inventory.weaponFields.handling}
    <select bind:value={form.handling} class="select">
      <option value="one-handed">{m.inventory.weaponFields.oneHanded}</option>
      <option value="two-handed">{m.inventory.weaponFields.twoHanded}</option>
      <option value="versatile">{m.inventory.weaponFields.versatile}</option>
    </select>
  </label>
  <p class="font-bold">{form.handling === 'two-handed' ? m.inventory.weaponFields.twoHandedDamage : m.inventory.weaponFields.oneHandedDamage}</p>
  <label class="field">{m.inventory.weaponFields.mode}
    <select bind:value={form.damageMode} class="select"><option value="dice">{m.inventory.weaponFields.dice}</option><option value="fixed">{m.inventory.weaponFields.fixed}</option></select>
  </label>
  {#if form.damageMode === 'fixed'}
    <label class="field">{m.inventory.weaponFields.fixed} <input type="number" min="0" max="999" step="1" bind:value={form.fixedDamage} class="input" /></label>
  {:else}
  <div class="grid grid-cols-2 gap-3">
    <label class="field">{m.inventory.weaponFields.diceCount}
      <input type="number" min="1" max="100" step="1" bind:value={form.diceCount} class="input" />
    </label>
    <label class="field">{m.inventory.weaponFields.die}
      <select bind:value={form.dieSize} class="select">{#each WEAPON_DICE as die}<option value={die}>d{die}</option>{/each}</select>
    </label>
  </div>
  {/if}
  {#if form.handling === 'versatile'}
    <p class="font-bold">{m.inventory.weaponFields.twoHandedDamage}</p>
    <div class="grid grid-cols-2 gap-3">
      <label class="field">{m.inventory.weaponFields.diceCount}
        <input aria-label={m.inventory.weaponFields.twoHandedCount} type="number" min="1" max="100" step="1" bind:value={form.twoHandedDiceCount} class="input" />
      </label>
      <label class="field">{m.inventory.weaponFields.die}
        <select aria-label={m.inventory.weaponFields.twoHandedDie} bind:value={form.twoHandedDieSize} class="select">{#each WEAPON_DICE as die}<option value={die}>d{die}</option>{/each}</select>
      </label>
    </div>
  {/if}
  <label class="field">{m.inventory.weaponFields.damageType}
    <select bind:value={form.damageType} class="select">{#each DAMAGE_TYPES as type}<option value={type}>{DAMAGE_LABELS[type]}</option>{/each}</select>
  </label>
  <MagicItemFields bind:isMagical={form.isMagical} bind:requiresAttunement={form.requiresAttunement} bind:magicBonus={form.magicBonus} maxBonus={5} {disabled} />
  <p class="text-ink-soft">{m.inventory.magic.hint}</p>
  {#if error}<p class="field-error" role="alert">{error}</p>{:else}
    <div class="font-bold space-y-1">
      <p>{(form.handling === 'two-handed' ? m.inventory.weaponFields.twoHandedTotal : m.inventory.weaponFields.oneHandedTotal)(total(form.damageMode === 'fixed' ? String(form.fixedDamage) : `${form.diceCount}d${form.dieSize}`))}</p>
      {#if form.handling === 'versatile'}<p>{m.inventory.weaponFields.twoHandedTotal(total(`${form.twoHandedDiceCount}d${form.twoHandedDieSize}`))}</p>{/if}
    </div>
  {/if}
</fieldset>
