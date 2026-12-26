<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '$lib/api/api';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { LIMITS, realDate, validDate, type CalendarConfig, type CalendarEvent, type WorldDate } from '$lib/rules/calendar';
  import DateFields from './DateFields.svelte';
  import Dialog from './Dialog.svelte';
  interface Props {
    campaignId: string;
    config: CalendarConfig;
    /** El que se cambia. Sin él, es uno nuevo en `day`. */
    event?: CalendarEvent | null;
    day: WorldDate;
    onClose: () => void;
  }

  let { campaignId, config, event = null, day, onClose }: Props = $props();

  const original = untrack(() => event);
  const from = untrack(() => (original ? realDate(config, original) : day));
  let date = $state({ year: from.year, month: from.month, day: from.day });
  // Uno nuevo nace secreto: mostrarlo es una decisión, y no al revés.
  let form = $state({ title: original?.title ?? '', text: original?.text ?? '', length: original?.length ?? 1, yearly: original?.yearly ?? false, secret: original?.secret ?? true });
  let saving = $state(false);
  let error = $state('');
  let valid = $derived(!!form.title.trim() && validDate(config, date) && Number.isInteger(form.length) && form.length >= 1 && form.length <= LIMITS.length);

  async function save() {
    if (saving || !valid) return;
    saving = true;
    error = '';
    // Si no se tocó la fecha, queda la escrita al principio, aunque hoy el mes sea más corto.
    const same = original && date.year === from.year && date.month === from.month && date.day === from.day;
    try {
      await api.saveCalendarEvent(campaignId, { ...form, ...(same ? { year: original.year, month: original.month, day: original.day } : date), ...(original ? { id: original.id } : {}) });
      onClose();
    } catch (cause) {
      error = errorText(cause);
    } finally {
      saving = false;
    }
  }
</script>

<Dialog title={original ? m.calendar.editEvent : m.calendar.newEvent} busy={saving} closeOnEscape={false} {onClose}>
  <form id="calendar-event" class="space-y-4" onsubmit={(submit) => { submit.preventDefault(); save(); }}>
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <label class="field">{m.calendar.name}<input type="text" data-autofocus class="input" maxlength={LIMITS.title} placeholder={m.calendar.namePlaceholder} bind:value={form.title} /></label>
    <DateFields {config} bind:date />
    <div class="flex flex-wrap items-end gap-x-5 gap-y-3">
      <label class="field w-36">{m.calendar.length}<input type="number" inputmode="numeric" class="input" min="1" max={LIMITS.length} step="1" bind:value={form.length} /></label>
      <label class="flex min-h-11 items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={form.yearly} />{m.calendar.repeats}</label>
    </div>
    <label class="field">{m.calendar.audience}<select class="select" bind:value={form.secret}><option value={true}>{m.calendar.onlyDm}</option><option value={false}>{m.calendar.everyone}</option></select></label>
    <label class="field">{m.calendar.details}<textarea class="textarea" rows="4" maxlength={LIMITS.text} bind:value={form.text}></textarea></label>
  </form>
  {#snippet footer()}
    <button type="button" class="btn" onclick={onClose} disabled={saving}>{m.common.cancel}</button>
    <button type="submit" form="calendar-event" class="btn btn-primary" disabled={saving || !valid}>{saving ? m.calendar.saving : m.calendar.save}</button>
  {/snippet}
</Dialog>
