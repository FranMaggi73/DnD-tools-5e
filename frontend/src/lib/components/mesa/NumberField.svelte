<script lang="ts">
  interface Props { label: string; value: number; min: number; max: number; step?: number; whole?: boolean; disabled?: boolean; onSet: (value: number) => void }
  let { label, value, min, max, step = 5, whole = false, disabled = false, onSet }: Props = $props();
  /** Un campo a medio escribir no cambia nada: vuelve al número que estaba. */
  function change(event: Event & { currentTarget: HTMLInputElement }) {
    const read = event.currentTarget.valueAsNumber;
    if (!Number.isFinite(read)) { event.currentTarget.value = String(value); return; }
    const next = Math.min(max, Math.max(min, whole ? Math.round(read) : read));
    event.currentTarget.value = String(next);
    if (next !== value) onSet(next);
  }
</script>

<label><span>{label}</span><input class="field-ink" type="number" inputmode={min < 0 ? undefined : 'decimal'} {min} {max} step={whole ? step : 'any'} {value} {disabled} onchange={change} /></label>

<style>
  label { display: grid; gap: 0.125rem; min-width: 0; align-content: end; }
  input { width: 100%; min-width: 0; }
</style>
