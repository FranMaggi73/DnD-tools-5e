<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import { fromDoc } from '$lib/api/firestore';
  import { headerTitle } from '$lib/stores/uiStore';
  import Avatar from '$lib/components/Avatar.svelte';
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
  let inviteEmail = $state('');
  let inviting = $state(false);
  let activeInviteTab = $state<'email' | 'link'>('email');
  let linkConfig = $state({ maxUses: 10, expiresIn: 7 });
  let generatedLink = $state<InvitationLink | null>(null);
  let generatingLink = $state(false);
  let activeLinks = $state<InvitationLink[]>([]);
  let copiedLink = $state(false);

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
    if (!confirm('¿Desactivar este link de invitación?')) return;
    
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
      copiedLink = true;
      setTimeout(() => copiedLink = false, 2000);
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
            if (campaign?.name) {
              headerTitle.set("🎲 Campaña");
            }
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

  async function handleInvite() {
    if (!inviteEmail.trim()) return;
    
    try {
      inviting = true;
      error = '';
      await api.invitePlayer(campaignId, inviteEmail.trim());
      showInviteModal = false;
      inviteEmail = '';
      alert('Invitación creada. No se envía un email: la persona la va a ver en el sobre ✉️ de arriba cuando entre con esa cuenta de Google.');
      // ✅ No necesitamos recargar, el listener lo hace automáticamente
    } catch (err: any) {
      error = err.message;
    } finally {
      inviting = false;
    }
  }

  async function handleRemovePlayer(userId: string, userName: string) {
    if (!confirm(`¿Expulsar a ${userName} de la campaña?`)) return;
    
    try {
      await api.removePlayer(campaignId, userId);
      // ✅ El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message;
    }
  }

  async function handleDeleteCampaign() {
    if (!campaign) return;
    
    try {
      await api.deleteCampaign(campaignId);
      showDeleteModal = false;
      goto('/dashboard');
    } catch (err: any) {
      error = err.message;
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

<div class="min-h-screen flex flex-col">
  {#if error}
    <div class="container mx-auto p-4">
      <div class="alert alert-error">
        <span>{error}</span>
        <button class="btn btn-sm" onclick={() => error = ''}>✕</button>
      </div>
    </div>
  {/if}

  <div class="flex flex-1">
    <!-- Contenido principal -->
    <div class="flex-1 p-3 sm:p-6">
      {#if loading}
        <div class="flex justify-center py-20">
          <span class="loading loading-spinner loading-lg text-secondary"></span>
        </div>
      {:else}
        <div class="container mx-auto max-w-6xl">
          <!-- Header de la campaña -->
          {#if campaign?.activeEncounterId}
            <a href={`/campaigns/${campaignId}/combat`} class="flex items-center gap-3 mb-4 p-4 rounded-lg bg-secondary text-neutral font-medieval font-bold shadow-lg hover:bg-accent">
              <span class="text-2xl" aria-hidden="true">⚔️</span>
              <span class="flex-1 min-w-0">Hay un combate en curso</span>
              <span aria-hidden="true">Entrar →</span>
            </a>
          {/if}
          <div class="card-parchment mb-6 corner-ornament">
            <div class="card-body p-4 sm:p-6">
              <div class="text-center mb-4">
                <h1 class="text-3xl sm:text-5xl font-medieval text-neutral mb-2 break-words">{campaign?.name}</h1>
                <p class="text-neutral/80 font-body italic">Creada el {formatDate(campaign?.createdAt)}</p>
              </div>

              {#if isDM}
                <div class="flex flex-wrap justify-center gap-3">
                  <button 
                    onclick={() => showInviteModal = true}
                    class="btn btn-dnd gap-2 flex-1 min-w-56 max-w-xs"
                  >
                    <span class="text-lg">✉️</span>
                    Invitar Jugador
                  </button>
                  {#if !campaign?.activeEncounterId}
                    <a href={`/campaigns/${campaignId}/combat`} class="btn btn-outline gap-2 flex-1 min-w-56 max-w-xs">
                      <span class="text-lg" aria-hidden="true">⚔️</span>
                      Preparar un combate
                    </a>
                  {/if}
                </div>
              {:else}
                <div class="flex justify-center">
                  <a href={`/campaigns/${campaignId}/characters`} class="btn btn-dnd gap-2 min-w-56">
                    <span class="text-lg" aria-hidden="true">🧙‍♂️</span>
                    Mi personaje
                  </a>
                </div>
              {/if}
            </div>
          </div>

          <!-- Dungeon Master -->
          <div class="mb-6">
            <h2 class="text-2xl font-medieval text-secondary mb-4">👑 Dungeon Master</h2>
            <div class="card-parchment corner-ornament">
              <div class="card-body p-3 sm:p-6">
                <div class="flex items-center gap-4">
                  <div class="avatar">
                    <div class="w-14 sm:w-16 rounded-full ring-4 ring-secondary ring-offset-4 ring-offset-[#f4e4c1]">
                      <Avatar src={members?.dm?.userPhoto || campaign?.dmPhoto} name={members?.dm?.userName || campaign?.dmName} class="text-2xl" />
                    </div>
                  </div>
                  <div class="flex-1">
                    <h3 class="text-2xl font-bold text-neutral font-medieval">
                      {members?.dm?.userName || campaign?.dmName}
                    </h3>
                    <p class="text-neutral/60 font-body">
                      Maestro de mazmorras desde {formatDate(members?.dm?.joinedAt, 'el principio')}
                    </p>
                  </div>
                  <div class="badge badge-ornate badge-lg">DM</div>
                </div>
              </div>
            </div>
          </div>
          <!-- Jugadores -->
          <div>
            <div class="flex justify-between items-center mb-4">
              <h2 class="text-2xl font-medieval text-secondary">🎲 Aventureros ({members?.players?.length || 0})</h2>
            </div>
            {#if members?.players && members.players.length > 0}
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                {#each members.players as player}
                  <div class="card-parchment corner-ornament">
                    <div class="card-body p-5">
                      <div class="flex items-start gap-4">
                        <div class="avatar">
                          <div class="w-16 rounded-full ring-2 ring-success ring-offset-2 ring-offset-[#f4e4c1]">
                            <Avatar src={player.userPhoto} name={player.userName} class="text-xl" />
                          </div>
                        </div>
                        <div class="flex-1">
                          <h3 class="text-xl font-bold text-neutral font-medieval mb-1">
                            {player.userName}
                          </h3>
                          <p class="text-sm text-neutral/60 font-body">
                            Se unió el {formatDate(player.joinedAt)}
                          </p>
                          <div class="badge badge-success badge-sm mt-2">Jugador</div>
                        </div>
                        
                        {#if isDM}
                          <div class="dropdown dropdown-end">
                            <label tabindex="0" class="btn btn-ghost btn-sm btn-circle">
                              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                              </svg>
                            </label>
                            <ul tabindex="0" class="dropdown-content z-[1] menu p-2 shadow bg-neutral rounded-box w-52 border-2 border-secondary">
                              <li>
                                <a onclick={() => handleRemovePlayer(player.userId, player.userName)} class="text-error">
                                  🚫 Expulsar
                                </a>
                              </li>
                            </ul>
                          </div>
                        {/if}
                      </div>
                    </div>
                  </div>
                {/each}
              </div>
            {:else}
              <div class="card-parchment p-12 text-center">
                <div class="text-4xl mb-3">🎲</div>
                <p class="text-xl font-medieval text-neutral mb-2">Sin aventureros</p>
                <p class="text-neutral/70 font-body">
                  {isDM ? 'Invita jugadores para comenzar la aventura' : 'Esperando que se unan más jugadores...'}
                </p>
              </div>
            {/if}
          </div>
          {#if isDM}
            <div class="mt-10 pt-4 border-t border-secondary/30 text-center">
              <button type="button" onclick={() => showDeleteModal = true} class="btn btn-ghost btn-sm text-red-300">🗑️ Eliminar la campaña</button>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>

<!-- Modal Invitar Jugador -->
{#if showInviteModal}
  <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
    <div class="modal-box card-parchment border-4 border-secondary corner-ornament relative w-full max-w-2xl overflow-hidden">
      
      <button 
        class="btn btn-sm btn-circle btn-ghost absolute right-2 top-2" 
        onclick={() => { showInviteModal = false; inviteEmail = ''; activeInviteTab = 'email'; generatedLink = null; }}
      >
        ✕
      </button>
      
      <h3 class="font-bold text-2xl font-medieval text-neutral mb-4 text-center">
        ✉️ Invitar Jugador
      </h3>

      <!-- Tabs -->
      <div class="tabs tabs-boxed bg-neutral/20 mb-4">
        <button 
          class="tab flex-1 {activeInviteTab === 'email' ? 'tab-active' : ''}"
          onclick={() => activeInviteTab = 'email'}
        >
          📧 Por Email
        </button>
        <button 
          class="tab flex-1 {activeInviteTab === 'link' ? 'tab-active' : ''}"
          onclick={() => activeInviteTab = 'link'}
        >
          🔗 Por Link
        </button>
      </div>

      {#if activeInviteTab === 'email'}
        <!-- Invitar por email -->
        <div class="form-control">
          <label class="label">
            <span class="label-text font-medieval text-neutral text-lg">Email del Jugador</span>
          </label>
          <input 
            type="email" 
            bind:value={inviteEmail}
            placeholder="ejemplo@email.com"
            class="input input-bordered bg-[#2d241c] text-base-content border-primary/50"
          />
          <label class="label">
            <span class="label-text-alt text-neutral/60 italic">
              No se envía un email: la verá en la app al entrar con esa cuenta de Google.
            </span>
          </label>
        </div>

        <div class="modal-action justify-center gap-4">
          <button 
            onclick={() => { showInviteModal = false; inviteEmail = ''; }}
            class="btn btn-outline border-2 border-neutral text-neutral hover:bg-neutral hover:text-secondary font-medieval"
          >
            Cancelar
          </button>
          <button 
            onclick={handleInvite}
            class="btn btn-success"
            disabled={!inviteEmail.trim() || inviting}
          >
            {#if inviting}
              <span class="loading loading-spinner loading-sm"></span>
            {:else}
              <span class="text-xl">📨</span>
            {/if}
            Enviar Invitación
          </button>
        </div>

      {:else}
        <!-- Generar link de invitación -->
        <div class="space-y-4">
          
          {#if !generatedLink}
            <div class="grid grid-cols-2 gap-4">
              <div class="form-control">
                <label class="label">
                  <span class="label-text font-medieval text-neutral">Máximo de usos</span>
                </label>
                <select 
                  bind:value={linkConfig.maxUses}
                  class="select select-bordered bg-[#2d241c] text-base-content border-primary/50"
                >
                  <option value={-1}>Ilimitado</option>
                  <option value={1}>1 uso</option>
                  <option value={5}>5 usos</option>
                  <option value={10}>10 usos</option>
                  <option value={25}>25 usos</option>
                </select>
              </div>

              <div class="form-control">
                <label class="label">
                  <span class="label-text font-medieval text-neutral">Expira en</span>
                </label>
                <select 
                  bind:value={linkConfig.expiresIn}
                  class="select select-bordered bg-[#2d241c] text-base-content border-primary/50"
                >
                  <option value={1}>1 día</option>
                  <option value={7}>7 días</option>
                  <option value={14}>14 días</option>
                  <option value={30}>30 días</option>
                </select>
              </div>
            </div>

            <button 
              onclick={handleGenerateLink}
              class="btn btn-dnd w-full"
              disabled={generatingLink}
            >
              {#if generatingLink}
                <span class="loading loading-spinner loading-sm"></span>
              {:else}
                <span class="text-xl">✨</span>
              {/if}
              Generar Link de Invitación
            </button>

          {:else}
            <!-- Link generado -->
            <div class="bg-success/10 p-4 rounded-lg border-2 border-success/40">
              <p class="font-medieval text-neutral mb-2">✅ Link generado exitosamente</p>
              
              <div class="flex gap-2 mb-3">
                <input 
                  type="text" 
                  value={getInviteURL(generatedLink?.code)}
                  readonly
                  class="input input-bordered bg-[#2d241c] text-base-content border-primary/50 flex-1 text-sm"
                />
                <button 
                onclick={() => copyToClipboard(getInviteURL(generatedLink?.code))}
                  class="btn btn-primary"
                >
                  {copiedLink ? '✓' : '📋'}
                </button>
              </div>

              <div class="grid grid-cols-2 gap-2 text-xs text-neutral/70">
                <div>
                  <span class="font-bold">Código:</span> {generatedLink.code}
                </div>
                <div>
                  <span class="font-bold">Usos:</span> {generatedLink.usedCount}/{generatedLink.maxUses === -1 ? '∞' : generatedLink.maxUses}
                </div>
                <div>
                  <span class="font-bold">Expira:</span> {formatDate(generatedLink.expiresAt)}
                </div>
              </div>
            </div>

            <button 
              onclick={() => generatedLink = null}
              class="btn btn-outline w-full"
            >
              Generar Otro Link
            </button>
          {/if}

          <!-- Links activos -->
          {#if activeLinks.length > 0}
            <div class="divider text-neutral/50">Links Activos</div>
            <div class="space-y-2 max-h-60 overflow-y-auto">
              {#each activeLinks as link}
                <div class="bg-neutral/10 p-3 rounded-lg border border-primary/20 flex items-center justify-between">
                  <div class="flex-1">
                    <p class="text-sm font-mono font-bold">{link.code}</p>
                    <p class="text-xs text-neutral/60">
                      Usos: {link.usedCount}/{link.maxUses === -1 ? '∞' : link.maxUses} • 
                      Expira: {formatDate(link.expiresAt)}
                    </p>
                  </div>
                  <div class="flex gap-2">
                    <button 
                      onclick={() => copyToClipboard(getInviteURL(link.code))}
                      class="btn btn-xs btn-primary"
                      title="Copiar link"
                    >
                      📋
                    </button>
                    <button 
                      onclick={() => handleDeactivateLink(link.code)}
                      class="btn btn-xs btn-error"
                      title="Desactivar"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<!-- Modal Confirmar Eliminación -->
{#if showDeleteModal}
  <!-- Overlay -->
  <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
    <!-- Modal Box -->
    <div class="modal-box card-parchment border-4 border-error corner-ornament relative w-full max-w-lg overflow-hidden">
      
      <!-- Título -->
      <h3 class="font-bold text-2xl font-medieval text-neutral mb-4 text-center">
        ⚠️ Eliminar Campaña
      </h3>

      <!-- Contenido -->
      <div class="text-center mb-6">
        <div class="text-6xl mb-4">🔥</div>
        <p class="text-lg text-neutral font-body mb-2">
          ¿Estás seguro de que quieres eliminar esta campaña?
        </p>
        <p class="text-error font-bold font-medieval text-xl">
          Esta acción no se puede deshacer
        </p>
      </div>

      <div class="bg-error/20 p-4 rounded-lg border-2 border-error mb-4">
        <p class="text-sm text-neutral font-body">
          Se eliminarán permanentemente:
        </p>
        <ul class="list-disc list-inside text-sm text-neutral/70 font-body mt-2">
          <li>Todos los personajes</li>
          <li>Todos los encuentros y combates</li>
          <li>Todas las invitaciones</li>
          <li>Todos los datos de la campaña</li>
        </ul>
      </div>

      <!-- Acciones -->
      <div class="modal-action justify-center gap-4">
        <button 
          onclick={() => showDeleteModal = false}
          class="btn btn-outline border-2 border-neutral text-neutral hover:bg-neutral hover:text-secondary font-medieval"
        >
          Cancelar
        </button>
        <button 
          onclick={handleDeleteCampaign}
          class="btn btn-error"
        >
          <span class="text-xl">🗑️</span>
          Eliminar Definitivamente
        </button>
      </div>

    </div>
  </div>
{/if}
