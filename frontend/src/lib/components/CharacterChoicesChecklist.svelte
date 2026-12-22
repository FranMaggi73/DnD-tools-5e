<script lang="ts">
  import { catalogApi } from '$lib/api/catalog';
  import type { CharacterForm } from '$lib/types';
  import { normalizeBuild, type CharacterOption } from '$lib/rules/characterBuilder';
  import { creationTasks } from '$lib/rules/creationChoices';
  interface Props {
    form: CharacterForm;
    readonly?: boolean;
  }

  let { form = $bindable(), readonly = false }: Props = $props();
  let options = $state<CharacterOption[]>([]);
  let current = '';
  let loading = $state(false);
  let error = $state('');
  async function load(signature: string) {
    current = signature;
    loading = true;
    error = '';
    try {
      const rows = await Promise.all(
        signature
          .split('|')
          .filter(Boolean)
          .map((key) => catalogApi.getOption(key)),
      );
      if (signature === current) options = rows;
    } catch {
      if (signature === current) error = 'No se pudieron consultar todas las elecciones del catálogo. Reintentá.';
    } finally {
      if (signature === current) loading = false;
    }
  }
  function toggle(id: string) {
    if (readonly || !form.build) return;
    const checks = form.build.choiceChecks || [];
    form.build.choiceChecks = checks.includes(id) ? checks.filter((key) => key !== id) : [...checks, id].slice(0, 200);
  }
  let build = $derived(normalizeBuild(form.build));
  let keys = $derived([build.class, build.subclass, build.species, build.variant, build.background, ...build.feats]
    .map((v) => v.key)
    .filter(Boolean)
    .join('|'));
  $effect(() => {
    load(keys);
  });
  let tasks = $derived(creationTasks(form, options));
  let pending = $derived(tasks.filter((t) => !t.done).length);
</script>

<details class="fold">
  <summary>Revisión del personaje{pending ? `: ${pending} ${pending === 1 ? 'cosa pendiente' : 'cosas pendientes'}` : ': todo listo'}</summary>
  <div>
    <p class="mb-2 text-ink-soft">Una guía para no olvidarse nada al crear o subir de nivel. No impide guardar.</p>
    {#if loading}<p role="status">Consultando los rasgos del nivel…</p>{/if}
    {#if error}<p class="notice my-2">{error} <button class="btn-quiet" type="button" onclick={() => load(keys)}>Reintentar</button></p>{/if}
    {#each tasks as task}
      <label class="flex items-start gap-2.5 border-t border-ink/20 py-2.5">
        <input class="checkbox mt-0.5" type="checkbox" checked={task.done} disabled={readonly || !task.manual} onchange={() => toggle(task.id)} />
        <span><strong>{task.label}</strong><span class="block text-ink-soft">{task.detail}</span></span>
      </label>
    {/each}
  </div>
</details>
