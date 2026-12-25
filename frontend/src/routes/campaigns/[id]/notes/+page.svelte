<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { page } from '$app/stores';
  import { replaceState } from '$app/navigation';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { formatDate } from '$lib/i18n/format';
  import { headerTitle } from '$lib/stores/uiStore';
  import { privateNotes } from '$lib/stores/privateNotes.svelte';
  import type { Campaign, CampaignMember, Note } from '$lib/types';
  // Firestore real-time
  import { getFirestore, collection, query, where, onSnapshot } from 'firebase/firestore';
  import { app } from '$lib/firebase';
  import Dialog from '$lib/components/Dialog.svelte';
  import Icon, { type IconName } from '$lib/components/Icon.svelte';
  import Menu from '$lib/components/Menu.svelte';

  headerTitle.set(() => m.notes.title);

  import { 
    validateNoteTitle, 
    validateNoteContent, 
    validateNoteTags,
    type ValidationResult
  } from '$lib/utils/validation';

  // Estados de validación
  // Aviso al intentar agregar una etiqueta: no impide guardar la nota.
  let tagError = $state('');

  let touched = $state({
    title: false,
    content: false,
    tags: false
  });

  function handleBlur(field: keyof typeof touched) {
    touched[field] = true;
  }

  function validateNoteForm(): boolean {
    // Marcar todos como tocados
    Object.keys(touched).forEach(key => {
      touched[key as keyof typeof touched] = true;
    });

    return !Object.values(validationErrors).some(Boolean);
  }

  let campaign = $state<Campaign | null>(null);
  let ownNotes = $state<Note[]>([]);
  // Las que el DM le mandó a esta persona llegan aparte, con el aviso del menú.
  let notes = $derived([...new Map([...ownNotes, ...privateNotes.list].map((note) => [note.id, note])).values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  const seenBefore = privateNotes.seen;
  const isNew = (note: Note) => note.recipientId === $userStore?.uid && note.updatedAt > seenBefore;
  $effect(() => privateNotes.markSeen());
  let players = $state<CampaignMember[]>([]);
  let loading = $state(true);
  let error = $state('');

  // Filtros
  let searchQuery = $state('');
  let filterCategory = $state('all');
  let filterShared = $state('all');

  // Modales
  let showCreateModal = $state(false);
  let showEditModal = $state(false);
  let editingNote = $state<Note | null>(null);
  let readingNote = $state<Note | null>(null);
  let saving = $state(false);

  let form = $state({
    title: '',
    content: '',
    isShared: false,
    category: 'other',
    tags: [] as string[],
  });

  let tagInput = $state('');
  /** Quién la ve: 'me', 'all' o el id de un jugador. */
  let audience = $state('me');

  // Firestore listener
  let notesUnsubscribe: (() => void) | null = null;
  const db = getFirestore(app);

  // Categorías disponibles
  const categories: { value: 'session' | 'npc' | 'location' | 'plot' | 'other'; icon: IconName }[] = [
    { value: 'session', icon: 'calendar' },
    { value: 'npc', icon: 'users' },
    { value: 'location', icon: 'map' },
    { value: 'plot', icon: 'book' },
    { value: 'other', icon: 'quill' },
  ];
  const categoryOf = (value: string) => categories.find((category) => category.value === value) ?? categories[categories.length - 1];
  const categoryLabel = (value: string) => m.notes.categories[categoryOf(value).value];

  onMount(async () => {
    await loadCampaign();
    setupNotesListener();
    if (!isDM) return;
    try {
      players = (await api.getCampaignMembers(campaignId)).players;
    } catch (cause) {
      error = errorText(cause, m.notes.playersFailed);
    }
    // «Mandar una nota» desde la lista de la mesa abre el formulario con el jugador elegido.
    const target = $page.url.searchParams.get('para');
    if (target && players.some((player) => player.userId === target)) {
      openCreateModal();
      audience = target;
      replaceState($page.url.pathname, {});
    }
  });

  onDestroy(() => {
    if (notesUnsubscribe) notesUnsubscribe();
  });

  async function loadCampaign() {
    try {
      campaign = await api.getCampaign(campaignId);
    } catch (err: any) {
      error = errorText(err);
    }
  }

  function setupNotesListener() {
    if (!$userStore) return;
    
    try {
      loading = true;
      
      let personalNotes: Note[] = [];
      let sharedNotes: Note[] = [];
      let loadedPersonal = false;
      let loadedShared = false;
      
      const notesRef = collection(db, 'notes');
      
      const personalQuery = query(
        notesRef,
        where('campaignId', '==', campaignId),
        where('authorId', '==', $userStore.uid),
        where('isShared', '==', false)
      );
      
      const sharedQuery = query(
        notesRef,
        where('campaignId', '==', campaignId),
        where('isShared', '==', true)
      );
      
      const unsubPersonal = onSnapshot(
        personalQuery,
        (snapshot) => {
          personalNotes = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              ...data,
              createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
              updatedAt: data.updatedAt?.toDate?.()?.toISOString() || new Date().toISOString(),
            } as Note;
          });
          
          loadedPersonal = true;
          combineNotes();
        },
        (err) => {
          console.error('Error en listener de notas personales:', err);
          ownNotes = [];
          error = errorText(err);
          loading = false;
        }
      );
      
      const unsubShared = onSnapshot(
        sharedQuery,
        (snapshot) => {
          sharedNotes = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              ...data,
              createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
              updatedAt: data.updatedAt?.toDate?.()?.toISOString() || new Date().toISOString(),
            } as Note;
          });
          
          loadedShared = true;
          combineNotes();
        },
        (err) => {
          console.error('Error en listener de notas compartidas:', err);
          ownNotes = [];
          error = errorText(err);
          loading = false;
        }
      );
      
      function combineNotes() {
        if (loadedPersonal && loadedShared) {
          ownNotes = [...personalNotes, ...sharedNotes];
          loading = false;
        }
      }
      
      notesUnsubscribe = () => {
        unsubPersonal();
        unsubShared();
      };
      
    } catch (err: any) {
      error = errorText(err);
      loading = false;
    }
  }

  function openCreateModal() {
    resetForm();
    showCreateModal = true;
  }

  function openEditModal(note: Note) {
    resetForm();
    readingNote = null;
    editingNote = note;
    form = {
      title: note.title,
      content: note.content,
      isShared: note.isShared,
      category: note.category,
      tags: [...note.tags],
    };
    audience = note.isShared ? 'all' : 'me';
    showEditModal = true;
  }

  function resetForm() {
    audience = 'me';
    form = {
      title: '',
      content: '',
      isShared: false,
      category: 'other',
      tags: [],
    };
    tagInput = '';
    
    // Reset validaciones
    Object.keys(touched).forEach(key => {
      touched[key as keyof typeof touched] = false;
    });
    tagError = '';
  }

  function addTag() {
    // ✅ FIX: Validación síncrona, sin setTimeout
    const trimmedTag = tagInput.trim().toLowerCase();
    
    tagError = '';
    if (!trimmedTag) {
      return;
    }
    
    // Verificar duplicado ANTES de cualquier otra validación
    if (form.tags.includes(trimmedTag)) {
      tagError = m.notes.repeatedTag(trimmedTag);
      tagInput = '';
      return;
    }
    
    // Validar límites
    const newTags = [...form.tags, trimmedTag];
    const validation = validateNoteTags(newTags);
    
    if (!validation.valid) {
      tagError = validation.error || '';
      return;
    }
    
    // ✅ TODO OK: agregar tag
    form.tags = newTags;
    tagInput = '';
  }
  function removeTag(tag: string) {
    form.tags = form.tags.filter(t => t !== tag);
    tagError = '';
  }

  function closeForm() {
    showCreateModal = false;
    showEditModal = false;
    editingNote = null;
    error = '';
    resetForm();
  }

  async function saveNote() {
    if (saving || !validateNoteForm()) return;
    // Lo que quedó escrito sin apretar Enter también es una etiqueta.
    addTag();
    if (tagError) return;

    saving = true;
    error = '';
    try {
      const recipient = players.find((player) => player.userId === audience);
      const data = { ...form, isShared: audience === 'all' };
      if (editingNote) await api.updateNote(editingNote.id, data);
      else await api.createNote(campaignId, { ...data, ...(recipient ? { recipientId: recipient.userId, recipientName: recipient.userName } : {}) });
      closeForm();
    } catch (err: any) {
      error = errorText(err);
    } finally {
      saving = false;
    }
  }

  async function handleDelete(note: Note) {
    if (!confirm(m.notes.confirmDelete(note.title))) return;
    
    try {
      await api.deleteNote(note.id);
    } catch (err: any) {
      error = errorText(err);
    }
  }

  function noteDate(dateStr: string): string {
    try {
      const date = new Date(dateStr);
      
      if (isNaN(date.getTime())) {
        return m.notes.noDate;
      }
      
      return formatDate(date, { 
        day: '2-digit', 
        month: 'short', 
        year: 'numeric'
      });
    } catch (err) {
      console.error('Error formateando fecha:', err);
      return m.notes.noDate;
    }
  }
  // Validación reactiva
  const message = (result: ValidationResult) => (result.valid ? '' : result.error || '');
  let validationErrors = $derived({
    title: touched.title ? message(validateNoteTitle(form.title)) : '',
    content: touched.content ? message(validateNoteContent(form.content)) : '',
    tags: touched.tags ? message(validateNoteTags(form.tags)) : '',
  });

  let isFormValid = $derived(!validationErrors.title && !validationErrors.content && 
                   !validationErrors.tags && form.title.trim());
  let campaignId = $derived($page.params.id || '');
  let isDM = $derived(campaign && $userStore && campaign.dmId === $userStore.uid);
  const audienceText = (note: Note) => (note.recipientId ? (note.recipientId === $userStore?.uid ? m.notes.onlyYou : m.notes.onlyFor(note.recipientName ?? '')) : note.isShared ? m.notes.withPlayers : m.notes.private);
  // Filtrado reactivo
  let filteredNotes = $derived(
    notes.filter(note => {
      // Búsqueda
      if (searchQuery) {
        const search = searchQuery.toLowerCase();
        const matchTitle = note.title.toLowerCase().includes(search);
        const matchContent = note.content.toLowerCase().includes(search);
        const matchTags = note.tags.some(tag => tag.toLowerCase().includes(search));
        if (!matchTitle && !matchContent && !matchTags) return false;
      }

      // Categoría
      if (filterCategory !== 'all' && note.category !== filterCategory) return false;

      // Compartido
      if (filterShared === 'personal' && (note.isShared || note.recipientId)) return false;
      if (filterShared === 'direct' && !note.recipientId) return false;
      if (filterShared === 'shared' && !note.isShared) return false;

      return true;
    })
  );
