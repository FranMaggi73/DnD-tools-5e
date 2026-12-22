<script lang="ts">
  import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { activityAuthor, type ActivityEntry } from '$lib/rules/tablePlay';
  import type { CampaignMember } from '$lib/types';
  interface Props {
    campaignId: string;
    isDM?: boolean;
  }

  let { campaignId, isDM = false }: Props = $props();
  let rows = $state<ActivityEntry[]>([]);
  let error = $state('');
  let members = $state<CampaignMember[] | null>(null);
  $effect(() => {
    members = null;
    return onSnapshot(
      query(collection(db, 'event_members'), where('campaignId', '==', campaignId)),
      (snapshot) => {
        members = snapshot.docs.map((d) => fromDoc<CampaignMember>(d));
      },
      (cause) => (error = cause.message),
    );
  });
  $effect(() => {
    const constraints = [
      where('campaignId', '==', campaignId),
      ...(!isDM ? [where('visibility', '==', 'public')] : []),
      orderBy('createdAt', 'desc'),
      limit(100),
    ];
    return onSnapshot(
      query(collection(db, 'campaign_activity'), ...constraints),
      (snapshot) => {
        rows = snapshot.docs.map((d) => fromDoc<ActivityEntry>(d));
        error = '';
      },
      (cause) => (error = cause.message),
    );
  });
  const date = (value: string) => {
    const d = new Date(value);
    return Number.isFinite(d.getTime())
      ? d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
      : 'Sincronizando…';
  };
</script>

<section class="parchment-sheet p-4">
  <h3 class="group-title">Bitácora</h3>
  {#if error}<p role="alert" class="notice">{error}</p>{/if}
  {#if !rows.length}<p>Todavía no hay movimientos.</p>{/if}
  <div class="max-h-96 overflow-y-auto">
    {#each rows as row}
      <article class="border-t border-ink/20 py-2">
        <p class="break-words">{row.message}</p>
        <p class="text-ink-soft">{members ? activityAuthor(row, members) : '…'}, {date(row.createdAt)}{row.visibility === 'dm' ? '. Solo la ve el DM' : ''}</p>
      </article>
    {/each}
  </div>
</section>
