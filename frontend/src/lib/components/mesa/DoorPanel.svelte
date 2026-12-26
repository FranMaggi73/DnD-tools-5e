<script lang="ts">
  import { m } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import type { Wall } from '$lib/mesa/scene';
  import type { LiveMap } from './live.svelte';
  let { live, door, onClose }: { live: LiveMap; door: Wall; onClose: () => void } = $props();

  let scene = $derived(live.scene!);
  const edit = (patch: Partial<Wall>) => live.change({ ...scene, walls: scene.walls.map((entry) => (entry.id === door.id ? { ...entry, ...patch } : entry)) });
</script>

<section>
  <div class="flex items-center justify-between gap-2"><h2 class="group-title !mb-0 font-body">{m.mesa.light.door}</h2><button type="button" class="btn-icon" aria-label={m.mesa.tokens.unselect} onclick={onClose}><Icon name="close" /></button></div>
  <label class="tick"><input type="checkbox" class="checkbox" checked={!!door.open} onchange={(event) => edit({ open: event.currentTarget.checked })} />{m.mesa.light.open}</label>
  <label class="tick"><input type="checkbox" class="checkbox" checked={door.kind === 'secret'} onchange={(event) => edit({ kind: event.currentTarget.checked ? 'secret' : 'door' })} />{m.mesa.light.secret}</label>
  <button type="button" class="btn-quiet w-full" onclick={() => { live.change({ ...scene, walls: scene.walls.filter(({ id }) => id !== door.id) }); onClose(); }}><Icon name="trash" />{m.mesa.light.remove}</button>
</section>

<style>
  section { display: grid; gap: 0.375rem; padding-bottom: 0.875rem; }
  .tick { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; }
</style>
