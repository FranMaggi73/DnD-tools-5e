<script lang="ts" module>
  const STEPS = ['origin', 'abilities', 'combat', 'training', 'traits', 'spells'] as const;
  export type BuilderStep = (typeof STEPS)[number];
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { catalogName, classText } from '$lib/api/catalogText';
  import Rich from '$lib/i18n/Rich.svelte';
  import CharacterChoicesChecklist from './CharacterChoicesChecklist.svelte';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  import CharacterOriginFields from './CharacterOriginFields.svelte';
  import CharacterBuildDetails from './CharacterBuildDetails.svelte';
  import CharacterSpellbook from './CharacterSpellbook.svelte';
  import CharacterTrainingFields from './CharacterTrainingFields.svelte';
  import AbilityScoreSetup from './AbilityScoreSetup.svelte';
  import LevelChanges from './LevelChanges.svelte';
  import { normalizeBuild } from '$lib/rules/characterBuilder';
  import { averageHitPoints, classLevels, classTitle, jackOfAllTrades, spellSlots, type SpellSlots } from '$lib/rules/classes';
  import type { CharacterForm, Skill, AbilityKey } from '$lib/types';
  import { ABILITY_NAMES, skillLabel } from '$lib/utils/sheetLabels';
  import { getAbilityModifier, formatModifier, getProficiencyBonus, DND_SKILLS } from '$lib/types';
  import { validateCharacterName, validateHP, validateArmorClass, validateLevel } from '$lib/utils/validation';
  import debounce from 'lodash/debounce';
  import { skillBonus, initiativeModifier } from '$lib/rules/2024';

  interface Props {
    busy?: boolean;
    submitError?: string;
    isOpen?: boolean;
    isEdit?: boolean;
    /** Por dónde abrir al editar. */
    startStep?: BuilderStep;
    form: CharacterForm;
    onSubmit?: () => void;
    onClose?: () => void;
  }

  let {
    busy = false,
    submitError = '',
    isOpen = false,
    isEdit = false,
    startStep = 'origin',
    form = $bindable(),
    onSubmit,
    onClose
  }: Props = $props();

  let currentStep = $state(1);
  // La vida y los espacios de conjuro acompañan al nivel, a las clases y a la Constitución. Al editar se suma la
  // diferencia sobre lo que ya tenía, así se respetan los dados tirados y los bonos cargados a mano.
  let levels = $derived(classLevels(form));
  let averageHp = $derived(averageHitPoints(levels, form.abilityScores.constitution, form.build?.hpPerLevel || 0));
  let tableSlots = $derived(spellSlots(levels));
  let hpFrom: { value: number; average: number } | null = null;
  // Sin definir hasta la primera cuenta; `null` cuando la clase es propia y la app no sabe qué espacios da.
  let slotsFrom: string | null | undefined;
  let before = $state.raw<CharacterForm | null>(null);
  const slotsKey = (value: SpellSlots) => JSON.stringify([value.slots, value.pactSlots, value.pactLevel]);
  const NO_SLOTS = slotsKey({ slots: Array(9).fill(0), pactSlots: 0, pactLevel: 0 });
  function calculateHp() {
    form.maxHp = averageHp;
    hpFrom = { value: averageHp, average: averageHp };
  }
  $effect(() => {
    const average = averageHp;
    const table = tableSlots;
    if (!isOpen || !form.build || validateLevel(form.level).error) return;
    untrack(() => {
      if (!form.build) return;
      before ||= $state.snapshot(form) as CharacterForm;
      if (!hpFrom && isEdit) hpFrom = { value: form.maxHp, average };
      else if (!hpFrom) calculateHp();
      else form.maxHp = Math.min(999, Math.max(1, hpFrom.value + average - hpFrom.average));
      const next = table && slotsKey(table);
      if (next && next !== slotsFrom && !(isEdit && slotsFrom === undefined)) {
        // Los que se cargaron a mano quedan como están: se completan desde el libro de hechizos.
        const current = slotsKey(form.build);
        if (current === slotsFrom || current === NO_SLOTS) Object.assign(form.build, structuredClone(table));
      }
      slotsFrom = next;
    });
  });
  $effect.pre(() => {
    if (form.build?.class.name.trim()) form.class = classTitle(levels);
  });
  const totalSteps = STEPS.length;

  let touched = $state({
    name: false,
    class: false,
    level: false,
    maxHp: false,
    armorClass: false,
    speed: false,
  });

  const validateAbilityScoresDebounced = debounce(() => {
    // Validación pesada de ability scores
    const allScoresValid = Object.values(form.abilityScores).every(
      (score) => Number.isInteger(score) && score >= 1 && score <= 30,
    );

    if (!allScoresValid) {
      console.warn('Algunas puntuaciones son inválidas');
    }
  }, 300);

  function handleBlur(field: keyof typeof touched) {
    touched[field] = true;
  }

  function nextStep() {
    // ✅ FIX: Solo validar el paso actual

    if (!isStepValid) {
      // Marcar campos como touched para mostrar errores
      if (currentStep === 1) {
        touched.name = true;
        touched.class = true;
        touched.level = true;
      } else if (currentStep === 3) {
        touched.maxHp = true;
        touched.armorClass = true;
        touched.speed = true;
      }
      return;
    }

    if (currentStep < totalSteps) {
      currentStep++;
    }
  }

  function prevStep() {
    if (currentStep > 1) {
      currentStep--;
    }
  }

  function toggleSavingThrow(ability: AbilityKey) {
    form.savingThrows[ability] = !form.savingThrows[ability];
  }

  function toggleSkillProficiency(skillName: string) {
    const skillIndex = form.skills.findIndex((s) => s.name === skillName);

    if (skillIndex === -1) {
      console.error(`Skill not found: ${skillName}`);
      return;
    }

    const updatedSkills = [...form.skills];
    const currentProficient = updatedSkills[skillIndex].proficient;

    updatedSkills[skillIndex] = {
      ...updatedSkills[skillIndex],
      proficient: !currentProficient,
      expertise: currentProficient ? false : updatedSkills[skillIndex].expertise,
    };

    form.skills = updatedSkills;
  }

  function toggleSkillExpertise(skillName: string) {
    const skillIndex = form.skills.findIndex((s) => s.name === skillName);

    if (skillIndex === -1) {
      console.error(`Skill not found: ${skillName}`);
      return;
    }

    if (!form.skills[skillIndex].proficient) {
      console.warn(`Cannot toggle expertise: ${skillName} is not proficient`);
      return;
    }

    const updatedSkills = [...form.skills];

    updatedSkills[skillIndex] = {
      ...updatedSkills[skillIndex],
      expertise: !updatedSkills[skillIndex].expertise,
    };

    form.skills = updatedSkills;
  }

  function getSkillBonus(skill: Skill | undefined): number {
    return skill
      ? skillBonus(form.abilityScores[skill.ability], skill, proficiencyBonus, jackOfAllTrades(form))
      : 0;
  }

  function getSaveBonus(ability: AbilityKey): number {
    const abilityMod = abilityModifiers[ability];
    return form.savingThrows[ability] ? abilityMod + proficiencyBonus : abilityMod;
  }

  function handleSubmit() {
    // ✅ FIX: Validar todos los pasos antes de enviar
    Object.keys(touched).forEach((key) => {
      touched[key as keyof typeof touched] = true;
    });

    if (
      !form.name.trim() ||
      errors.name ||
      errors.class ||
      errors.level ||
      errors.maxHp ||
      errors.armorClass ||
      errors.speed ||
      Object.values(form.abilityScores).some((v) => !Number.isInteger(v) || v < 1 || v > 30)
    ) {
      currentStep = errors.name || errors.class || errors.level ? 1 : errors.maxHp || errors.armorClass || errors.speed ? 3 : 2;
      return;
    }
    onSubmit?.();
  }

  function resetValidation() {
    Object.keys(touched).forEach((key) => {
      touched[key as keyof typeof touched] = false;
    });
    currentStep = 1;
    hpFrom = null;
    slotsFrom = undefined;
    before = null;
  }

  $effect.pre(() => {
    if (isOpen) currentStep = untrack(() => STEPS.indexOf(startStep) + 1);
  });
  // Al cerrarse, también después de guardar, queda listo para abrirse en el primer paso.
  $effect(() => {
    if (!isOpen) untrack(resetValidation);
  });

  function handleClose() {
    onClose?.();
  }

  $effect.pre(() => {
    if (!form.build) form.build = normalizeBuild();
  });
  $effect.pre(() => {
    if (form.initiativeBonus === undefined)
      form.initiativeBonus = isEdit ? form.initiative - getAbilityModifier(form.abilityScores.dexterity) : 0;
  });
  $effect.pre(() => {
    form.initiative = initiativeModifier(form.abilityScores, form.initiativeBonus || 0);
  });
  let proficiencyBonus = $derived(getProficiencyBonus(form.level));
  let abilityModifiers = $derived({
    strength: getAbilityModifier(form.abilityScores.strength),
    dexterity: getAbilityModifier(form.abilityScores.dexterity),
    constitution: getAbilityModifier(form.abilityScores.constitution),
    intelligence: getAbilityModifier(form.abilityScores.intelligence),
    wisdom: getAbilityModifier(form.abilityScores.wisdom),
    charisma: getAbilityModifier(form.abilityScores.charisma),
  });
  let skillMap = $derived(form?.skills
    ? form.skills.reduce(
        (acc, s) => {
          acc[s.name] = s;
          return acc;
        },
        {} as Record<string, (typeof form.skills)[number]>,
      )
    : {});
  let abilityKeys = $derived(Object.keys(form.abilityScores) as AbilityKey[]);
  let savingThrowKeys = $derived(Object.keys(form.savingThrows) as AbilityKey[]);
  // ✅ VALIDACIÓN REACTIVA
  let errors = $derived({
    name: validateCharacterName(form.name).error || '',
    class:
      levels.some((entry) => entry.name.length < 2)
        ? levels.length > 1 ? m.builder.form.classMissing : m.builder.form.classShort
        : levels.some((entry) => entry.name.length > 50)
          ? m.builder.form.classLong
          : new Set(levels.map((entry) => entry.name.toLowerCase())).size < levels.length
            ? m.builder.form.classRepeated
            : '',
    level: validateLevel(form.level).error || '',
    maxHp: validateHP(form.maxHp).error || '',
    armorClass: validateArmorClass(form.armorClass).error || '',
    speed: form.speed < 0 ? m.builder.form.speedNegative : form.speed > 120 ? m.builder.form.speedMax : '',
  });
  // Aplicar validación debounced en cambios de ability scores
  $effect(() => {
    // Leer cada puntuación hace que el efecto dependa de sus valores y no solo del objeto.
    if (currentStep === 2 && Object.values(form.abilityScores)) validateAbilityScoresDebounced();
  });
  // ✅ FIX: Simplificar validación de pasos
  let isStepValid = $derived.by(() => {
    switch (currentStep) {
      case 1: {
        const nameValid = form.name.trim() !== '' && !errors.name;
        const classValid = !errors.class;
        const levelValid = form.level >= 1 && form.level <= 20 && !errors.level;

        const valid = nameValid && classValid && levelValid;
        return valid;
      }

      case 3: {
        const valid =
          form.maxHp > 0 && form.armorClass > 0 && form.speed >= 0 && !errors.maxHp && !errors.armorClass && !errors.speed;
        return valid;
      }

      case 2: {
        const valid = Object.values(form.abilityScores).every((score) => Number.isInteger(score) && score >= 1 && score <= 30);
        return valid;
      }

      case 5:
      case 6:
      case 4: {
        return true;
      }

      default:
        return false;
    }
  });
