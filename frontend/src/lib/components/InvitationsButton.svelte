<script lang="ts">
  import { onMount } from 'svelte';
  import { collection, onSnapshot, query, where } from 'firebase/firestore';
  import { auth, db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { api } from '$lib/api/api';
  import type { Invitation } from '$lib/types';
  import { invitationsOpen, pendingInvitations } from '$lib/stores/uiStore';
  import Avatar from './Avatar.svelte';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    onInvitationResponded?: () => void;
  }

  let { onInvitationResponded = () => {} }: Props = $props();

  let invitations = $state<Invitation[]>([]);
  let loading = $state(false);
  let showJoinModal = $state(false);
  let joinCode = $state('');
  let joinError = $state('');
  let joining = $state(false);

  $effect(() => pendingInvitations.set(invitations.length));
  // Al cerrar sesión o salir, el aviso no queda con datos viejos.
  onMount(() => () => { pendingInvitations.set(0); invitationsOpen.set(false); });

  onMount(() => {
    if (!auth.currentUser?.email) return;
    return onSnapshot(query(collection(db, 'invitations'),
      where('toEmail', '==', auth.currentUser.email.toLowerCase()), where('status', '==', 'pending')),
      snapshot => { invitations = snapshot.docs.map(entry => fromDoc<Invitation>(entry)); },
      cause => { invitations = []; console.error('Error al cargar invitaciones:', cause); });
  });

  async function loadInvitations() {
    try {
      invitations = await api.getMyInvitations();
    } catch (err) {
      console.error('Error loading invitations:', err);
    }
  }

  function closeJoin() {
    showJoinModal = false;
    joinCode = '';
    joinError = '';
  }

  async function handleJoinWithCode() {
    if (joining || !joinCode.trim()) return;
    
    try {
      joining = true;
      joinError = '';
      // Sirve pegar el código solo o el enlace entero.
      const code = joinCode.match(/[a-f0-9]{48}/i)?.[0].toLowerCase() ?? joinCode.trim();
      const result = await api.invitationLinks.join(code);
      window.location.href = `/campaigns/${result.campaign.id}`;
    } catch (err: any) {
      joinError = err.message || 'Error al unirse a la campaña';
    } finally {
      joining = false;
    }
  }

  async function respond(invitationId: string, action: 'accept' | 'reject') {
    try {
      loading = true;
      await api.respondToInvitation(invitationId, action);
      await loadInvitations();
      onInvitationResponded();
    } catch (err: any) {
      alert(err.message);
    } finally {
      loading = false;
    }
  }

  // Cerrar al hacer clic fuera. Lo que abre el menú desde otra pantalla lleva `data-invitations`.
  function handleClickOutside(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.invitations, [data-invitations]')) invitationsOpen.set(false);
  }

  $effect(() => {
    if (!$invitationsOpen) return;
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  });
</script>

<svelte:window onkeydown={(event) => { if (event.key === 'Escape') invitationsOpen.set(false); }} />

<div class="invitations">
  <button type="button" class="btn-icon relative" aria-label={invitations.length ? `Invitaciones: ${invitations.length} sin responder` : 'Invitaciones'} aria-expanded={$invitationsOpen} onclick={() => ($invitationsOpen = !$invitationsOpen)}>
    <Icon name="mail" class="text-xl" />
    {#if invitations.length}<span class="count" aria-hidden="true">{invitations.length}</span>{/if}
  </button>
  {#if $invitationsOpen}
    <div class="popover list">
      {#each invitations as invitation (invitation.id)}
        <div class="flex gap-3 border-b border-ink/20 px-2 py-3">
          <span class="h-11 w-11 shrink-0 overflow-hidden rounded-full"><Avatar src={invitation.fromPhoto} name={invitation.fromName} /></span>
          <div class="min-w-0 flex-1">
            <p class="leading-snug break-words">{invitation.fromName} te invita a <strong>{invitation.campaignName}</strong></p>
            <div class="mt-2 flex flex-wrap gap-2">
              <button type="button" class="btn-ink" onclick={() => respond(invitation.id, 'accept')} disabled={loading}>Unirme</button>
              <button type="button" class="btn-quiet" onclick={() => respond(invitation.id, 'reject')} disabled={loading}>Rechazar</button>
            </div>
          </div>
        </div>
      {:else}<p class="px-3 py-3">No tenés invitaciones pendientes.</p>{/each}
      <button type="button" onclick={() => { showJoinModal = true; $invitationsOpen = false; }}><Icon name="link" />Unirme con un código</button>
    </div>
  {/if}
</div>

{#if showJoinModal}
  <Dialog title="Unirme con un código" size="sm" layer={70} busy={joining} onClose={closeJoin}>
    {#if joinError}<p class="notice mb-3" role="alert">{joinError}</p>{/if}
    <label class="field">Código o enlace de invitación
      <input type="text" data-autofocus autocomplete="off" autocapitalize="none" spellcheck="false" bind:value={joinCode} onkeydown={(event) => { if (event.key === 'Enter') handleJoinWithCode(); }} class="input" />
      <small>Pegá lo que te pasó quien dirige la campaña.</small>
    </label>
    {#snippet footer()}
      <button type="button" onclick={closeJoin} class="btn" disabled={joining}>Cancelar</button>
      <button type="button" onclick={handleJoinWithCode} class="btn btn-primary" disabled={!joinCode.trim() || joining}>{joining ? 'Uniéndote…' : 'Unirme'}</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .invitations { position: relative; }
  .count { position: absolute; top: 0.125rem; right: 0; display: grid; place-items: center; min-width: 1.25rem; height: 1.25rem; padding-inline: 0.25rem; border-radius: 999px; background: var(--gold); color: var(--ink); font-size: 0.875rem; font-weight: 800; line-height: 1; }
  .list { position: absolute; top: calc(100% + 0.25rem); right: 0; z-index: 60; width: 22rem; max-height: 70dvh; overflow-y: auto; }
  @media (max-width: 639px) { .list { position: fixed; inset: 3.75rem 0.5rem auto; width: auto; } }
</style>
