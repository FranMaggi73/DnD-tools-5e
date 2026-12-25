<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { formatDate } from '$lib/i18n/format';
  import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { activityText } from '$lib/rules/activity';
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
      (cause) => (error = errorText(cause, m.activity.failed)),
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
      (cause) => (error = errorText(cause, m.activity.failed)),
    );
  });
  const date = (value: string) => {
    const d = new Date(value);
    return Number.isFinite(d.getTime())
      ? formatDate(d, { dateStyle: 'short', timeStyle: 'short' })
      : m.activity.syncing;
  };
  const byline = (row: ActivityEntry) => (row.visibility === 'dm' ? m.activity.bylineDm : m.activity.byline)(members ? activityAuthor(row, members) : '…', date(row.createdAt));
</script>

<section class="parchment-sheet p-4">
  <h3 class="group-title">{m.activity.title}</h3>
  {#if error}<p role="alert" class="notice">{error}</p>{/if}
  {#if !rows.length}<p>{m.activity.none}</p>{/if}
  <div class="max-h-96 overflow-y-auto">
    {#each rows as row}
      <article class="border-t border-ink/20 py-2">
        <p class="break-words">{activityText(row)}</p>
        <p class="text-ink-soft">{byline(row)}</p>
      </article>
    {/each}
  </div>
</section>
