<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText, creatureName } from '$lib/api/catalogText';
  import Rich from '$lib/i18n/Rich.svelte';
  import { compareText } from '$lib/i18n/format';
  import type { Character } from '$lib/types';
  import { DND_SKILLS, formatModifier } from '$lib/types';
  import { effectiveSpeed } from '$lib/rules/2024';
  import { armorOf, speedOf } from '$lib/rules/forms';
  import { passiveScore, saveTotal, skillLabel, skillTotal, spellDifficulties, ABILITY_KEYS, ABILITY_NAMES, ABILITY_SHORT } from '$lib/utils/sheetLabels';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import Icon from './Icon.svelte';
  import LifeBar from './LifeBar.svelte';
  import StateChips from './StateChips.svelte';
  import StatusChip from './StatusChip.svelte';
  interface Props {
    characters: Character[];
    /** Antes de abrir la ventana para pedir la tirada: si el resumen está en otra ventana, se cierra. */
    onAsk?: () => void;
  }

  let { characters, onAsk }: Props = $props();
  // Las tres que el DM compara contra una CD sin avisar que hay algo para descubrir.
  const PASSIVE = ['Perception', 'Insight', 'Investigation'];
  let skills = $derived([...DND_SKILLS].sort((a, b) => compareText(skillLabel(a.name), skillLabel(b.name))));
  let compared = $state('Stealth');
  let rows = $derived([...characters].sort((a, b) => compareText(a.name, b.name)).map((character) => {
    const skill = character.skills.find((entry) => entry.name === compared);
    return { character, skill, bonus: skill ? skillTotal(character, skill) : 0 };
  }));
  function ask() {
    onAsk?.();
    rollRequests.asking = { kind: 'skill', key: compared };
  }
</script>

{#snippet value(text: string)}<b>{text}</b>{/snippet}
{#snippet unseen(text: string)}<span class="sr-only">{text}</span>{/snippet}

<div class="party">
  <div class="compare">
    <label class="field">{m.campaign.party.compare}<select class="select" bind:value={compared}>{#each skills as { name }}<option value={name}>{skillLabel(name)}</option>{/each}</select></label>
    <button type="button" class="btn-quiet" onclick={ask}><Icon name="d20" />{m.campaign.party.ask}</button>
  </div>
  <!-- Los rótulos de cada valor están en la fila: con ancho de sobra se ven una sola vez, arriba. -->
  <div class="head" aria-hidden="true">
    <span>{m.campaign.party.character}</span><span>{m.characters.hp}</span><span>{m.characters.armorClass}</span><span>{m.characters.speed}</span>
    <span>{m.campaign.party.passives}<span class="three">{#each PASSIVE as name}<span>{skillLabel(name)}</span>{/each}</span></span>
    <span>{m.campaign.party.saves}<span class="six">{#each ABILITY_KEYS as key}<span>{ABILITY_SHORT[key]}</span>{/each}</span></span>
    <span>{m.campaign.party.spellDc}</span><span>{skillLabel(compared)}</span>
  </div>
  <ul>
    {#each rows as { character, skill, bonus } (character.id)}
      <li>
        <div class="who">
          <h3>{character.name}</h3>
          <p class="text-ink-soft">{m.characters.classLevel(classText(character.class), character.level)}</p>
          {#if character.build?.form}<StatusChip label={creatureName(character.build.form.name, character.build.form.slug)} icon="moon" title={m.characters.forms.inForm(creatureName(character.build.form.name, character.build.form.slug))} />{/if}
          <StateChips conditions={character.conditions} rules={character.rules} />
        </div>
        <div class="life"><small>{m.characters.hp}</small><p><Rich parts={m.characters.hpOf(character.currentHp, character.maxHp)} mark={value} />{#if character.temporaryHp}{' '}<span class="font-bold text-hero"><Rich parts={m.characters.temporary(character.temporaryHp)} mark={unseen} /></span>{/if}</p><LifeBar current={character.currentHp} max={character.maxHp} /></div>
        <div class="ac"><small>{m.characters.armorClass}</small><b>{armorOf(character)}</b></div>
        <div class="speed"><small>{m.characters.speed}</small><Rich parts={m.characters.feet(effectiveSpeed(speedOf(character), character.rules, character.conditions))} mark={value} /></div>
        <div class="passive"><small class="title">{m.campaign.party.passives}</small><div class="three">
          {#each PASSIVE as name}<p><small>{skillLabel(name)}</small><b>{passiveScore(character, name) ?? '—'}</b></p>{/each}
        </div></div>
        <div class="saves"><small class="title">{m.campaign.party.saves}</small><div class="six">
          {#each ABILITY_KEYS as key}
            <p title={character.savingThrows[key] ? m.campaign.party.trainedIn(ABILITY_NAMES[key]) : ABILITY_NAMES[key]}><small>{ABILITY_SHORT[key]}</small><span class={[character.savingThrows[key] && 'trained']}>{formatModifier(saveTotal(character, key))}</span></p>
          {/each}
        </div></div>
        <div class="dc"><small>{m.campaign.party.spellDc}</small>{#each spellDifficulties(character) as { name, dc }, index}{#if index}<span class="text-ink-soft"> / </span>{/if}<b title={classText(name)}>{dc}</b>{:else}<span class="text-ink-soft">{m.campaign.party.noSpells}</span>{/each}</div>
        <div class="skill"><small>{skillLabel(compared)}</small><span class={[(skill?.proficient || skill?.expertise) && 'trained']}>{formatModifier(bonus)}</span></div>
      </li>
    {/each}
  </ul>
  <p class="text-ink-soft">{m.campaign.party.legend}</p>
</div>

<style>
  .party { container-type: inline-size; }
  .compare { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; margin-bottom: 0.75rem; }
  .compare .field { flex: 1 1 14rem; max-width: 20rem; }
  .head { display: none; }
  small { display: block; color: var(--ink-soft); font-size: 0.9375rem; line-height: 1.2; }
  b, .trained { font-weight: 700; }
  b, li .six span, .skill span { font-size: 1.25rem; line-height: 1.25; }
  h3 { font-size: 1.25rem; line-height: 1.2; overflow-wrap: anywhere; }
  .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
  .six { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.25rem; }
  .title { margin-bottom: 0.25rem; color: var(--ink); font-weight: 700; }

  /* Angosto: una tarjeta por personaje, con el rótulo en cada valor. */
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: 0 2rem; }
  li { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-content: start; gap: 0.75rem; padding-block: 1rem; border-top: 1px solid var(--rule); }
  .who, .passive, .saves { grid-column: 1 / -1; }
  .who :global(.chip) { margin-top: 0.25rem; }
  .skill { grid-column: span 2; }

  /* Ancho: una sola tabla, para comparar de arriba abajo. */
  @container (min-width: 65rem) {
    .head, li { display: grid; grid-template-columns: minmax(8rem, 1fr) 6rem 2rem 4.5rem 15.5rem 15rem 4.5rem 5rem; align-items: center; gap: 0.625rem; }
    .head { align-items: end; padding-bottom: 0.375rem; color: var(--ink-soft); font-size: 0.9375rem; line-height: 1.2; }
    .head .three, .head .six { margin-top: 0.25rem; }
    ul { display: block; }
    li { padding-block: 0.625rem; }
    li > div[class] { grid-column: auto; }
    li small { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
</style>
