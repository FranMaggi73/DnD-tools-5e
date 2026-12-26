<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText } from '$lib/api/catalogText';
  import { formatDate } from '$lib/i18n/format';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import type { RestoreReport } from '$lib/api/backup';
  import { BACKUP_MAX_SIZE, parseBackup, type CampaignCopy, type CharacterCopy } from '$lib/rules/backup';
  import { coinText, hasCoins } from '$lib/rules/coins';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  interface Props {
    campaignId: string;
    /** Para un solo personaje: de quién es la ficha y qué nombre tiene hoy, si ya existe. */
    target?: { userId: string; current: string } | null;
    /** Para toda la campaña: quiénes están en la mesa. Es lo que permite reponer sus fichas. */
    members?: { userId: string; userName: string }[];
    onClose: () => void;
  }

  let { campaignId, target = null, members = [], onClose }: Props = $props();

  let character = $state.raw<CharacterCopy | null>(null);
  let campaign = $state.raw<CampaignCopy | null>(null);
  let createdAt = $state('');
  let chosen = $state<Record<string, boolean>>({});
  let fund = $state(true);
  let calendar = $state(true);
  let creatures = $state(true);
  let templates = $state(true);
  let notes = $state(true);
  let maps = $state(true);
  let existing = $state<Record<string, string>>({});
  let error = $state('');
  let fileName = $state('');
  let busy = $state(false);
  let report = $state.raw<RestoreReport | null>(null);
  let restored = $state('');

  const isMember = (copy: CharacterCopy) => members.some((member) => member.userId === copy.userId);
  let picked = $derived(campaign?.characters.filter((copy) => chosen[copy.userId]) ?? []);
  // Un fondo vacío en la copia no se ofrece: cargarlo solo serviría para borrar el de ahora.
  let saved = $derived(campaign?.fund && (campaign.fund.items.length || hasCoins(campaign.fund.currency)) ? campaign.fund : null);
  let hasWork = $derived(picked.length > 0 || (fund && !!saved) || (calendar && !!campaign?.calendar) || (creatures && !!campaign?.creatures.length) || (templates && !!campaign?.templates.length) || (notes && !!campaign?.notes.length) || (maps && !!campaign?.maps?.length));
  let when = $derived(createdAt ? formatDate(createdAt, { dateStyle: 'long', timeStyle: 'short', hour12: false }) : '');

  async function choose(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    fileName = file?.name || '';
    character = campaign = null;
    error = '';
    if (!file) return;
    try {
      if (file.size > BACKUP_MAX_SIZE) throw new Error(m.backup.tooLarge);
      const backup = parseBackup(await file.text());
      if (target) {
        if (backup.kind !== 'character') throw new Error(m.backup.wrongKind);
        character = backup.character;
      } else {
        // Un personaje suelto también se puede reponer desde acá.
        const copy = backup.kind === 'campaign' ? backup.campaign : { name: '', openBestiary: false, characters: [backup.character], fund: null, calendar: null, creatures: [], templates: [], notes: [] };
        existing = Object.fromEntries((await api.getCampaignCharacters(campaignId)).map((entry) => [entry.userId, entry.name]));
        chosen = Object.fromEntries(copy.characters.map((entry) => [entry.userId, isMember(entry)]));
        campaign = copy;
      }
      createdAt = backup.createdAt;
    } catch (cause) {
      error = errorText(cause, m.backup.unreadable);
      input.value = fileName = '';
    }
  }
  async function restore() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      if (target && character) {
        await api.restoreCharacter(campaignId, target.userId, character);
        restored = character.form.name;
      } else if (campaign) report = await api.restoreCampaign(campaignId, campaign, { characters: picked.map((copy) => copy.userId), fund: fund && !!saved, calendar, creatures, templates, notes, maps });
    } catch (cause) {
      error = errorText(cause, m.backup.failed);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={target ? m.backup.characterTitle : m.backup.title} {busy} closeOnEscape={!busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if restored}
      <p class="flex items-start gap-2 font-bold text-heal" role="status"><Icon name="check" class="mt-0.5" />{m.backup.restored(restored)}</p>
    {:else if report}
      <div class="space-y-2" role="status">
        {#if report.characters.length}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{m.backup.charactersDone(report.characters.join(m.backup.list))}</p>{/if}
        {#if report.fund}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{m.backup.fundDone}</p>{/if}
        {#if report.calendar}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{m.backup.calendarDone}</p>{/if}
        {#if campaign?.creatures.length && creatures}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.creatures ? m.backup.creaturesAdded(report.creatures) : m.backup.creaturesSame}</p>{/if}
        {#if campaign?.templates.length && templates}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.templates ? m.backup.templatesAdded(report.templates) : m.backup.templatesSame}</p>{/if}
        {#if campaign?.notes.length && notes}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.notes ? m.backup.notesAdded(report.notes) : m.backup.notesSame}</p>{/if}
        {#if report.maps}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.maps.added ? m.backup.mapsAdded(report.maps.added) : m.backup.mapsSame}</p>{/if}
        {#if report.maps?.left}<p class="notice" role="alert">{m.backup.mapsLeft(report.maps.left)}</p>{/if}
      </div>
      {#each report.failed as { name, reason }}<p class="notice" role="alert">{m.backup.notLoaded(name, reason)}</p>{/each}
    {:else}
      <label class="field">{m.backup.file}
        <input type="file" accept=".json,application/json" class="picker sr-only" onchange={choose} disabled={busy} />
        <!-- El botón que dibuja el navegador sale en su idioma, no en el elegido. -->
        <span class="file"><span class="file-button">{m.backup.choose}</span><span class="min-w-0 break-words">{fileName || m.backup.noFile}</span></span>
        <small>{target ? m.backup.characterFileHint : m.backup.fileHint}</small>
      </label>
      {#if character && target}
        <div class="panel">
          <p><strong class="text-lg">{character.form.name}</strong><br />{m.backup.sheet(classText(character.form.class), character.form.level)} {m.backup.contents(m.backup.items(character.items.length), when)}</p>
        </div>
        {#if target.current}<p class="notice"><Icon name="warning" class="mt-0.5" /><span>{m.backup.replacesNow(target.current)}</span></p>{/if}
      {:else if campaign}
        <p>{campaign.name ? m.backup.campaignFrom(campaign.name, when) : m.backup.characterFrom(when)}</p>
        {#if campaign.characters.length}
          <fieldset>
            <legend class="group-title">{m.backup.characters}</legend>
            <ul>
              {#each campaign.characters as copy (copy.userId)}
                <li class="border-t border-ink/20 py-2">
                  <label class="flex items-start gap-3">
                    <input type="checkbox" class="checkbox mt-0.5" bind:checked={chosen[copy.userId]} disabled={busy || !isMember(copy)} />
                    <span class="min-w-0"><strong class="block break-words">{copy.form.name}</strong>
                      <span class="text-ink-soft">{copy.playerName ? m.backup.sheetOf(classText(copy.form.class), copy.form.level, copy.playerName) : m.backup.sheet(classText(copy.form.class), copy.form.level)}
                        {!isMember(copy) ? m.backup.notMember : existing[copy.userId] ? m.backup.replaces(existing[copy.userId]) : m.backup.createsNew}</span></span>
                  </label>
                </li>
              {/each}
            </ul>
          </fieldset>
        {/if}
        {#if saved}
          <label class="flex items-start gap-3 border-t border-ink/20 pt-3"><input type="checkbox" class="checkbox mt-0.5" bind:checked={fund} disabled={busy} /><span><strong class="block">{m.backup.fund}</strong><span class="text-ink-soft">{hasCoins(saved.currency) ? m.backup.fundItemsCoins(m.backup.items(saved.items.length), coinText(saved.currency)) : m.backup.fundItems(m.backup.items(saved.items.length))}</span></span></label>
        {/if}
        {#if campaign.calendar}
          <label class="flex items-start gap-3 border-t border-ink/20 pt-3"><input type="checkbox" class="checkbox mt-0.5" bind:checked={calendar} disabled={busy} /><span><strong class="block">{m.backup.calendar}</strong><span class="text-ink-soft">{m.backup.calendarEvents(campaign.calendar.events.length)}</span></span></label>
        {/if}
        {#if campaign.creatures.length || campaign.templates.length || campaign.notes.length || campaign.maps?.length}
          <fieldset class="space-y-2">
            <legend class="group-title">{m.backup.material}</legend>
            {#if campaign.creatures.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={creatures} disabled={busy} />{m.backup.ownCreatures(campaign.creatures.length)}</label>{/if}
            {#if campaign.templates.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={templates} disabled={busy} />{m.backup.templates(campaign.templates.length)}</label>{/if}
            {#if campaign.notes.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={notes} disabled={busy} />{m.backup.notes(campaign.notes.length)}</label>{/if}
            {#if campaign.maps?.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={maps} disabled={busy} />{m.backup.maps(campaign.maps.length)}</label>{/if}
            <p class="text-ink-soft">{m.backup.materialHint}</p>
          </fieldset>
        {/if}
      {/if}
    {/if}
  </div>
  {#snippet footer()}
    {#if restored || report}<button type="button" class="btn btn-primary" onclick={onClose}>{m.backup.done}</button>
    {:else}
      <button type="button" class="btn" onclick={onClose} disabled={busy}>{m.common.cancel}</button>
      <button type="button" class="btn btn-primary" onclick={restore} disabled={busy || (target ? !character : !hasWork)}>{busy ? m.backup.loading : target?.current && character ? m.backup.replace : m.backup.load}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .file { display: flex; align-items: center; gap: 0.75rem; width: 100%; cursor: pointer; font-weight: 400; padding: 0.5rem; border: 1px dashed var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); }
  .file-button { display: inline-flex; flex-shrink: 0; align-items: center; min-height: 2.25rem; padding-inline: 0.875rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: transparent; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
  .picker:focus-visible + .file { outline: 2px solid var(--ink); outline-offset: 2px; }
</style>
