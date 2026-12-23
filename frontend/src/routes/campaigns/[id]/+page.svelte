<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import { fromDoc } from '$lib/api/firestore';
  import { headerTitle } from '$lib/stores/uiStore';
  import Avatar from '$lib/components/Avatar.svelte';
  import Dialog from '$lib/components/Dialog.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import Menu from '$lib/components/Menu.svelte';
  import RestoreDialog from '$lib/components/RestoreDialog.svelte';
  import { saveBackup } from '$lib/utils/download';
  import type { Campaign, CampaignMembers, CampaignMember, InvitationLink } from '$lib/types';
  
  // ===== NUEVO: Importar Firestore =====
  import { getFirestore, doc, onSnapshot, collection, query, where } from 'firebase/firestore';
  import { app } from '$lib/firebase';

  // `activeEncounterId` lo mantiene el combate: indica si hay un encuentro en curso.
  let campaign = $state<(Campaign & { activeEncounterId?: string }) | null>(null);
  let members = $state<CampaignMembers | null>(null);
  let loading = $state(true);
  let error = $state('');
  function formatDate(value: string | undefined, fallback = 'fecha no disponible') {
    if (!value) return fallback;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? fallback : date.toLocaleDateString('es-AR');
  }
  
  // Modales
  let showInviteModal = $state(false);
  let showDeleteModal = $state(false);
  let showRestore = $state(false);
  let saving = $state(false);
  let inviteEmail = $state('');
  let inviting = $state(false);
  let invited = $state('');
  let deleting = $state(false);
  let activeInviteTab = $state<'email' | 'link'>('email');
  let linkConfig = $state({ maxUses: 10, expiresIn: 7 });
  let generatedLink = $state<InvitationLink | null>(null);
  let generatingLink = $state(false);
  let activeLinks = $state<InvitationLink[]>([]);
  let copiedLink = $state('');

  // ===== NUEVO: Listeners =====
  let campaignUnsubscribe: (() => void) | null = null;
  let membersUnsubscribe: (() => void) | null = null;
  const db = getFirestore(app);

  onMount(async () => {
    setupRealtimeListeners();
  });

  onDestroy(() => {
    if (campaignUnsubscribe) campaignUnsubscribe();
    if (membersUnsubscribe) membersUnsubscribe();
  });

    async function loadActiveLinks() {
    try {
      activeLinks = await api.invitationLinks.list(campaignId);
    } catch (err: any) {
      console.error('Error loading links:', err);
    }
  }

  async function handleGenerateLink() {
    try {
      generatingLink = true;
      error = '';
      generatedLink = await api.invitationLinks.generate(campaignId, linkConfig);
      await loadActiveLinks();
    } catch (err: any) {
      error = err.message;
    } finally {
      generatingLink = false;
    }
  }

  async function handleDeactivateLink(code: string) {
    if (!confirm('¿Desactivar este enlace? Quien lo tenga ya no va a poder usarlo.')) return;
    
    try {
      await api.invitationLinks.deactivate(code);
      await loadActiveLinks();
      if (generatedLink?.code === code) {
        generatedLink = null;
      }
    } catch (err: any) {
      error = err.message;
    }
  }