</script>

{#snippet noteInfo(note: Note)}
  <span class="text-ink-soft">{note.recipientId ? m.notes.sentence(audienceText(note)) : ''}{note.authorId === $userStore?.uid ? m.notes.info(categoryLabel(note.category), noteDate(note.updatedAt)) : m.notes.infoBy(categoryLabel(note.category), noteDate(note.updatedAt), note.authorName)}</span>
{/snippet}

<div class="mx-auto max-w-5xl p-3 sm:p-6">
  <div class="page-head">
    <h1>{m.notes.title}</h1>
    <button type="button" onclick={openCreateModal} class="btn-gold"><Icon name="plus" />{m.notes.new}</button>
  </div>
  {#if error && !showCreateModal && !showEditModal}<p class="notice mb-4" role="alert">{error}<button type="button" class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label={m.notes.dismiss} onclick={() => (error = '')}><Icon name="close" /></button></p>{/if}

  {#if loading}
    <p class="flex items-center justify-center gap-3 py-20" role="status"><span class="loading loading-spinner loading-md"></span>{m.notes.loading}</p>
  {:else if !notes.length}
    <div class="parchment-sheet mx-auto max-w-xl p-6 text-center sm:p-10">
      <Icon name="quill" class="mx-auto mb-3 text-5xl" />
      <h2 class="mb-2 text-2xl">{m.notes.emptyTitle}</h2>
      <p>{isDM ? m.notes.emptyDm : m.notes.empty}</p>
    </div>
  {:else}
    <div class="parchment-sheet">
      <div class="flex flex-wrap gap-2 p-3 sm:p-4">
        <input type="search" bind:value={searchQuery} aria-label={m.notes.search} placeholder={m.notes.searchPlaceholder} class="input flex-[2] min-w-48" />
        <select bind:value={filterCategory} aria-label={m.notes.category} class="select flex-1 min-w-32"><option value="all">{m.notes.allCategories}</option>{#each categories as category}<option value={category.value}>{categoryLabel(category.value)}</option>{/each}</select>
        <select bind:value={filterShared} aria-label={m.notes.whoSees} class="select flex-1 min-w-32"><option value="all">{m.notes.filters.all}</option><option value="personal">{m.notes.filters.personal}</option><option value="shared">{m.notes.filters.shared}</option><option value="direct">{isDM ? m.notes.filters.directDm : m.notes.filters.direct}</option></select>
      </div>
      <ul class="px-1 pb-1 sm:px-2 sm:pb-2">
        {#each filteredNotes as note (note.id)}
          <li class="flex items-start gap-1 border-t border-ink/20 py-1">
            <button type="button" class="row-button flex min-w-0 flex-1 gap-3" onclick={() => (readingNote = note)}>
              <Icon name={categoryOf(note.category).icon} class="mt-0.5 text-xl" />
              <span class="min-w-0 flex-1">
                <strong class="text-lg leading-tight break-words">{note.title}</strong>{#if note.isShared} <span class="badge ml-1 align-text-bottom">{m.notes.shared}</span>{/if}{#if isNew(note)} <span class="badge ml-1 align-text-bottom">{m.notes.isNew}</span>{/if}
                {#if note.content}<span class="line-clamp-2 break-words">{note.content}</span>{/if}
                <span class="block">{@render noteInfo(note)}{#if note.tags?.length}<span class="text-ink-soft">{m.notes.tagList(note.tags.map((tag) => `#${tag}`).join(' '))}</span>{/if}</span>
              </span>
            </button>
            <!-- Solo el autor puede cambiarla: es lo mismo que exigen las reglas de Firestore -->
            {#if note.authorId === $userStore?.uid}
              <Menu label={m.notes.optionsOf(note.title)}>
                <button type="button" onclick={() => openEditModal(note)}><Icon name="edit" />{m.notes.edit}</button>
                <button type="button" class="danger" onclick={() => handleDelete(note)}><Icon name="trash" />{m.notes.delete}</button>
              </Menu>
            {/if}
          </li>
        {:else}<li class="border-t border-ink/20 px-3 py-6 text-center">{m.notes.noMatches}</li>{/each}
      </ul>
    </div>
  {/if}
</div>

{#if readingNote}
  <Dialog title={readingNote.title} subtitle={audienceText(readingNote)} closeOnBackdrop onClose={() => (readingNote = null)}>
    <p class="whitespace-pre-wrap break-words leading-relaxed">{readingNote.content || m.notes.noContent}</p>
    {#if readingNote.tags?.length}<p class="mt-4 text-ink-soft">{readingNote.tags.map((tag) => `#${tag}`).join(' ')}</p>{/if}
    <p class="mt-4">{@render noteInfo(readingNote)}</p>
    {#snippet footer()}
      {#if readingNote?.authorId === $userStore?.uid}<button type="button" class="btn" onclick={() => readingNote && openEditModal(readingNote)}><Icon name="edit" />{m.notes.edit}</button>{/if}
      <button type="button" class="btn btn-primary" onclick={() => (readingNote = null)}>{m.common.close}</button>
    {/snippet}
  </Dialog>
{/if}

{#if showCreateModal || (showEditModal && editingNote)}
  <Dialog title={editingNote ? m.notes.editTitle : m.notes.new} busy={saving} closeOnEscape={false} onClose={closeForm}>
    <div class="space-y-4">
      {#if error}<p class="notice" role="alert">{error}</p>{/if}
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label class="field">{m.notes.name}
          <input type="text" data-autofocus bind:value={form.title} onblur={() => handleBlur('title')} placeholder={m.notes.namePlaceholder} class="input" aria-invalid={!!validationErrors.title} />
          {#if validationErrors.title}<span class="field-error">{validationErrors.title}</span>{/if}
        </label>
        <label class="field">{m.notes.category}<select bind:value={form.category} class="select">{#each categories as category}<option value={category.value}>{categoryLabel(category.value)}</option>{/each}</select></label>
      </div>
      <label class="field">{m.notes.content}
        <textarea bind:value={form.content} onblur={() => handleBlur('content')} rows="10" class="textarea" aria-invalid={!!validationErrors.content}></textarea>
        {#if validationErrors.content}<span class="field-error">{validationErrors.content}</span>{/if}
      </label>
      <div class="field">
        <span id="note-tags">{m.notes.tags}</span>
        <span class="flex gap-2">
          <input type="text" aria-labelledby="note-tags" bind:value={tagInput} onkeydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addTag(); } }} placeholder="phandalin" class="input flex-1 min-w-0" />
          <button type="button" onclick={addTag} class="btn" disabled={!tagInput.trim()}>{m.notes.addTag}</button>
        </span>
        {#if tagError || validationErrors.tags}<span class="field-error">{tagError || validationErrors.tags}</span>{/if}
        {#if form.tags.length}
          <span class="mt-1 flex flex-wrap gap-2">
            {#each form.tags as tag}<button type="button" class="tag" aria-label={m.notes.removeTag(tag)} onclick={() => removeTag(tag)}>#{tag}<Icon name="close" /></button>{/each}
          </span>
        {/if}
      </div>
      {#if isDM}
        {#if editingNote?.recipientId}<p class="text-ink-soft">{m.notes.resent(audienceText(editingNote))}</p>
        {:else}<label class="field">{m.notes.audience}<select class="select" bind:value={audience}><option value="me">{m.notes.onlyMe}</option><option value="all">{m.notes.allPlayers}</option>{#if !editingNote}{#each players as player (player.userId)}<option value={player.userId}>{m.notes.onlyPlayer(player.userName)}</option>{/each}{/if}</select></label>{/if}
      {/if}
    </div>
    {#snippet footer()}
      <button type="button" onclick={closeForm} class="btn" disabled={saving}>{m.common.cancel}</button>
      <button type="button" onclick={saveNote} class="btn btn-primary" disabled={!isFormValid || saving}>{saving ? m.notes.saving : editingNote ? m.notes.saveChanges : m.notes.save}</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .tag { display: inline-flex; align-items: center; gap: 0.375rem; min-height: 2.25rem; padding-inline: 0.75rem; border: 1px solid var(--rule-strong); border-radius: 999px; background: var(--parchment-light); }
  .tag:hover { border-color: var(--hurt); color: var(--hurt); }
  .tag:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  @media (max-width: 639px) { .tag { min-height: 2.75rem; } }
</style>
