<script lang="ts">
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
  let busy = $state(false);
  let error = $state('');
  async function leave() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.leaveForm(character.id);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
</script>

{#if form}
  <div class={['panel form', over && 'over']} role="status">
    <Icon name="moon" class="text-xl" />
    <p class="min-w-0 flex-1 basis-52">
      <strong>{over ? `La forma de ${form.name} terminó: ${over}.` : `Con forma de ${form.name}`}</strong>
      {#if !over}<span class="block text-ink-soft">{form.kind === 'wild' ? 'Conserva su Inteligencia, Sabiduría y Carisma.' : 'Sus números son los de la bestia.'} {castingNote(character)}{#if form.bound}{' '}Al quedarse sin vida temporal, vuelve.{/if}</span>{/if}
    </p>
    {#if canChange}<button type="button" class={['btn', over && 'btn-primary']} disabled={busy} onclick={leave}><Icon name="undo" />Volver a {character.name}</button>{/if}
    {#if error}<p class="notice w-full" role="alert">{error}</p>{/if}
  </div>
{/if}

<style>
  .form { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; }
  .form > :global(.icon) { align-self: flex-start; margin-top: 0.15rem; }
  .over { border-color: var(--hurt); }
</style>
