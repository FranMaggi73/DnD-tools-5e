<script lang="ts">
  import { m } from '$lib/i18n';
  import { creatureName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { castingNote, formOver } from '$lib/rules/forms';
  import type { Character } from '$lib/types';
  import Icon from './Icon.svelte';
  interface Props {
    character: Character;
    /** Solo quien maneja el personaje lo puede hacer volver. */
    canChange?: boolean;
  }

  let { character, canChange = false }: Props = $props();
  let form = $derived(character.build?.form);
  let over = $derived(formOver(character));
  let name = $derived(form ? creatureName(form.name, form.slug) : '');
  let busy = $state(false);
  let error = $state('');
  async function leave() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.leaveForm(character.id);
    } catch (cause) {
      error = errorText(cause, m.characters.saveFailed);
    } finally {
      busy = false;
    }
  }
</script>

{#if form}
  <div class={['panel form', over && 'over']} role="status">
    <Icon name="moon" class="text-xl" />
    <p class="min-w-0 flex-1 basis-52">
      <strong>{over ? m.characters.forms.over(name, over) : m.characters.forms.inForm(name)}</strong>
      {#if !over}<span class="block text-ink-soft">{form.kind === 'wild' ? m.characters.forms.wildKeeps : m.characters.forms.spellReplaces} {castingNote(character)}{#if form.bound}{' '}{m.characters.forms.bound}{/if}</span>{/if}
    </p>
    {#if canChange}<button type="button" class={['btn', over && 'btn-primary']} disabled={busy} onclick={leave}><Icon name="undo" />{m.characters.forms.backTo(character.name)}</button>{/if}
    {#if error}<p class="notice w-full" role="alert">{error}</p>{/if}
  </div>
{/if}

<style>
  .form { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; }
  .form > :global(.icon) { align-self: flex-start; margin-top: 0.15rem; }
  .over { border-color: var(--hurt); }
</style>
