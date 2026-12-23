<!-- frontend/src/lib/components/EditItemModal.svelte -->
<script lang="ts">
  import type { InventoryItem } from '$lib/api/inventory';
  import { formatGold } from '$lib/utils/itemLabels';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  import WeaponFields from './WeaponFields.svelte';
  import ArmorFields from './ArmorFields.svelte';
  import type { AbilityKey } from '$lib/types';
  import { ABILITY_KEYS, ABILITY_NAMES } from '$lib/utils/sheetLabels';
  import { armorFormFromData, armorDataFromForm, validateArmorForm } from '$lib/utils/armorForm';
  import { weaponFormFromData, weaponDataFromForm, validateWeaponForm } from '$lib/utils/weaponForm';
  import { 
    validateItemName, 
    validateItemQuantity, 
    validateItemValue, 
    validateItemDescription,
    type ValidationResult
  } from '$lib/utils/validation';

  interface Props {
    isOpen?: boolean;
    item?: InventoryItem | null;
    isOwner?: boolean;
    busy?: boolean;
    error?: string;
    onUpdate?: (updates: Partial<InventoryItem>) => void;
    onClose?: () => void;
  }

  let {
    isOpen = false,
    item = null,
    isOwner = false,
    busy = false,
    error = '',
    onUpdate,
    onClose
  }: Props = $props();

  type Form = {
    name: string;
    description: string;
    quantity: number;
    value: number;
  };

  let form = $state<Form>({
    name: '',
    description: '',
    quantity: 1,
    value: 0,
  });

  let touched = $state<{ name: boolean; quantity: boolean; value: boolean; description: boolean }>({
    name: false,
    quantity: false,
    value: false,
    description: false
  });

  let weaponForm = $state(weaponFormFromData());
  let armorForm = $state(armorFormFromData());
  // Vacío es «según las reglas»: la app elige sola la característica y mira las competencias de la ficha.
  let attackAbility = $state<AbilityKey | ''>('');
  let attackTrained = $state<'' | 'yes' | 'no'>('');
  const trainedOf = (value?: boolean) => (value === undefined ? '' : value ? 'yes' : 'no');
  
  // Item con el que se cargó el formulario; null cuando el modal está cerrado
  let loadedItemId: string | null = null;

  function handleBlur(field: keyof typeof touched) {
    touched[field] = true;
  }

  function handleUpdate() {
    if (!isOwner || busy) return;

    Object.keys(touched).forEach(key => {
      touched[key as keyof typeof touched] = true;
    });

    if (!isValid) return;

    if (!hasChanges) {
      handleClose();
      return;
    }

    if (form.quantity === 0 && !confirm(`¿Eliminar ${item?.name}? La cantidad quedó en 0.`)) return;

    const updates: any = {};

    if (form.name !== item?.name) updates.name = form.name;
    if (form.description !== (item?.description || '')) updates.description = form.description;
    if (form.quantity !== item?.quantity) updates.quantity = form.quantity;
    if (form.value !== item?.value) updates.value = form.value;

    if (item?.type === 'weapon') {
      updates.weaponData = weaponDataFromForm(weaponForm, item.weaponData);
      updates.attack = { ...(attackAbility ? { ability: attackAbility } : {}), ...(attackTrained ? { trained: attackTrained === 'yes' } : {}) };
    }

    if (item && ['armor','shield'].includes(item.type)) {
      updates.armorData = armorDataFromForm(armorForm, item.armorData, item.type);
    }

    onUpdate?.(updates);
  }

  function handleClose() {
    if (busy) return;
    resetValidation();
    loadedItemId = null;
    onClose?.();
  }

  function resetValidation() {
    touched = { name: false, quantity: false, value: false, description: false };
  }

  function incrementQuantity() {
    if (form.quantity < 999) {
      form.quantity++;
      touched.quantity = true;
    }
  }

  function decrementQuantity() {
    if (form.quantity > 0) {
      form.quantity--;
      touched.quantity = true;
    }
  }

  // ✅ CORRECCIÓN PRINCIPAL: Inicializar solo cuando cambia el item o se abre por primera vez
  $effect.pre(() => {
    if (!isOpen) {
      loadedItemId = null;
    } else if (item && item.id !== loadedItemId) {
      form = {
        name: item.name,
        description: item.description || '',
        quantity: item.quantity,
        value: item.value,
      };
      weaponForm = weaponFormFromData(item.weaponData);
      armorForm = armorFormFromData(item.armorData, item.type);
      attackAbility = item.attack?.ability || '';
      attackTrained = trainedOf(item.attack?.trained);
      resetValidation();
      loadedItemId = item.id;
    }
  });
  // ✅ Reset cuando se cierra el modal

  // Validaciones reactivas - SIN setTimeout
  const message = (result: ValidationResult) => (result.valid ? '' : result.error || '');
  let validationErrors = $derived({
    name: touched.name ? message(validateItemName(form.name)) : '',
    quantity: touched.quantity ? message(validateItemQuantity(form.quantity)) : '',
    value: touched.value ? message(validateItemValue(form.value)) : '',
    description: touched.description ? message(validateItemDescription(form.description)) : '',
  });

  // Cálculo de cambios
  let hasChanges = $derived.by(() => {
    if (item) {
      const nameChanged = form.name !== item.name;
      const descChanged = form.description !== (item.description || '');
      const qtyChanged = Number(form.quantity) !== Number(item.quantity);
      const valueChanged = Number(form.value) !== Number(item.value);
      
      let weaponChanged = false;
      if (item.type === 'weapon') {
        weaponChanged = !item.weaponData || attackAbility !== (item.attack?.ability || '') || attackTrained !== trainedOf(item.attack?.trained) || JSON.stringify(weaponForm) !== JSON.stringify(weaponFormFromData(item.weaponData));
      }
      
      let armorChanged = false;
      if (item.type === 'armor' || item.type === 'shield') {
        armorChanged = !item.armorData || JSON.stringify(armorForm) !== JSON.stringify(armorFormFromData(item.armorData, item.type));
      }
      
      return nameChanged || descChanged || qtyChanged || valueChanged || weaponChanged || armorChanged;
    }
    return false;
  });
  let isValid = $derived(
    validateItemName(form.name).valid && validateItemQuantity(form.quantity).valid && form.quantity <= 999 &&
    validateItemValue(form.value).valid && validateItemDescription(form.description).valid &&
    (item?.type !== 'weapon' || !validateWeaponForm(weaponForm)) &&
    (!item || !['armor','shield'].includes(item.type) || !validateArmorForm(armorForm))
  );
