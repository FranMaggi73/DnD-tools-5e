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

<details class="border border-primary/30 rounded p-3 text-neutral">
  <summary class="cursor-pointer font-medieval font-semibold">Revisión de personaje · {pending} pendiente(s)</summary>
  <p class="text-xs my-2">
    Guía de creación y subida de nivel. Las confirmaciones manuales indican que revisaste la elección; no prueban que todas las
    combinaciones sean legales. Podés guardar una ficha en preparación.
  </p>
  {#if loading}<p class="text-xs">Consultando rasgos del nivel…</p>{/if}{#if error}<p class="text-error text-sm">
      {error} <button class="link" type="button" onclick={() => load(keys)}>Reintentar</button>
    </p>{/if}{#each tasks as task}<div class="border-t border-primary/20 py-2">
      <label class="flex items-start gap-2"
        ><input
          class="checkbox checkbox-sm border-neutral/70 text-primary bg-white/30 shrink-0 mt-1"
          type="checkbox"
          checked={task.done}
          disabled={readonly || !task.manual}
          onchange={() => toggle(task.id)}
        /><span class="text-sm"><strong>{task.label}</strong><span class="block text-xs opacity-75">{task.detail}</span></span
        ></label
      >
    </div>{/each}
</details>
