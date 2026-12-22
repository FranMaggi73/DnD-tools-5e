<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { api } from '$lib/api/api';
  import { fromDoc } from '$lib/api/firestore';
  import { userStore } from '$lib/stores/authStore';
  import type { Campaign, CampaignMembers, CampaignMember } from '$lib/types';
  import { headerTitle, invitationsOpen, pendingInvitations } from '$lib/stores/uiStore';
  import { validateCampaignName } from '$lib/utils/validation';
  import Avatar from '$lib/components/Avatar.svelte';
  import Dialog from '$lib/components/Dialog.svelte';
  import Icon from '$lib/components/Icon.svelte';
  
  // ===== NUEVO: Importar Firestore =====
  import { 
    getFirestore, 
    collection, 
    query, 
    where, 
    onSnapshot,
    doc,
    getDocs,
    getDoc
  } from 'firebase/firestore';
  import { app } from '$lib/firebase';

  headerTitle.set('Grimorio de Aventuras');

  // `activeEncounterId` lo mantiene el combate: indica si hay un encuentro en curso.
  type Table = { campaign: Campaign & { activeEncounterId?: string }; members: CampaignMembers };
  let campaignsWithMembers = $state<Table[]>([]);
  let loading = $state(true);
  let showCreateModal = $state(false);
  let newCampaign = $state({ name: '' });
  let error = $state('');
  let creating = $state(false);
  
  // Estados de validación
  let touched = $state(false);

  // ===== NUEVO: Listeners =====
  let campaignsUnsubscribe: (() => void) | null = null;
  const db = getFirestore(app);

  let validationError = $derived.by(() => {
    if (!touched) return '';
    const result = validateCampaignName(newCampaign.name);
    return result.valid ? '' : result.error || '';
  });

  let isValid = $derived(!validationError && newCampaign.name.trim());

  onMount(async () => {
    if (!$userStore) return;

  // ✅ NUEVO: Detectar si viene el parámetro action=create
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('action') === 'create') {
    showCreateModal = true;
    // Limpiar el parámetro de la URL
    window.history.replaceState({}, '', '/dashboard');
  }
    setupRealtimeListeners();
  });

  onDestroy(() => {
    if (campaignsUnsubscribe) campaignsUnsubscribe();
  });

    async function setupRealtimeListeners() {
    if (!$userStore) return;

    try {
      loading = true;
      error = '';

      const membersRef = collection(db, 'event_members');
      const membersQuery = query(
        membersRef,
        where('userId', '==', $userStore.uid)
      );

      campaignsUnsubscribe = onSnapshot(
        membersQuery,
        async (snapshot) => {
          try {
          const campaignIds = snapshot.docs.map(doc => doc.data().campaignId);

          if (campaignIds.length === 0) {
            campaignsWithMembers = [];
            loading = false;
            return;
          }

          const campaignEntries = await Promise.all(campaignIds.map(async (id) => {
            const snapshot = await getDoc(doc(db, 'events', id));
            return snapshot.exists() && !snapshot.data().deleted
              ? [id, fromDoc<Table['campaign']>(snapshot)] as const : null;
          }));
          const campaignsMap = new Map(campaignEntries.filter((entry) => entry !== null));
          const activeIds = campaignIds.filter(id => campaignsMap.has(id));

          // ✅ Obtener miembros en paralelo
          const membersPromises = activeIds.map(async (id) => {
            const membersSnapshot = await getDocs(
              query(
                collection(db, 'event_members'),
                where('campaignId', '==', id)
              )
            );

            const membersList = membersSnapshot.docs.map(entry => fromDoc<CampaignMember>(entry));

            let dm: CampaignMember | null = null;
            let players: CampaignMember[] = [];

            membersList.forEach(member => {
              if (member.role === 'dm') {
                dm = member;
              } else {
                players.push(member);
              }
            });

            return { campaignId: id, members: { dm, players } };
          });

          const membersResults = await Promise.all(membersPromises);
          const membersMap = new Map(
            membersResults.map(r => [r.campaignId, r.members])
          );

          // ✅ Combinar resultados
          campaignsWithMembers = campaignIds
            .map(id => {
              const campaign = campaignsMap.get(id);
              const members = membersMap.get(id);
              
              if (!campaign || !members) return null;
              
              return { campaign, members };
            })
            .filter(Boolean) as Table[];

          loading = false;
          } catch (cause: any) {
            campaignsWithMembers = [];
            error = cause.message;
            loading = false;
          }
        },
        (err) => {
          console.error('Error en listener de campañas:', err);
          error = err.message;
          loading = false;
        }
      );

    } catch (err: any) {
      error = err?.message ?? String(err);
      loading = false;
    }
  }

  function handleInputChange() {
    touched = true;
  }

  async function createCampaign() {
    touched = true;
    
    if (creating || !validateCampaignName(newCampaign.name).valid) return;

    creating = true;
    try {
      error = '';
      await api.createCampaign({ name: newCampaign.name.trim() });
      showCreateModal = false;
      newCampaign = { name: '' };
      touched = false;
    } catch (err: any) {
      error = err?.message ?? String(err);
    } finally {
      creating = false;
    }
  }

  function handleCloseModal() {
    error = '';
    showCreateModal = false;
    newCampaign = { name: '' };
    touched = false;
  }
