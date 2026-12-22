<script lang="ts">
  import { fixedChoices } from '$lib/utils/catalogLabels';
  import { translateSkills } from '$lib/utils/sheetLabels';
  import type { CharacterForm } from '$lib/types';
  import { catalogApi } from '$lib/api/catalog';
  import { classSkillChoice } from '$lib/rules/characterBuilder';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  let error = $state('');
  let classAdvice = $state('');
  let current = '';
  const training: ['weapons' | 'armor' | 'tools' | 'languages', string][] = [
    ['weapons', 'Armas'],
    ['armor', 'Armaduras y escudos'],
    ['tools', 'Herramientas'],
    ['languages', 'Idiomas'],
  ];
  async function advice(key: string) {
    current = key;
    classAdvice = '';
    if (!key) return;
    try {
      const option = await catalogApi.getOption(key);
      if (current === key) classAdvice = translateSkills(classSkillChoice(option).text);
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
        error = 'El trasfondo requiere elegir habilidades: consultá sus rasgos y marcalas abajo.';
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
      if (!row && !tool) error = 'Esta opción requiere elegir competencias. Revisá sus datos en Rasgos y marcalas manualmente.';
    } catch {
      error = 'No se pudo cargar el trasfondo.';
    }
  }
  let classKey = $derived(form.build?.class.key || '');
  $effect(() => {
    advice(classKey);
  });
</script>

{#if form.build}<div class="space-y-2 mb-4">
    <h4 class="font-medieval font-bold">Entrenamiento e idiomas</h4>
    {#if classAdvice}<p class="text-sm">Habilidades de clase: {classAdvice}</p>{/if}
    <button type="button" class="btn btn-sm" disabled={!form.build.background.key} onclick={background}
      >Añadir competencias fijas del trasfondo</button
    >
    {#if error}<p role="alert" class="text-error text-xs">{error}</p>{/if}
    {#each training as [key, label]}<label class="block text-sm"
        >{label}<input
          aria-label={label}
          class="input input-bordered input-sm w-full"
          maxlength="2000"
          bind:value={form.build[key]}
        /></label
      >{/each}
    <p class="text-xs">
      Marcá abajo las competencias y pericias obtenidas por clase, trasfondo y rasgos. Las elecciones no se suman dos veces.
    </p>
  </div>{/if}
