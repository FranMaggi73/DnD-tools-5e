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

<section class="card-parchment p-3 space-y-2 text-neutral">
  <h3 class="font-medieval font-bold">Bitácora</h3>
  <p class="text-xs">Últimos 100 movimientos registrados. Las entradas privadas solo las ve el DM.</p>
  {#if error}<p role="alert" class="text-error text-sm">{error}</p>{/if}{#if !rows.length}<p class="text-sm">
      Todavía no hay movimientos registrados.
    </p>{/if}
  <div class="max-h-96 overflow-y-auto">
    {#each rows as row}<article class="border-t border-primary/20 py-2">
        <p class="text-sm break-words">{row.message}</p>
        <p class="text-xs opacity-70">
          {members ? activityAuthor(row, members) : '…'} · {date(row.createdAt)}{row.visibility === 'dm'
            ? ' · Privado del DM'
            : ''}
        </p>
      </article>{/each}
  </div>
</section>