</script>

<div class="mx-auto max-w-5xl p-3 sm:p-6">
  <div class="page-head">
    <h1>Mis campañas</h1>
    {#if campaignsWithMembers.length}<button type="button" onclick={() => (showCreateModal = true)} class="btn-gold"><Icon name="plus" />Crear campaña</button>{/if}
  </div>
  {#if error && !showCreateModal}<p class="notice mb-4" role="alert">{error}</p>{/if}

  {#if loading}
    <p class="flex items-center justify-center gap-3 py-20" role="status"><span class="loading loading-spinner loading-md"></span>Cargando tus campañas…</p>
  {:else if campaignsWithMembers.length === 0}
    <div class="parchment-sheet mx-auto max-w-xl p-6 text-center sm:p-10">
      <Icon name={$pendingInvitations ? 'mail' : 'book'} class="mx-auto mb-3 text-5xl" />
      {#if $pendingInvitations}
        <h2 class="mb-2 text-2xl">Te invitaron a una aventura</h2>
        <p class="mb-6">Tenés {$pendingInvitations === 1 ? 'una invitación' : `${$pendingInvitations} invitaciones`} sin responder.</p>
      {:else}
        <h2 class="mb-2 text-2xl">Todavía no tenés campañas</h2>
        <p class="mb-6">Creá una para dirigirla, o sumate a la de tu grupo con el código que te pasaron.</p>
      {/if}
      <div class="flex flex-wrap justify-center gap-3">
        <button type="button" data-invitations onclick={() => ($invitationsOpen = true)} class={$pendingInvitations ? 'btn-ink' : 'btn-quiet order-2'}>{$pendingInvitations ? 'Ver invitación' : 'Unirme con un código'}</button>
        <button type="button" onclick={() => (showCreateModal = true)} class={$pendingInvitations ? 'btn-quiet' : 'btn-ink'}>Crear campaña</button>
      </div>
    </div>
  {:else}
    <ul class="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
      {#each campaignsWithMembers as { campaign, members } (campaign.id)}
        {const players = $derived(members?.players ?? [])}
        {const mine = $derived(campaign.dmId === $userStore?.uid)}
        <li>
          <a class="campaign parchment-sheet" href={`/campaigns/${campaign.id}`}>
            <span class="flex-1">
              <strong class="name">{campaign.name}</strong>
              <span class="text-ink-soft">{mine ? 'La dirigís vos' : `Dirige ${members?.dm?.userName || campaign.dmName || 'el DM'}`}</span>
            </span>
            {#if campaign.activeEncounterId}<span class="fight"><Icon name="swords" />Hay un combate en curso</span>{/if}
            <span class="flex min-h-11 items-center gap-3">
              {#if players.length}
                <span class="faces" aria-hidden="true">
                  {#each players.slice(0, 5) as player}<span title={player.userName}><Avatar src={player.userPhoto} name={player.userName} /></span>{/each}
                </span>
                {players.length} {players.length === 1 ? 'jugador' : 'jugadores'}
              {:else}<span class="text-ink-soft">Sin jugadores todavía</span>{/if}
              <Icon name="right" class="ml-auto text-xl" />
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if showCreateModal}
  <Dialog title="Crear campaña" size="sm" busy={creating} onClose={handleCloseModal}>
    {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
    <label class="field">Nombre
      <input type="text" data-autofocus maxlength="100" bind:value={newCampaign.name} oninput={handleInputChange} onkeydown={(event) => { if (event.key === 'Enter') createCampaign(); }} placeholder="La mina perdida de Phandelver" class="input" aria-invalid={!!validationError} />
      {#if validationError}<span class="field-error">{validationError}</span>{:else}<small>Entre 3 y 100 caracteres. Vas a ser quien la dirige.</small>{/if}
    </label>
    {#snippet footer()}
      <button type="button" onclick={handleCloseModal} class="btn" disabled={creating}>Cancelar</button>
      <button type="button" onclick={createCampaign} class="btn btn-primary" disabled={!isValid || creating}>{creating ? 'Creando…' : 'Crear'}</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .campaign { display: flex; flex-direction: column; gap: 0.75rem; height: 100%; padding: 1rem 1.125rem 0.75rem; text-decoration: none; transition: background-color 0.15s; }
  .campaign:hover { background: #f2e5c4; }
  .campaign:focus-visible { outline: 3px solid var(--gold); outline-offset: 2px; }
  .name { display: block; font-size: 1.5rem; line-height: 1.2; overflow-wrap: anywhere; }
  .fight { display: flex; align-items: center; gap: 0.5rem; padding: 0.375rem 0.75rem; border-radius: 0.5rem; background: var(--gold); font-weight: 700; }
  .faces { display: flex; padding-left: 0.375rem; }
  .faces > span { width: 2.25rem; height: 2.25rem; margin-left: -0.375rem; border: 2px solid var(--parchment); border-radius: 50%; overflow: hidden; font-size: 0.875rem; }
</style>