function getInviteURL(code: string | null | undefined): string {
  if (!code) return '';
  return `${window.location.origin}/join/${code}`;
}

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copiedLink = text;
      setTimeout(() => (copiedLink = ''), 2000);
    } catch (err) {
      console.error('Error copying to clipboard:', err);
    }
  }

  function setupRealtimeListeners() {
    try {
      loading = true;

      // ===== LISTENER: Campaña =====
      const campaignRef = doc(db, 'events', campaignId);
      
      campaignUnsubscribe = onSnapshot(
        campaignRef,
        (snapshot) => {
          if (snapshot.exists() && !snapshot.data().deleted) {
            campaign = fromDoc<Campaign & { activeEncounterId?: string }>(snapshot);
            headerTitle.set(campaign.name);
          } else {
            error = 'Campaña no encontrada';
            campaign = null;
          }
          loading = false;
        },
        (err) => {
          console.error('Error en listener de campaña:', err);
          error = err.message;
          campaign = null;
          members = null;
          loading = false;
        }
      );

      // ===== LISTENER: Miembros =====
      const membersRef = collection(db, 'event_members');
      const membersQuery = query(
        membersRef,
        where('campaignId', '==', campaignId)
      );

      membersUnsubscribe = onSnapshot(
        membersQuery,
        (snapshot) => {
          const membersList = snapshot.docs.map(entry => fromDoc<CampaignMember>(entry));

          let dm: CampaignMember | null = null;
          let players: CampaignMember[] = [];

          membersList.forEach(member => {
            if (member.role === 'dm') {
              dm = member;
            } else {
              players.push(member);
            }
          });

          members = { dm, players };
        },
        (err) => {
          console.error('Error en listener de miembros:', err);
          error = err.message;
        }
      );

    } catch (err: any) {
      error = err.message;
      loading = false;
    }
  }

  function closeInvite() {
    showInviteModal = false;
    inviteEmail = '';
    invited = '';
    activeInviteTab = 'email';
    generatedLink = null;
    error = '';
  }

  async function handleInvite() {
    if (inviting || !inviteEmail.trim()) return;
    
    try {
      inviting = true;
      error = '';
      await api.invitePlayer(campaignId, inviteEmail.trim());
      invited = inviteEmail.trim();
      inviteEmail = '';
    } catch (err: any) {
      error = err.message;
    } finally {
      inviting = false;
    }
  }

  async function handleRemovePlayer(userId: string, userName: string) {
    if (!confirm(`¿Quitar a ${userName} de la campaña?`)) return;
    
    try {
      await api.removePlayer(campaignId, userId);
      // ✅ El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message;
    }
  }

  async function downloadCampaign() {
    if (saving || !campaign) return;
    saving = true;
    error = '';
    try {
      saveBackup(await api.exportCampaign(campaignId), campaign.name);
    } catch (err: any) {
      error = err.message;
    } finally {
      saving = false;
    }
  }

  async function handleDeleteCampaign() {
    if (!campaign || deleting) return;

    deleting = true;
    error = '';
    try {
      await api.deleteCampaign(campaignId);
      showDeleteModal = false;
      goto('/dashboard');
    } catch (err: any) {
      error = err.message;
    } finally {
      deleting = false;
    }
  }
  let campaignId = $derived($page.params.id || '');
  let isDM = $derived(campaign && $userStore && campaign.dmId === $userStore.uid);
    // Cargar links activos cuando se abre el modal
  $effect(() => {
    if (showInviteModal && activeInviteTab === 'link') {
      untrack(loadActiveLinks);
    }
  });
</script>

