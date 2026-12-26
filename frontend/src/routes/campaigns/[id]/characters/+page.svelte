<!-- frontend/src/routes/campaigns/[id]/characters/+page.svelte -->
<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import {normalizeBuild} from '$lib/rules/characterBuilder';
  import { onMount, onDestroy } from 'svelte';
  import { page } from '$app/stores';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import { fromDoc } from '$lib/api/firestore';
  import type { Campaign, Character, CharacterForm } from '$lib/types';
  import type { PublicCharacter } from '$lib/rules/tablePlay';
  import { DND_SKILLS, getProficiencyBonus } from '$lib/types';
  import CharacterSheet from '$lib/components/CharacterCard.svelte';
  import CharacterFormModal, { type BuilderStep } from '$lib/components/CharacterFormModal.svelte';
  import CharacterRow from '$lib/components/CharacterRow.svelte';
  import Icon, { type IconName } from '$lib/components/Icon.svelte';
  import InventoryPanel from '$lib/components/InventoryPanel.svelte';
  import PartySummary from '$lib/components/PartySummary.svelte';
  import RestoreDialog from '$lib/components/RestoreDialog.svelte';
  import { headerTitle } from '$lib/stores/uiStore';

  import { getFirestore, collection, query, where, onSnapshot } from 'firebase/firestore';
  import { app } from '$lib/firebase';

  headerTitle.set(() => m.characters.title);

  let campaignId = $derived($page.params.id || '');

  let campaign = $state<Campaign | null>(null);
  let characters = $state<Character[]>([]);
  let loading = $state(true);
  let error = $state('');
  
  let showFormModal = $state(false);
  let submitting=$state(false);
  let submitError=$state('');
  let editingCharacter: Character | null = null;
  let isEdit = $state(false);
  let startStep = $state<BuilderStep>('origin');
  let restoring = $state<{ userId: string; current: string } | null>(null);
  const openRestore = (character: Character) => (restoring = { userId: character.userId, current: character.name });

  function emptyCharacterForm(): CharacterForm {
    return {
      build: normalizeBuild(),
      name: '',
      class: '',
      level: 1,
      maxHp: 10,
      armorClass: 10,
      initiative: 0,
    initiativeBonus: 0,
      speed: 30,
      abilityScores: {
        strength: 10,
        dexterity: 10,
        constitution: 10,
        intelligence: 10,
        wisdom: 10,
        charisma: 10
      },
      savingThrows: {
        strength: false,
        dexterity: false,
        constitution: false,
        intelligence: false,
        wisdom: false,
        charisma: false
      },
      skills: DND_SKILLS.map(skill => ({
        name: skill.name,
        ability: skill.ability,
        proficient: false,
        expertise: false
      }))
    };
  }

  function characterToForm(character: Character): CharacterForm {
    return {
      build: normalizeBuild(character.build),
      name: character.name,
      class: character.class,
      level: character.level,
      maxHp: character.maxHp,
      armorClass: character.armorClass,
      initiative: character.initiative,
    initiativeBonus: character.initiative - Math.floor((character.abilityScores.dexterity - 10) / 2),
      speed: character.speed,
      abilityScores: { ...character.abilityScores },
      savingThrows: { ...character.savingThrows },
      skills: DND_SKILLS.map(skillDef => {
        const existingSkill = character.skills?.find(s => s.name === skillDef.name);
        return existingSkill ? { ...existingSkill } : {
          name: skillDef.name,
          ability: skillDef.ability,
          proficient: false,
          expertise: false
        };
      })
    };
  }

  let form = $state<CharacterForm>(emptyCharacterForm());

  function resetForm() {
    form = emptyCharacterForm();
  }

  let charactersUnsubscribe: (() => void) | null = null;
  const db = getFirestore(app);

  let myCharacter = $derived(characters.find(c => c.userId === $userStore?.uid));
  let isDM = $derived(!!campaign && campaign.dmId === $userStore?.uid);
  type Tab = 'sheets' | 'summary' | 'fund';
  let tab = $state<Tab>('sheets');
  let companions = $state<PublicCharacter[]>([]);
  let companionsUnsubscribe: (() => void) | null = null;
  let otherCharacters = $derived<(Character | PublicCharacter)[]>(isDM ? characters.filter(c => c.userId !== $userStore?.uid) : companions);

  let tabs = $derived([
    ['sheets', m.characters.sheets, 'sheet'],
    ...(isDM && characters.length ? [['summary', m.characters.summary, 'users']] : []),
    ['fund', m.characters.fund, 'coins']
  ] as [Tab, string, IconName][]);

  onMount(async () => {
    await loadCampaign();
    setupCharactersListener();
  });

  onDestroy(() => {
    charactersUnsubscribe?.();
    companionsUnsubscribe?.();
  });

  function setupCharactersListener() {
    const uid = $userStore?.uid || '';
    const fail = (err: Error) => {
      console.error('Error en listener de personajes:', err);
      error = errorText(err);
      loading = false;
    };
    // La ficha completa es de quien la juega y del DM: el resto de la mesa recibe un resumen.
    let published = false;
    charactersUnsubscribe = onSnapshot(
      query(collection(db, 'characters'), where('campaignId', '==', campaignId), ...(isDM ? [] : [where('userId', '==', uid)])),
      (snapshot) => {
        characters = snapshot.docs.map(entry => fromDoc<Character>(entry));
        loading = false;
        if (published || snapshot.metadata.fromCache) return;
        published = true;
        api.syncPublicCharacters(campaignId, characters).catch((cause) => console.error('No se pudo publicar el resumen:', cause));
      },
      fail
    );
    if (!isDM) companionsUnsubscribe = onSnapshot(
      query(collection(db, 'character_public'), where('campaignId', '==', campaignId)),
      (snapshot) => (companions = snapshot.docs.map(entry => entry.data() as PublicCharacter).filter(entry => entry.userId !== uid).sort((a, b) => compareText(a.name, b.name))),
      fail
    );
  }

  async function loadCampaign() {
    try {
      campaign = await api.getCampaign(campaignId);
    } catch (err: any) {
      error = errorText(err);
    }
  }

  function openCreateModal() {
    editingCharacter = null;
    isEdit = false;
    startStep = 'origin';
    resetForm();
    submitError='';
    showFormModal = true;
  }

  function openEditModal(character: Character, step: BuilderStep = 'origin') {
    editingCharacter = character;
    isEdit = true;
    startStep = step;
    form = characterToForm(character);
    submitError='';
    showFormModal = true;
  }

  async function handleSubmit() {
    if(submitting)return;submitting=true;submitError='';
    try {
      const proficiencyBonus = getProficiencyBonus(form.level);
      
      const characterData = {
        build: form.build,
        name: form.name,
        class: form.class,
        level: form.level,
        maxHp: form.maxHp,
        armorClass: form.armorClass,
        initiative: form.initiative,
        initiativeBonus: form.initiativeBonus,
        speed: form.speed,
        abilityScores: form.abilityScores,
        proficiencyBonus: proficiencyBonus,
        savingThrows: form.savingThrows,
        skills: form.skills
      };

      if (isEdit && editingCharacter) {
        await api.updateCharacter(editingCharacter.id, characterData);
      } else {
        await api.createCharacter(campaignId, characterData);
      }
      
      showFormModal = false;
      resetForm();
    } catch (err: any) {
      submitError = errorText(err);
    } finally {submitting=false;}
  }

  async function handleDelete(character: Character) {
    if (!confirm(m.characters.confirmDelete(character.name))) return;
    
    try {
      await api.deleteCharacter(character.id);
    } catch (err: any) {
      error = errorText(err);
    }
  }

  function handleClose() {
    showFormModal = false;
    resetForm();
  }
