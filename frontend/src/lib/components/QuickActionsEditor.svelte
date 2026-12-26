<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { initialQuick, isReady, MAX_QUICK, resolveQuick, type QuickTarget } from '$lib/rules/quickActions';
  import type { Character } from '$lib/types';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  interface Props {
    character: Character;
    targets: QuickTarget[];
    chosen: QuickTarget[];
    nameOf: (target: QuickTarget) => string;
    keyOf: (target: QuickTarget) => string;
    onClose: () => void;
  }

  let { character, targets, chosen, nameOf, keyOf, onClose }: Props = $props();
  const saved = untrack(() => character.build?.quick);
  let draft = $state(untrack(() => chosen.map(keyOf)));
  /** Sigue la selección inicial: no se guarda ninguna lista. */
  let automatic = $state(!saved);
  let busy = $state(false);
  let error = $state('');
  let said = $state('');
  let list = $state<HTMLElement>();
  let byKey = $derived(new Map(targets.map((target) => [keyOf(target), target])));
  // Lo que se borre mientras está abierta también sale de acá.
  let picked = $derived(draft.flatMap((key) => byKey.get(key) ?? []));
  let groups = $derived(([['attack', m.characters.attacks.title], ['spell', m.characters.spells.title], ['pool', m.activity.counters.title]] as const)
    .map(([kind, label]) => ({ label, targets: targets.filter((target) => target.kind === kind && isReady(target) && !draft.includes(keyOf(target))) }))
    .filter((group) => group.targets.length));
  let full = $derived(picked.length >= MAX_QUICK);

  function change(next: string[], text: string) {
    draft = next;
    automatic = false;
    said = text;
  }
  async function move(index: number, step: 1 | -1) {
    const next = picked.map(keyOf);
    const target = index + step;
    if (!(target in next)) return;
    [next[index], next[target]] = [next[target], next[index]];
    change(next, m.characters.quick.moved(nameOf(picked[index]), target + 1, next.length));
    // El foco sigue a la acción que se movió, para poder seguir tocando la misma flecha.
    await tick();
    const [up, down] = list?.children[target]?.querySelectorAll<HTMLButtonElement>('[data-move]') ?? [];
    const [same, other] = step < 0 ? [up, down] : [down, up];
    (same?.disabled ? other : same)?.focus();
  }
  async function remove(index: number) {
    const name = nameOf(picked[index]);
    change(picked.map(keyOf).filter((_, place) => place !== index), m.characters.quick.removed(name));
    await tick();
    (list?.children[Math.min(index, picked.length - 1)]?.querySelector<HTMLButtonElement>('[data-remove]') ?? list)?.focus();
  }
  function restore() {
    draft = resolveQuick(initialQuick(targets), targets).map(keyOf);
    automatic = true;
    said = m.characters.quick.restored;
  }
  async function save() {
    if (busy) return;
    if (automatic && !saved) return onClose();
    busy = true;
    error = '';
    try {
      await api.setQuickActions(character.id, automatic ? null : picked.map(({ action }) => action));
      onClose();
    } catch (cause) {
      error = errorText(cause, m.characters.saveFailed);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={m.characters.quick.title} subtitle={character.name} size="md" layer={70} {busy} {onClose}>
  <div class="space-y-5">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <p class="sr-only" role="status">{said}</p>
    <section>
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 class="group-title mb-0">{m.characters.quick.chosen(picked.length, MAX_QUICK)}</h3>
        <button type="button" class="btn-quiet" disabled={busy || automatic} onclick={restore}><Icon name="restart" />{m.characters.quick.initial}</button>
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <ul class="mt-2" bind:this={list} tabindex="-1">
        {#each picked as target, index (keyOf(target))}
          {const name = $derived(nameOf(target))}
          <li>
            <span class="name"><strong>{name}</strong>{#if !isReady(target)}<small>{m.characters.quick.unprepared}</small>{/if}</span>
            <button type="button" class="btn-icon" data-move aria-label={m.characters.quick.up(name)} disabled={busy || !index} onclick={() => move(index, -1)}><Icon name="up" /></button>
            <button type="button" class="btn-icon" data-move aria-label={m.characters.quick.down(name)} disabled={busy || index === picked.length - 1} onclick={() => move(index, 1)}><Icon name="down" /></button>
            <button type="button" class="btn-icon" data-remove aria-label={m.characters.quick.remove(name)} disabled={busy} onclick={() => remove(index)}><Icon name="close" /></button>
          </li>
        {:else}<li><span class="name text-ink-soft">{m.characters.quick.empty}</span></li>{/each}
      </ul>
    </section>
    {#if full}<p class="text-ink-soft">{m.characters.quick.full(MAX_QUICK)}</p>{/if}
    {#each groups as group}
      <section>
        <h3 class="group-title">{group.label}</h3>
        <ul>
          {#each group.targets as target (keyOf(target))}
            {const name = $derived(nameOf(target))}
            <li><button type="button" class="row-button add" aria-label={m.characters.quick.add(name)} disabled={busy || full} onclick={() => change([...picked.map(keyOf), keyOf(target)], m.characters.quick.added(name))}><span class="name"><strong>{name}</strong>{#if target.kind === 'spell'}<small>{target.spell.level ? m.builder.spells.level(target.spell.level) : m.builder.spells.cantrip}</small>{/if}</span><Icon name="plus" /></button></li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={busy} onclick={save}>{busy ? m.builder.form.saving : m.builder.form.save}</button>
  {/snippet}
</Dialog>

<style>
  ul:focus { outline: none; }
  li { display: flex; align-items: center; min-height: 3rem; border-top: 1px solid var(--rule); }
  .name { flex: 1; min-width: 0; line-height: 1.2; overflow-wrap: anywhere; }
  .name small { display: block; color: var(--ink-soft); font-size: 0.9375rem; }
  .add { display: flex; align-items: center; gap: 0.75rem; padding-inline: 0 0.75rem; }
  .add:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
