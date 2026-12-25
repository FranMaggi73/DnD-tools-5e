<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName, classText, featureName } from '$lib/api/catalogText';
  import { catalogApi } from '$lib/api/catalog';
  import type { CharacterForm } from '$lib/types';
  import { normalizeBuild, type CharacterOption } from '$lib/rules/characterBuilder';
  import { creationTasks } from '$lib/rules/creationChoices';
  import { sheetOptions } from '$lib/rules/classes';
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
      if (signature === current) error = m.builder.review.failed;
    } finally {
      if (signature === current) loading = false;
    }
  }
  function toggle(id: string) {
    if (readonly || !form.build) return;
    const checks = form.build.choiceChecks || [];
    form.build.choiceChecks = checks.includes(id) ? checks.filter((key) => key !== id) : [...checks, id].slice(0, 200);
  }
  let keys = $derived(sheetOptions({ ...form, build: normalizeBuild(form.build) }).map(({ key }) => key).join('|'));
  $effect(() => {
    load(keys);
  });
  let tasks = $derived(creationTasks(form, options, { className: classText, option: ({ name, slug }) => catalogName('options', name, slug), feature: featureName }));
  let pending = $derived(tasks.filter((t) => !t.done).length);
</script>

<details class="fold">
  <summary>{pending ? m.builder.review.pending(pending) : m.builder.review.ready}</summary>
  <div>
    <p class="mb-2 text-ink-soft">{m.builder.review.hint}</p>
    {#if loading}<p role="status">{m.builder.review.loading}</p>{/if}
    {#if error}<p class="notice my-2">{error} <button class="btn-quiet" type="button" onclick={() => load(keys)}>{m.common.retry}</button></p>{/if}
    {#each tasks as task}
      <label class="flex items-start gap-2.5 border-t border-ink/20 py-2.5">
        <input class="checkbox mt-0.5" type="checkbox" checked={task.done} disabled={readonly || !task.manual} onchange={() => toggle(task.id)} />
        <span><strong>{task.label}</strong><span class="block text-ink-soft">{task.detail}</span></span>
      </label>
    {/each}
  </div>
</details>