</script>

<div class="p-3 sm:p-6 max-w-6xl mx-auto">
  <h1 class="sr-only">{m.characters.title}</h1>
  {#if error}
    <p class="notice mb-4" role="alert">{error}<button type="button" class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label={m.characters.dismiss} onclick={() => (error = '')}><Icon name="close" /></button></p>
  {/if}

  {#if loading}
    <p class="flex items-center justify-center gap-3 py-20" role="status"><span class="loading loading-spinner loading-md"></span>{m.characters.loading}</p>
  {:else}
    <div class="segmented on-leather mb-4 max-w-2xl" role="tablist" aria-label={m.characters.groupViews}>
      {#each tabs as [id, label, icon] (id)}<button type="button" role="tab" aria-selected={tab === id} onclick={() => (tab = id)}><Icon name={icon} />{label}</button>{/each}
    </div>
    {#if tab === 'summary' && isDM && characters.length}
      <section class="parchment-sheet p-4 sm:p-6" aria-label={m.characters.partySummary}><PartySummary {characters} /></section>
    {:else if tab === 'fund'}
      <section class="parchment-sheet space-y-4 p-4 sm:p-6" aria-labelledby="fund">
        <div><h2 id="fund" class="text-2xl">{m.characters.partyFund}</h2><p class="text-ink-soft">{m.characters.fundHint}</p></div>
        <InventoryPanel {campaignId} isOwner dm={isDM} />
      </section>
    {:else}
    {#if myCharacter}
      <CharacterSheet character={myCharacter} isOwner showInventory onEdit={openEditModal} onDelete={handleDelete} onRestore={openRestore} />
    {:else if !isDM || !characters.length}
      <div class="parchment-sheet mx-auto max-w-xl p-6 sm:p-10 text-center">
        <Icon name="hero" class="mx-auto mb-3 text-5xl" />
        <h2 class="mb-2 text-2xl">{m.characters.noneTitle}</h2>
        <p class="mb-6">{m.characters.noneHint}</p>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" class="btn-ink" onclick={openCreateModal}>{m.characters.createMine}</button>
          <button type="button" class="btn-quiet" onclick={() => (restoring = { userId: $userStore?.uid || '', current: '' })}><Icon name="upload" />{m.characters.loadCopy}</button>
        </div>
      </div>
    {/if}

    {#if otherCharacters.length > 0}
      <section class:mt-8={!!myCharacter || !isDM}>
        <div class="page-head">
          <h2>{myCharacter || !isDM ? m.characters.companions : m.characters.title}</h2>
          {#if isDM && !myCharacter}<button type="button" class="btn-quiet" onclick={openCreateModal}><Icon name="plus" />{m.characters.create}</button>{/if}
        </div>
        <ul class="parchment-sheet overflow-clip">
          {#each otherCharacters as character (character.id)}
            <CharacterRow {character} canManage={isDM} onEdit={openEditModal} onDelete={handleDelete} onRestore={openRestore} />
          {/each}
        </ul>
      </section>
    {/if}
    {/if}
  {/if}
</div>

{#if restoring}<RestoreDialog {campaignId} target={restoring} onClose={() => (restoring = null)} />{/if}

<CharacterFormModal
  busy={submitting}
  {submitError}
  isOpen={showFormModal}
  {isEdit}
  {startStep}
  bind:form
  onSubmit={handleSubmit}
  onClose={handleClose}
/>
