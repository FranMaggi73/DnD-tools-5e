<script lang="ts">
  import { m } from '$lib/i18n';
  import type { Strike } from './DamageButton.svelte';
  /** `compact` deja el rótulo solo para lectores de pantalla y usa un renglón. */
  let { strike = $bindable(), compact = false }: { strike: Strike; compact?: boolean } = $props();
</script>

<div class="flex flex-wrap items-end gap-x-4 gap-y-2 border-t border-ink/20 pt-2">
  <label class={['field min-w-0 flex-1', compact ? 'basis-32' : 'basis-40']}><span class:sr-only={compact}>{m.characters.attacks.extra}</span><input class="input" bind:value={strike.extra} maxlength="30" autocomplete="off" placeholder={compact ? m.characters.attacks.extra : m.characters.attacks.extraPlaceholder} /></label>
  <label class="flex min-h-11 items-center gap-2"><input type="checkbox" class="checkbox" bind:checked={strike.critical} />{m.characters.attacks.isCritical}</label>
</div>
{#if strike.critical}<p class="mt-1 text-ink-soft" role="status">{m.characters.attacks.criticalNext}</p>{/if}