</script>

{#if isOpen}
  <Dialog title={isEdit ? m.builder.form.edit : m.builder.form.create} size="lg" tall {busy} closeOnEscape={false} onClose={handleClose}>
    {#snippet top()}
      <!-- Al editar se puede ir directo a cualquier paso; al crear, se avanza en orden. -->
      <ol class="steps" aria-label={m.builder.form.steps}>
        {#each STEPS as step, i}
          <li><button type="button" aria-current={currentStep === i + 1 ? 'step' : undefined} class:done={currentStep > i + 1} onclick={() => (currentStep = i + 1)} disabled={!isEdit && i + 1 > currentStep}><span>{i + 1}</span><b>{m.builder.form[step]}</b></button></li>
        {/each}
      </ol>
      <p class="current-step">{m.builder.form[STEPS[currentStep - 1]]}</p>
    {/snippet}

    {#if submitError}<p role="alert" class="notice mb-4">{submitError}</p>{/if}
    {#if currentStep === 1}
      <div class="space-y-4">
        <div class="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <label class="field">{m.builder.form.name}
            <input type="text" bind:value={form.name} placeholder={m.builder.form.namePlaceholder} onblur={() => handleBlur('name')} class="input" aria-invalid={!!errors.name && touched.name} />
            {#if errors.name && touched.name}<span class="field-error">{errors.name}</span>{/if}
          </label>
          {#if levels.length > 1}
            <p class="field">{m.builder.form.totalLevel}<strong class="text-2xl leading-tight">{form.level}</strong></p>
          {:else}
            <label class="field">{m.builder.form.level}
              <input type="number" inputmode="numeric" min="1" max="20" bind:value={form.level} onblur={() => handleBlur('level')} class="input" aria-invalid={!!errors.level && touched.level} />
              {#if errors.level && touched.level}<span class="field-error">{errors.level}</span>{/if}
            </label>
          {/if}
        </div>
        {#if isEdit && before}<LevelChanges {before} {form} />{/if}
        <CharacterOriginFields bind:form />
        {#if errors.class && (touched.class || levels.length > 1)}<p class="field-error" role="alert">{errors.class}</p>{/if}
        <p class="text-ink-soft">{m.builder.form.proficiencyBonus(form.level, proficiencyBonus)}</p>
      </div>
    {:else if currentStep === 2}
      <AbilityScoreSetup bind:form />
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-4 mt-4">
        {#each abilityKeys as ability}
          {#if form.abilityScores[ability] !== undefined}
            <label class="field">{ABILITY_NAMES[ability]}
              <span class="flex items-center gap-3">
                <input type="number" inputmode="numeric" bind:value={form.abilityScores[ability]} min="1" max="30" class="input w-20 text-center font-bold" />
                <strong class="text-2xl" title={m.builder.form.modifier}>{formatModifier(getAbilityModifier(form.abilityScores[ability]))}</strong>
              </span>
            </label>
          {/if}
        {/each}
      </div>
    {:else if currentStep === 3}
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <label class="field">{m.builder.form.maxHp}
            <input type="number" inputmode="numeric" min="1" max="999" bind:value={form.maxHp} oninput={(event) => (hpFrom = { value: event.currentTarget.valueAsNumber || 1, average: averageHp })} onblur={() => handleBlur('maxHp')} class="input" aria-invalid={!!errors.maxHp && touched.maxHp} />
            {#if errors.maxHp && touched.maxHp}<span class="field-error">{errors.maxHp}</span>{/if}
          </label>
          <label class="field">{m.builder.form.armorClass}
            <input type="number" inputmode="numeric" min="1" max="30" bind:value={form.armorClass} onblur={() => handleBlur('armorClass')} class="input" aria-invalid={!!errors.armorClass && touched.armorClass} />
            {#if errors.armorClass && touched.armorClass}<span class="field-error">{errors.armorClass}</span>{/if}
          </label>
          <label class="field">{m.builder.form.initiativeBonus}
            <input type="number" bind:value={form.initiativeBonus} min="-5" max="15" class="input" />
            <small>{m.builder.form.initiativeTotal(formatModifier(form.initiative))}</small>
          </label>
          <label class="field">{m.builder.form.speed}
            <input type="number" inputmode="numeric" min="0" max="120" step="5" bind:value={form.speed} onblur={() => handleBlur('speed')} class="input" />
            <small>{m.builder.form.speedHint}</small>
          </label>
        </div>
        {#if form.build}
          <div class="border-t border-ink/20 pt-4 space-y-3">
            <h3 class="group-title">{m.builder.form.hpTitle}</h3>
            <div class="grid grid-cols-2 gap-3">
              <label class="field">{levels.length > 1 ? m.builder.form.hitDieOf(classText(levels[0].name)) : m.builder.form.hitDie}<select aria-label={m.builder.form.hitDie} class="select" bind:value={form.build.hitDie}>{#each [6, 8, 10, 12] as die}<option value={die}>d{die}</option>{/each}</select></label>
              {#each form.build.extraClasses as extra}<label class="field">{m.builder.form.hitDieOf(classText(extra.class.name))}<select class="select" bind:value={extra.hitDie}>{#each [6, 8, 10, 12] as die}<option value={die}>d{die}</option>{/each}</select></label>{/each}
              <label class="field">{m.builder.form.hpPerLevel}<input class="input" type="number" min="0" max="20" bind:value={() => form.build?.hpPerLevel ?? 0, (value) => { if (form.build) form.build.hpPerLevel = value || 0; }} /></label>
            </div>
            <p class="text-ink-soft">{m.builder.form.hpHint(averageHp)}</p>
            <button type="button" class="btn" onclick={calculateHp}>{m.builder.form.useAverage}</button>
          </div>
        {/if}
      </div>
    {:else if currentStep === 4}
      <CharacterTrainingFields bind:form />
      <h3 class="group-title mt-5">{m.builder.form.saves}</h3>
      <ul class="pick">
        {#each savingThrowKeys as ability}
          <li><label><input type="checkbox" checked={form.savingThrows[ability]} onchange={() => toggleSavingThrow(ability)} class="checkbox" /><span class="flex-1">{ABILITY_NAMES[ability]}</span><strong>{formatModifier(getSaveBonus(ability))}</strong></label></li>
        {/each}
      </ul>
      <h3 class="group-title mt-5">{m.builder.form.skills}</h3>
      <p class="mb-1 text-ink-soft">{m.builder.form.skillsHint}</p>
      <ul class="pick">
        {#each DND_SKILLS as skillDef}
          {#if skillMap[skillDef.name]}
            {@const skill = skillMap[skillDef.name]}
            <li>
              <label><input type="checkbox" checked={skill.proficient || false} onchange={() => toggleSkillProficiency(skillDef.name)} class="checkbox" /><span class="flex-1">{skillLabel(skillDef.name)}</span></label>
              {#if skill.proficient}<button type="button" class="expertise" aria-pressed={!!skill.expertise} aria-label={m.builder.form.expertiseIn(skillLabel(skillDef.name))} onclick={() => toggleSkillExpertise(skillDef.name)}>{m.builder.form.expertise}</button>{/if}
              <strong>{formatModifier(getSkillBonus(skill))}</strong>
            </li>
          {/if}
        {/each}
      </ul>
    {:else if currentStep === 5}
      <CharacterChoicesChecklist bind:form />
      <CharacterBuildDetails bind:form />
    {:else if form.build}
      <p class="mb-4"><Rich parts={form.build.species.name ? m.builder.form.summarySpecies(form.name, classText(form.class), form.level, catalogName('options', form.build.species.name, form.build.species.key), form.maxHp, form.armorClass) : m.builder.form.summary(form.name, classText(form.class), form.level, form.maxHp, form.armorClass)} /></p>
      <CharacterSpellbook bind:build={form.build} className={form.class} level={form.level} abilityScores={form.abilityScores} />
    {/if}

    {#snippet footer()}
      <button type="button" onclick={prevStep} class="btn" disabled={currentStep === 1 || busy}><Icon name="left" />{m.builder.form.previous}</button>
      {#if currentStep < totalSteps}
        <button type="button" onclick={nextStep} class="btn {isEdit ? '' : 'btn-primary'}" disabled={!isStepValid || busy}>{m.builder.form.next}<Icon name="right" /></button>
      {/if}
      {#if isEdit || currentStep === totalSteps}
        <button type="button" onclick={handleSubmit} class="btn btn-primary" disabled={!isStepValid || busy}>{busy ? m.builder.form.saving : isEdit ? m.builder.form.save : m.builder.form.create}</button>
      {/if}
    {/snippet}
  </Dialog>
{/if}

<style>
  .steps { display: flex; gap: 0.25rem; }
  .steps li { flex: 1 1 0; }
  .steps button { display: flex; align-items: center; justify-content: center; gap: 0.5rem; width: 100%; min-height: 2.75rem; border-radius: 0.5rem; line-height: 1.1; }
  .steps span { display: grid; flex-shrink: 0; place-items: center; width: 1.875rem; height: 1.875rem; border: 1.5px solid var(--ink-soft); border-radius: 50%; font-weight: 700; }
  .steps b { display: none; font-weight: 500; }
  .steps .done span { border-color: var(--ink); background: var(--ink); color: #fff; }
  .steps [aria-current] span { border-color: var(--gold); background: var(--gold); color: var(--ink); }
  .steps [aria-current] b { font-weight: 700; }
  .steps button:hover:enabled { background: rgba(44, 24, 16, 0.08); }
  .steps button:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
  .steps button:disabled { cursor: not-allowed; }
  .current-step { margin-top: 0.25rem; font-weight: 700; text-align: center; }
  @media (min-width: 768px) {
    .steps b { display: inline; }
    .current-step { display: none; }
  }
  .pick { columns: 1; column-gap: 2rem; }
  .pick li { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; border-bottom: 1px solid var(--rule); break-inside: avoid; }
  .pick label { display: flex; flex: 1; align-items: center; gap: 0.625rem; min-height: 2.75rem; cursor: pointer; }
  .pick strong { min-width: 2rem; text-align: right; }
  .expertise { min-height: 2.5rem; padding-inline: 0.75rem; border: 1px solid var(--rule-strong); border-radius: 999px; }
  .expertise[aria-pressed='true'] { border-color: var(--ink); background: var(--ink); color: #fff; }
  .expertise:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  @media (min-width: 640px) { .pick { columns: 2; } }
</style>
