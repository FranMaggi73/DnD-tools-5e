<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText } from '$lib/api/catalogText';
  import { fixedChoices } from '$lib/utils/catalogLabels';
  import { translateSkills } from '$lib/utils/sheetLabels';
  import type { CharacterForm } from '$lib/types';
  import { catalogApi } from '$lib/api/catalog';
  import { classSkillChoice } from '$lib/rules/characterBuilder';
  import { classLevels, gainsLabel } from '$lib/rules/classes';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  let error = $state('');
  let classAdvice = $state('');
  let current = '';
  const training = ['weapons', 'armor', 'tools', 'languages'] as const;
  async function advice(key: string) {
    current = key;
    classAdvice = '';
    if (!key) return;
    try {
      const option = await catalogApi.getOption(key);
      if (current === key) classAdvice = classSkillChoice(option).text;
    } catch {}
  }
  async function background() {
    if (!form.build?.background.key) return;
    error = '';
    try {
      const option = await catalogApi.getOption(form.build.background.key);
      const fixed = fixedChoices(option.mechanics?.skills);
      const row = option.features.find((f) => f.type === 'skill_proficiency')?.desc || fixed.join(', ');
      if (/choose|either|or |choice/i.test(row)) {
        error = m.builder.training.chooseSkills;
        return;
      }
      form.skills = form.skills.map((skill) => ({
        ...skill,
        proficient: skill.proficient || row.toLowerCase().includes(skill.name.toLowerCase()),
      }));
      const tool =
        option.features.find((f) => f.type === 'tool_proficiency')?.desc || fixedChoices(option.mechanics?.tools).join(', ');
      if (tool)
        form.build.tools = [
          ...new Set([
            ...form.build.tools
              .split(';')
              .map((v) => v.trim())
              .filter(Boolean),
            tool,
          ]),
        ].join('; ');
      if (!row && !tool) error = m.builder.training.chooseTraining;
    } catch {
      error = m.builder.training.backgroundFailed;
    }
  }
  let classKey = $derived(form.build?.class.key || '');
  $effect(() => {
    advice(classKey);
  });
</script>

{#if form.build}
  <h3 class="group-title">{m.builder.training.title}</h3>
  {#if classAdvice}<p class="mb-3">{m.builder.training.classSkills(translateSkills(classAdvice))}</p>{/if}
  {#each classLevels(form).slice(1) as entry}{#if entry.id && entry.edition === '2024'}<p class="mb-3">{gainsLabel(entry.id) ? m.builder.training.gains(classText(entry.name), gainsLabel(entry.id)) : m.builder.training.noGains(classText(entry.name))}</p>{/if}{/each}
  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
    {#each training as key}<label class="field">{m.builder.training[key]}<input aria-label={m.builder.training[key]} class="input" maxlength="2000" bind:value={form.build[key]} /></label>{/each}
  </div>
  {#if form.build.background.key}<button type="button" class="btn mt-3" onclick={background}>{m.builder.training.addBackground}</button>{/if}
  {#if error}<p role="alert" class="field-error mt-2">{error}</p>{/if}
{/if}
