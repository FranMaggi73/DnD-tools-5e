<script lang="ts">
  import { api } from '$lib/api/api';
  import { inventoryApi, type InventoryItem } from '$lib/api/inventory';
  import { armorClass, armorClassText, isShield } from '$lib/rules/armorClass';
  import type { Character } from '$lib/types';
  import Icon from './Icon.svelte';
  interface Props {
    character: Character;
    items: InventoryItem[];
    editable?: boolean;
  }

  let { character, items, editable = false }: Props = $props();
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let editing = $state(false);
  let draft = $state<number | null>(0);
  let extra = $derived(character.build?.armorExtra || 0);
  let wearable = $derived(items.filter((item) => item.armorData).sort((a, b) => Number(!!b.equipped) - Number(!!a.equipped) || Number(isShield(a)) - Number(isShield(b)) || a.name.localeCompare(b.name, 'es')));
  let result = $derived(armorClass(character, wearable, extra));
  let dressed = $derived(wearable.some((item) => item.equipped));

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    error = notice = '';
    try {
      await action();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
  const equip = (item: InventoryItem) => run(async () => {
    const { pending } = await inventoryApi.equipItem(item.id, !item.equipped);
    if (pending) notice = 'Está en combate: la CA de ahora la cambia el DM. Cuando termine, acá mismo se pasa a la ficha.';
  });
  const saveExtra = () => run(async () => {
    await api.setArmorClass(character.id, armorClass(character, wearable, draft!).value, draft!);
    editing = false;
  });
</script>

{#if wearable.length || extra}
  <section class="panel" aria-label="Armadura">
    <div class="flex items-center gap-2">
      <h3 class="group-title mb-0 grow">Armadura: CA {result.value}</h3>
      {#if editable}<button type="button" class="btn-icon -my-2 -mr-1" aria-label="Sumar otros bonos a la CA" title="Otros bonos a la CA" aria-expanded={editing} onclick={() => { draft = extra; editing = !editing; }}><Icon name="edit" /></button>{/if}
    </div>
    <p class="text-ink-soft">{armorClassText(result)}</p>
    {#each result.notes as note}<p>{note}</p>{/each}
    {#if error}<p class="notice my-2" role="alert">{error}</p>{/if}
    {#if notice}<p class="notice my-2" role="status">{notice}</p>{/if}
    {#if character.armorClass !== result.value && (dressed || extra)}
      <p class="my-2 flex flex-wrap items-center gap-2">La ficha dice {character.armorClass}.{#if editable}<button type="button" class="btn btn-xs" disabled={busy} onclick={() => run(() => api.setArmorClass(character.id, result.value, extra))}>Usar {result.value}</button>{/if}</p>
    {/if}
    {#if editing}
      <form class="my-2 flex flex-wrap items-end gap-2" onsubmit={(event) => { event.preventDefault(); saveExtra(); }}>
        <label class="field w-40">Otros bonos<input type="number" inputmode="numeric" min="-10" max="20" class="input" bind:value={draft} /></label>
        <button type="submit" class="btn btn-primary" disabled={busy || !Number.isInteger(draft) || draft! < -10 || draft! > 20}>Guardar</button>
        <p class="basis-full text-ink-soft">Lo que la app no sabe sola: un anillo de protección, la especie o un conjuro que dura todo el día. Al guardar, la ficha pasa a usar esta CA.</p>
      </form>
    {/if}
    <ul class="mt-1">
      {#each wearable as item (item.id)}
        <li class="flex items-center justify-between gap-2 border-t border-ink/20 py-1">
          <span class={['min-w-0 break-words', item.equipped && 'font-bold']}>{item.name}</span>
          {#if editable}<button type="button" class="btn btn-xs shrink-0" aria-pressed={!!item.equipped} aria-label={`${item.equipped ? 'Quitarse' : 'Ponerse'} ${item.name}`} disabled={busy} onclick={() => equip(item)}>{item.equipped ? 'Quitarse' : 'Ponerse'}</button>
          {:else}<span class="shrink-0 text-ink-soft">{item.equipped ? 'La lleva puesta' : 'Guardada'}</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
