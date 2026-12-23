<!-- frontend/src/lib/components/ItemDetailModal.svelte -->
<script lang="ts">
  import type { InventoryItem } from '$lib/api/inventory';
  import type { CatalogSource } from '$lib/types';
  import { catalogApi } from '$lib/api/catalog';
  import { open5eInventoryApi, type Open5eItem } from '$lib/api/inventory';
  import { armorDexterity, armorValue, attunementText, categoryLabel, formatGold, isMagicalItem, itemType, rarityLabel, weaponDamage } from '$lib/utils/itemLabels';
  import Dialog from './Dialog.svelte';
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
  {const weapon = $derived(item.weaponData)}
  {const armor = $derived(item.armorData)}
  <Dialog title={item.name} subtitle={[itemType(item.type).one, item.unidentified && 'sin identificar', item.rarity && rarityLabel(item.rarity).toLowerCase(), isMagicalItem(item) && 'mágico', attunementText(item)].filter(Boolean).join(', ')} closeOnBackdrop {onClose}>
    <div class="space-y-4">
      <div class="figures">
        {#if weapon}
          <div class="col-span-2"><small>{weapon.properties?.twoHanded ? 'Daño a dos manos' : 'Daño'}</small><strong>{weaponDamage(weapon)}</strong></div>
          {#if weapon.properties?.versatile}<div class="col-span-2"><small>A dos manos</small><strong>{weaponDamage(weapon, weapon.properties.versatile)}</strong></div>{/if}
          {#if weapon.properties?.range}<div class="col-span-2"><small>Alcance</small><strong>{weapon.properties.range.normal}{weapon.properties.range.max !== weapon.properties.range.normal ? `/${weapon.properties.range.max}` : ''} pies</strong></div>{/if}
        {/if}
        {#if armor}
          <div><small>CA</small><strong>{armorValue(armor)}</strong></div>
          {#if armor.strengthRequirement}<div><small>Fuerza mínima</small><strong>{armor.strengthRequirement}</strong></div>{/if}
        {/if}
        <div><small>Cantidad</small><strong>{item.quantity}</strong></div>
        {#if item.value > 0}<div><small>{item.quantity > 1 ? 'Valor de cada uno' : 'Valor'}</small><strong>{formatGold(item.value)} po</strong></div>{/if}
      </div>
      {#if weapon}
        <p><strong>{categoryLabel(weapon.weaponType)}.</strong> {[weapon.properties?.light && 'Ligera', weapon.properties?.finesse && 'Sutil', weapon.properties?.thrown && 'Arrojadiza', weapon.properties?.twoHanded && 'A dos manos', weapon.properties?.versatile && 'Versátil', weapon.properties?.reach && 'Alcance', weapon.properties?.loading && 'Recarga', weapon.properties?.heavy && 'Pesada', weapon.properties?.ammunition && 'Munición'].filter(Boolean).join(', ')}{#if weapon.magicBonus}. El +{weapon.magicBonus} mágico vale para el ataque y el daño.{/if}</p>
      {/if}
      {#if armor && armor.armorType !== 'Shield'}
        <p><strong>{categoryLabel(armor.armorType)}.</strong> {armorDexterity(armor.armorType)}{#if armor.stealthDisadvantage} Da desventaja en Sigilo.{/if}</p>
      {/if}
      {#if item.description}<p class="whitespace-pre-wrap break-words">{item.description}</p>{/if}
      {#if sourceRecord?.desc && sourceRecord.desc !== item.description}
        <details class="fold"><summary>Descripción original del catálogo</summary><p class="whitespace-pre-wrap break-words">{open5eInventoryApi.cleanDescription(sourceRecord.desc, 100000)}</p></details>
      {/if}
      {#if item.open5eSlug}<p class="text-ink-soft"><a class="link" href={catalogSource ? `/sources#${catalogSource.key}` : '/sources'}>{catalogSource ? `${catalogSource.name}, ${catalogSource.edition}` : 'Fuentes y licencias del catálogo'}</a></p>{/if}
    </div>
  </Dialog>
{/if}