{#snippet person(photo: string | undefined, name: string | undefined, detail: string)}
  <span class="face"><Avatar src={photo} name={name} /></span>
  <span class="min-w-0 flex-1"><strong class="block text-lg leading-tight break-words">{name}</strong><span class="text-ink-soft">{detail}</span></span>
{/snippet}

<div class="mx-auto max-w-4xl p-3 sm:p-6">
  {#if error && !showInviteModal && !showDeleteModal}<p class="notice mb-4" role="alert">{error}<button type="button" class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label="Cerrar aviso" onclick={() => (error = '')}><Icon name="close" /></button></p>{/if}

  {#if loading}
    <p class="flex items-center justify-center gap-3 py-20" role="status"><span class="loading loading-spinner loading-md"></span>Cargando la campaña…</p>
  {:else if campaign}
    <div class="page-head">
      <h1>{campaign.name}</h1>
      {#if isDM}
        <Menu label="Opciones de la campaña">
          <button type="button" onclick={downloadCampaign}><Icon name="download" />Descargar una copia</button>
          <button type="button" onclick={() => (showRestore = true)}><Icon name="upload" />Cargar una copia…</button>
          <button type="button" class="danger" onclick={() => (showDeleteModal = true)}><Icon name="trash" />Eliminar la campaña</button>
        </Menu>
      {/if}
    </div>

    {#if saving}<p class="mb-4 flex items-center gap-3 text-[#ecdcb6]" role="status"><span class="loading loading-spinner loading-sm"></span>Preparando la copia…</p>{/if}
    {#if campaign.activeEncounterId}
      <a href={`/campaigns/${campaignId}/combat`} class="fight"><Icon name="swords" class="text-2xl" /><span class="flex-1">Hay un combate en curso</span>Entrar<Icon name="right" /></a>
    {/if}
    <div class="mb-5 flex flex-wrap gap-2 text-[#ecdcb6]">
      {#if isDM}
        {#if !campaign.activeEncounterId}<a href={`/campaigns/${campaignId}/combat`} class="btn-gold"><Icon name="swords" />Preparar un combate</a>{/if}
        <button type="button" onclick={() => (showInviteModal = true)} class="btn-quiet"><Icon name="mail" />Invitar jugadores</button>
      {:else}
        <a href={`/campaigns/${campaignId}/characters`} class={campaign.activeEncounterId ? 'btn-quiet' : 'btn-gold'}><Icon name="hero" />Mi personaje</a>
      {/if}
    </div>

    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">En la mesa</h2>
      <ul>
        <li class="flex items-center gap-3 border-t border-ink/20 py-3">
          {@render person(members?.dm?.userPhoto || campaign.dmPhoto, members?.dm?.userName || campaign.dmName, 'Dirige la campaña')}
        </li>
        {#each members?.players ?? [] as player (player.userId)}
          <li class="flex items-center gap-3 border-t border-ink/20 py-3">
            {@render person(player.userPhoto, player.userName, `Juega desde el ${formatDate(player.joinedAt)}`)}
            {#if isDM}
              <Menu label={`Opciones de ${player.userName}`}><a href={`/campaigns/${campaignId}/notes?para=${player.userId}`}><Icon name="quill" />Mandar una nota</a><button type="button" class="danger" onclick={() => handleRemovePlayer(player.userId, player.userName)}><Icon name="exit" />Quitar de la campaña</button></Menu>
            {/if}
          </li>
        {/each}
        {#if members && !members.players.length}<li class="border-t border-ink/20 py-4">{isDM ? 'Todavía no hay jugadores. Invitalos por mail o con un enlace.' : 'Todavía no se sumaron otros jugadores.'}</li>{/if}
      </ul>
      <p class="border-t border-ink/20 py-3 text-ink-soft">Campaña creada el {formatDate(campaign.createdAt)}.</p>
    </section>
  {/if}
</div>

{#if showInviteModal}
  <Dialog title="Invitar jugadores" busy={inviting} onClose={closeInvite}>
    {#snippet top()}
      <div class="segmented" role="tablist" aria-label="Forma de invitar">
        <button type="button" role="tab" aria-selected={activeInviteTab === 'email'} onclick={() => (activeInviteTab = 'email')}><Icon name="mail" />Por mail</button>
        <button type="button" role="tab" aria-selected={activeInviteTab === 'link'} onclick={() => (activeInviteTab = 'link')}><Icon name="link" />Con un enlace</button>
      </div>
    {/snippet}
    {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
    {#if activeInviteTab === 'email'}
      <form class="space-y-3" onsubmit={(event) => { event.preventDefault(); handleInvite(); }}>
        <label class="field">Cuenta de Google del jugador
          <input type="email" data-autofocus bind:value={inviteEmail} oninput={() => (invited = '')} placeholder="nombre@gmail.com" class="input" />
          <small>No se manda ningún mail: la invitación le aparece en la app, en el sobre de arriba, cuando entra con esa cuenta.</small>
        </label>
        {#if invited}<p class="flex items-center gap-2 font-bold text-heal" role="status"><Icon name="check" />Listo, invitaste a {invited}.</p>{/if}
        <button type="submit" class="btn btn-primary" disabled={!inviteEmail.trim() || inviting}>{inviting ? 'Invitando…' : 'Invitar'}</button>
      </form>
    {:else}
      <div class="space-y-4">
        <p>Quien abra el enlace puede sumarse a la campaña con su cuenta de Google.</p>
        <div class="grid grid-cols-2 gap-3">
          <label class="field">Sirve para<select bind:value={linkConfig.maxUses} class="select"><option value={1}>1 persona</option><option value={5}>5 personas</option><option value={10}>10 personas</option><option value={25}>25 personas</option><option value={-1}>Sin límite</option></select></label>
          <label class="field">Vence en<select bind:value={linkConfig.expiresIn} class="select"><option value={1}>1 día</option><option value={7}>7 días</option><option value={14}>14 días</option><option value={30}>30 días</option></select></label>
        </div>
        <button type="button" onclick={handleGenerateLink} class="btn btn-primary" disabled={generatingLink}><Icon name="link" />{generatingLink ? 'Creando…' : 'Crear enlace'}</button>
        {#if activeLinks.length}
          <div>
            <h3 class="group-title">Enlaces activos</h3>
            <ul>
              {#each activeLinks as link (link.code)}
                {const url = $derived(getInviteURL(link.code))}
                <li class="flex items-center gap-2 border-t border-ink/20 py-2" class:font-bold={generatedLink?.code === link.code}>
                  <span class="min-w-0 flex-1"><span class="block truncate">{url}</span><span class="font-normal text-ink-soft">{link.usedCount} de {link.maxUses === -1 ? 'usos sin límite' : `${link.maxUses} ${link.maxUses === 1 ? 'uso' : 'usos'}`}, vence el {formatDate(link.expiresAt)}</span></span>
                  <button type="button" onclick={() => copyToClipboard(url)} class="btn"><Icon name={copiedLink === url ? 'check' : 'copy'} />{copiedLink === url ? 'Copiado' : 'Copiar'}</button>
                  <button type="button" onclick={() => handleDeactivateLink(link.code)} class="btn-icon" aria-label="Desactivar enlace" title="Desactivar"><Icon name="trash" /></button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    {/if}
  </Dialog>
{/if}

{#if showRestore}<RestoreDialog {campaignId} members={[members?.dm, ...(members?.players ?? [])].filter((member) => !!member)} onClose={() => (showRestore = false)} />{/if}

{#if showDeleteModal && campaign}
  <Dialog title="Eliminar la campaña" size="sm" busy={deleting} onClose={() => { showDeleteModal = false; error = ''; }}>
    {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
    <p>Nadie va a poder volver a entrar a <strong>{campaign.name}</strong>. Se pierden sus personajes, combates, notas e invitaciones, y no se puede deshacer.</p>
    <button type="button" class="btn mt-4" onclick={downloadCampaign} disabled={saving || deleting}><Icon name="download" />{saving ? 'Preparando…' : 'Descargar una copia antes'}</button>
    {#snippet footer()}
      <button type="button" data-autofocus onclick={() => (showDeleteModal = false)} class="btn" disabled={deleting}>Cancelar</button>
      <button type="button" onclick={handleDeleteCampaign} class="btn btn-error" disabled={deleting}>{deleting ? 'Eliminando…' : 'Eliminar la campaña'}</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .face { flex-shrink: 0; width: 3rem; height: 3rem; border-radius: 50%; overflow: hidden; }
  .fight { display: flex; align-items: center; gap: 0.625rem; margin-bottom: 0.75rem; padding: 0.875rem 1rem; border-radius: 0.75rem; background: var(--gold); color: var(--ink); font-size: 1.125rem; font-weight: 700; }
  .fight:hover { background: #e9b93c; }
  .fight:focus-visible { outline: 2px solid var(--parchment); outline-offset: 2px; }
</style>
