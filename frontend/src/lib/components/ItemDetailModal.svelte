<!-- frontend/src/lib/components/ItemDetailModal.svelte -->
<script lang="ts">
  import { m } from '$lib/i18n';
  import { itemDescription, itemName } from '$lib/api/catalogText';
  import type { InventoryItem } from '$lib/api/inventory';
  import type { CatalogSource } from '$lib/types';
  import { catalogApi } from '$lib/api/catalog';
  import type { Open5eItem } from '$lib/api/inventory';
  import { armorDexterity, armorValue, attunementText, categoryLabel, formatGold, isMagicalItem, itemType, rarityLabel, weaponDamage } from '$lib/utils/itemLabels';
  import CatalogText from './CatalogText.svelte';
  import Dialog from './Dialog.svelte';
  import EnglishOnly from './EnglishOnly.svelte';
  let catalogSource:CatalogSource|null=$state(null);
  let sourceRecord:Open5eItem|null=$state(null);
  let loadedSlug='';
  async function loadReference(slug:string) {
    try {
      const source=await catalogApi.sourceForItem(slug);
      if(loadedSlug!==slug) return;
      catalogSource=source;
      for(const category of ['magicitems','weapons','armor','gear']) {
        try { const record=await catalogApi.getItem(slug,category); if(loadedSlug===slug) sourceRecord=record; break; } catch{}
      }
    } catch { /* The saved inventory remains usable without catalog access. */ }
  }

  interface Props {
    isOpen?: boolean;
    item?: InventoryItem | null;
    onClose?: () => void;
  }

  let { isOpen = false, item = null, onClose }: Props = $props();

  type Properties = keyof typeof m.inventory.detail.properties;
  const PROPERTIES: Properties[] = ['light', 'finesse', 'thrown', 'twoHanded', 'versatile', 'reach', 'loading', 'heavy', 'ammunition'];
  let slug = $derived(isOpen && item ? item.open5eSlug || '' : null);
  $effect(() => {
    if (slug === null || slug === loadedSlug) return;
    loadedSlug = slug;
    catalogSource = null;
    sourceRecord = null;
    if (slug) loadReference(slug);
  });
</script>

{#if isOpen && item}
  {const description = $derived(sourceRecord && item.description ? itemDescription(item.description, sourceRecord) : item.description)}
  {const weapon = $derived(item.weaponData)}
  {const armor = $derived(item.armorData)}
  <Dialog title={itemName(item)} subtitle={[itemType(item.type).one, item.unidentified && m.rules.items.unidentified, item.rarity && rarityLabel(item.rarity).toLowerCase(), isMagicalItem(item) && m.rules.items.magical, attunementText(item)].filter(Boolean).join(m.rules.items.separator)} closeOnBackdrop {onClose}>
    <div class="space-y-4">
      <div class="figures">
        {#if weapon}
          <div class="col-span-2"><small>{weapon.properties?.twoHanded ? m.inventory.detail.twoHandedDamage : m.inventory.detail.damage}</small><strong>{weaponDamage(weapon)}</strong></div>
          {#if weapon.properties?.versatile}<div class="col-span-2"><small>{m.inventory.detail.twoHanded}</small><strong>{weaponDamage(weapon, weapon.properties.versatile)}</strong></div>{/if}
          {#if weapon.properties?.range}<div class="col-span-2"><small>{m.inventory.detail.range}</small><strong>{m.inventory.detail.feet(`${weapon.properties.range.normal}${weapon.properties.range.max !== weapon.properties.range.normal ? `/${weapon.properties.range.max}` : ''}`)}</strong></div>{/if}
        {/if}
        {#if armor}
          <div><small>{m.inventory.detail.armorClass}</small><strong>{armorValue(armor)}</strong></div>
          {#if armor.strengthRequirement}<div><small>{m.inventory.detail.strength}</small><strong>{armor.strengthRequirement}</strong></div>{/if}
        {/if}
        <div><small>{m.inventory.detail.quantity}</small><strong>{item.quantity}</strong></div>
        {#if item.value > 0}<div><small>{item.quantity > 1 ? m.inventory.detail.valueEach : m.inventory.detail.value}</small><strong>{m.rules.items.gold(formatGold(item.value))}</strong></div>{/if}
      </div>
      {#if weapon}
        <p><strong>{categoryLabel(weapon.weaponType)}{m.inventory.detail.stop}</strong>{PROPERTIES.filter((key) => weapon.properties?.[key]).map((key) => m.inventory.detail.properties[key]).join(m.rules.items.separator)}{#if weapon.magicBonus}{m.inventory.detail.stop}{m.inventory.detail.magicBonus(weapon.magicBonus)}{/if}</p>
      {/if}
      {#if armor && armor.armorType !== 'Shield'}
        <p><strong>{categoryLabel(armor.armorType)}{m.inventory.detail.stop}</strong>{armorDexterity(armor.armorType)}{#if armor.stealthDisadvantage}{' '}{m.inventory.detail.stealth}{/if}</p>
      {/if}
      {#if description && description !== item.description}<CatalogText text={description} />{:else if description}<p class="whitespace-pre-wrap break-words">{description}</p>{/if}
      {#if sourceRecord?.desc && sourceRecord.desc !== item.description}
        <details class="fold"><summary>{m.inventory.detail.original}</summary><CatalogText text={sourceRecord.desc} /></details>
      {/if}
      {#if item.open5eSlug}<p class="text-ink-soft"><a class="link" href={catalogSource ? `/sources#${catalogSource.key}` : '/sources'}>{catalogSource ? `${catalogSource.name}, ${catalogSource.edition}` : m.inventory.detail.sources}</a></p>{/if}
      {#if sourceRecord}<EnglishOnly kind="items" entryKey={sourceRecord.slug} />{/if}
    </div>
  </Dialog>
{/if}