</script>

{#if isOpen && item && isOwner}
  <Dialog title="Modificar objeto" {busy} onClose={handleClose}>
    <div class="space-y-4">
      {#if error}<p class="notice" role="alert">{error}</p>{/if}
      <label class="field">Nombre
        <input type="text" bind:value={form.name} oninput={() => (touched.name = true)} onblur={() => handleBlur('name')} class="input" aria-invalid={!!validationErrors.name} />
        {#if validationErrors.name}<span class="field-error">{validationErrors.name}</span>{/if}
      </label>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="field">
          <span id="item-quantity">Cantidad</span>
          <span class="flex gap-1">
            <button type="button" class="btn-icon" aria-label="Restar uno" onclick={decrementQuantity} disabled={form.quantity <= 0}><Icon name="minus" /></button>
            <input type="number" inputmode="numeric" aria-labelledby="item-quantity" bind:value={form.quantity} oninput={() => (touched.quantity = true)} onblur={() => handleBlur('quantity')} min="0" max="999" step="1" class="input flex-1 min-w-0 text-center" aria-invalid={!!validationErrors.quantity} />
            <button type="button" class="btn-icon" aria-label="Sumar uno" onclick={incrementQuantity} disabled={form.quantity >= 999}><Icon name="plus" /></button>
          </span>
          {#if validationErrors.quantity}<span class="field-error">{validationErrors.quantity}</span>{:else if form.quantity === 0}<span class="field-error">Si guardás con 0, el objeto se elimina.</span>{/if}
        </div>
        <label class="field">Valor de cada uno, en piezas de oro
          <input type="number" inputmode="decimal" bind:value={form.value} oninput={() => (touched.value = true)} onblur={() => handleBlur('value')} min="0" step="0.01" class="input" aria-invalid={!!validationErrors.value} />
          {#if validationErrors.value}<span class="field-error">{validationErrors.value}</span>{:else if form.quantity > 1}<small>{formatGold(form.value * form.quantity)} po en total</small>{/if}
        </label>
      </div>
      {#if item.type === 'weapon'}<WeaponFields bind:form={weaponForm} disabled={busy} />
        <details class="fold">
          <summary>Cómo ataca con esta arma</summary>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label class="field">Característica<select class="select" bind:value={attackAbility}><option value="">Según las reglas</option>{#each ABILITY_KEYS as ability}<option value={ability}>{ABILITY_NAMES[ability]}</option>{/each}</select></label>
            <label class="field">Competencia<select class="select" bind:value={attackTrained}><option value="">Según la ficha</option><option value="yes">La tiene</option><option value="no">No la tiene</option></select></label>
          </div>
          <p class="text-ink-soft">Sirve para lo que cambia un conjuro o un rasgo, como atacar con la característica de lanzamiento.</p>
        </details>{/if}
      {#if item.type === 'armor' || item.type === 'shield'}<ArmorFields bind:form={armorForm} disabled={busy} isShield={item.type === 'shield'} />{/if}
      <label class="field">Descripción
        <textarea bind:value={form.description} onblur={() => handleBlur('description')} rows="5" class="textarea" aria-invalid={!!validationErrors.description}></textarea>
        {#if validationErrors.description}<span class="field-error">{validationErrors.description}</span>{/if}
      </label>
    </div>
    {#snippet footer()}
      <button type="button" onclick={handleClose} class="btn" disabled={busy}>Cancelar</button>
      <button type="button" onclick={handleUpdate} class="btn btn-primary" disabled={busy || !isValid || !hasChanges}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
    {/snippet}
  </Dialog>
{/if}
