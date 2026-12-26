<script lang="ts">
  import { m } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import type { Light } from '$lib/mesa/scene';
  import GlowFields from './GlowFields.svelte';
  import type { LiveMap } from './live.svelte';
  let { live, light, onClose }: { live: LiveMap; light: Light; onClose: () => void } = $props();

  let scene = $derived(live.scene!);
  const edit = (patch: Partial<Light>) => live.change({ ...scene, lights: scene.lights.map((entry) => (entry.id === light.id ? { ...entry, ...patch } : entry)) });
</script>

<section>
  <div class="flex items-center justify-between gap-2"><h2 class="group-title !mb-0 font-body">{m.mesa.light.one}</h2><button type="button" class="btn-icon" aria-label={m.mesa.tokens.unselect} onclick={onClose}><Icon name="close" /></button></div>
  <label class="tick"><input type="checkbox" class="checkbox" checked={!light.off} onchange={(event) => edit({ off: !event.currentTarget.checked })} />{m.mesa.light.on}</label>
  <GlowFields glow={light} onSet={edit} />
  <button type="button" class="btn-quiet w-full" onclick={() => { live.change({ ...scene, lights: scene.lights.filter(({ id }) => id !== light.id) }); onClose(); }}><Icon name="trash" />{m.mesa.light.remove}</button>
</section>

<style>
  section { display: grid; gap: 0.625rem; padding-bottom: 0.875rem; }
  .tick { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; }
</style>
