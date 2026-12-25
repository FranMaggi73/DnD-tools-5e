<script lang="ts">
  import { m } from '$lib/i18n';
  import { DAMAGE_TYPES } from '$lib/rules/2024';
  import { attackText, type AttackDraft } from '$lib/rules/creatures';
  import { parseDice } from '$lib/rules/dice';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  interface Props { onAdd: (action: { name: string; desc: string }) => void; onCancel: () => void }

  let { onAdd, onCancel }: Props = $props();
  let name = $state('');
  let draft = $state<AttackDraft>({ ranged: false, bonus: null, reach: '', damage: '', type: 'slashing' });
  let badDamage = $derived.by(() => {
    if (!draft.damage.trim()) return false;
    try { parseDice(draft.damage); return false; } catch { return true; }
  });
  let ready = $derived(!!name.trim() && Number.isInteger(draft.bonus) && !!draft.damage.trim() && !badDamage);
</script>

<div class="panel space-y-3" role="group" aria-label={m.library.attack.title}>
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <label class="field col-span-2">{m.library.attack.name}<input class="input" maxlength="100" placeholder={m.library.attack.namePlaceholder} bind:value={name} /></label>
    <label class="field col-span-2 sm:col-span-1">{m.library.attack.mode}<select class="select" bind:value={draft.ranged}><option value={false}>{m.library.attack.melee}</option><option value={true}>{m.library.attack.ranged}</option></select></label>
    <label class="field">{m.library.attack.reach}<input class="input" maxlength="20" placeholder={draft.ranged ? '80/320' : '5'} bind:value={draft.reach} /></label>
    <label class="field">{m.library.attack.bonus}<input type="number" inputmode="numeric" class="input" min="-20" max="40" placeholder="5" bind:value={draft.bonus} /></label>
    <label class="field col-span-2 sm:col-span-1">{m.library.attack.damage}<input class="input" maxlength="30" placeholder="1d8+3" autocomplete="off" aria-invalid={badDamage} bind:value={draft.damage} />{#if badDamage}<span class="field-error">{m.library.attack.badDamage}</span>{/if}</label>
    <label class="field col-span-2">{m.library.attack.damageType}<select class="select" bind:value={draft.type}>{#each DAMAGE_TYPES as type}<option value={type}>{DAMAGE_LABELS[type]}</option>{/each}</select></label>
  </div>
  {#if ready}<p class="text-ink-soft">{attackText(draft)}</p>{/if}
  <div class="flex flex-wrap gap-2">
    <button type="button" class="btn btn-primary" disabled={!ready} onclick={() => onAdd({ name: name.trim(), desc: attackText(draft) })}>{m.library.attack.add}</button>
    <button type="button" class="btn" onclick={onCancel}>{m.common.cancel}</button>
  </div>
</div>
