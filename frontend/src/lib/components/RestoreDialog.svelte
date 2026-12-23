<script lang="ts">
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
  let creatures = $state(true);
  let templates = $state(true);
  let notes = $state(true);
  let existing = $state<Record<string, string>>({});
  let error = $state('');
  let busy = $state(false);
  let report = $state.raw<RestoreReport | null>(null);
  let restored = $state('');

  const isMember = (copy: CharacterCopy) => members.some((member) => member.userId === copy.userId);
  const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;
  let picked = $derived(campaign?.characters.filter((copy) => chosen[copy.userId]) ?? []);
  // Un fondo vacío en la copia no se ofrece: cargarlo solo serviría para borrar el de ahora.
  let saved = $derived(campaign?.fund && (campaign.fund.items.length || hasCoins(campaign.fund.currency)) ? campaign.fund : null);
  let hasWork = $derived(picked.length > 0 || (fund && !!saved) || (creatures && !!campaign?.creatures.length) || (templates && !!campaign?.templates.length) || (notes && !!campaign?.notes.length));
  let when = $derived(createdAt ? new Date(createdAt).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short', hour12: false }) : '');

  async function choose(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    character = campaign = null;
    error = '';
    if (!file) return;
    try {
      if (file.size > BACKUP_MAX_SIZE) throw new Error('El archivo es demasiado grande para ser una copia de Grimorio de Aventuras.');
      const backup = parseBackup(await file.text());
      if (target) {
        if (backup.kind !== 'character') throw new Error('Ese archivo es la copia de una campaña entera. La carga el DM desde la página de la campaña.');
        character = backup.character;
      } else {
        // Un personaje suelto también se puede reponer desde acá.
        const copy = backup.kind === 'campaign' ? backup.campaign : { name: '', openBestiary: false, characters: [backup.character], fund: null, creatures: [], templates: [], notes: [] };
        existing = Object.fromEntries((await api.getCampaignCharacters(campaignId)).map((entry) => [entry.userId, entry.name]));
        chosen = Object.fromEntries(copy.characters.map((entry) => [entry.userId, isMember(entry)]));
        campaign = copy;
      }
      createdAt = backup.createdAt;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo leer el archivo.';
      input.value = '';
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
      } else if (campaign) report = await api.restoreCampaign(campaignId, campaign, { characters: picked.map((copy) => copy.userId), fund: fund && !!saved, creatures, templates, notes });
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo cargar la copia.';
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={target ? 'Cargar un personaje' : 'Cargar una copia'} {busy} closeOnEscape={!busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if restored}
      <p class="flex items-start gap-2 font-bold text-heal" role="status"><Icon name="check" class="mt-0.5" />{restored} quedó como en la copia.</p>
    {:else if report}
      <div class="space-y-2" role="status">
        {#if report.characters.length}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />Personajes cargados: {report.characters.join(', ')}.</p>{/if}
        {#if report.fund}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />El fondo del grupo quedó como en la copia.</p>{/if}
        {#if campaign?.creatures.length && creatures}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.creatures ? `Se ${report.creatures === 1 ? 'sumó' : 'sumaron'} ${count(report.creatures, 'criatura', 'criaturas')} a las tuyas.` : 'Tus criaturas ya estaban.'}</p>{/if}
        {#if campaign?.templates.length && templates}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.templates ? `Se ${report.templates === 1 ? 'sumó' : 'sumaron'} ${count(report.templates, 'plantilla', 'plantillas')} de encuentros.` : 'Las plantillas ya estaban todas.'}</p>{/if}
        {#if campaign?.notes.length && notes}<p class="flex items-start gap-2"><Icon name="check" class="mt-0.5" />{report.notes ? `Se ${report.notes === 1 ? 'sumó' : 'sumaron'} ${count(report.notes, 'nota', 'notas')}.` : 'Las notas ya estaban todas.'}</p>{/if}
      </div>
      {#each report.failed as { name, reason }}<p class="notice" role="alert">{name} no se cargó: {reason}</p>{/each}
    {:else}
      <label class="field">Archivo de la copia
        <input type="file" accept=".json,application/json" class="file" onchange={choose} disabled={busy} />
        <small>{target ? 'El que se baja con «Descargar una copia», en las opciones del personaje.' : 'El que se baja con «Descargar una copia», en las opciones de la campaña o de un personaje.'}</small>
      </label>
      {#if character && target}
        <div class="panel">
          <p><strong class="text-lg">{character.form.name}</strong><br />{character.form.class}, nivel {character.form.level}. {count(character.items.length, 'objeto', 'objetos')}. Copia del {when}.</p>
        </div>
        {#if target.current}<p class="notice"><Icon name="warning" class="mt-0.5" /><span>Reemplaza la ficha, el inventario, las monedas y los contadores que hoy tiene {target.current}. Lo de ahora se pierde: si dudás, descargá antes una copia.</span></p>{/if}
      {:else if campaign}
        <p>{campaign.name ? `Copia de «${campaign.name}»` : 'Copia de un personaje'} del {when}.</p>
        {#if campaign.characters.length}
          <fieldset>
            <legend class="group-title">Personajes</legend>
            <ul>
              {#each campaign.characters as copy (copy.userId)}
                <li class="border-t border-ink/20 py-2">
                  <label class="flex items-start gap-3">
                    <input type="checkbox" class="checkbox mt-0.5" bind:checked={chosen[copy.userId]} disabled={busy || !isMember(copy)} />
                    <span class="min-w-0"><strong class="block break-words">{copy.form.name}</strong>
                      <span class="text-ink-soft">{copy.form.class}, nivel {copy.form.level}{copy.playerName ? `, de ${copy.playerName}` : ''}.
                        {!isMember(copy) ? 'Quien lo juega no está en esta campaña: invitalo y volvé a cargar la copia.' : existing[copy.userId] ? `Reemplaza todo lo que hoy tiene ${existing[copy.userId]}.` : 'Se crea de nuevo.'}</span></span>
                  </label>
                </li>
              {/each}
            </ul>
          </fieldset>
        {/if}
        {#if saved}
          <label class="flex items-start gap-3 border-t border-ink/20 pt-3"><input type="checkbox" class="checkbox mt-0.5" bind:checked={fund} disabled={busy} /><span><strong class="block">Fondo del grupo</strong><span class="text-ink-soft">{count(saved.items.length, 'objeto', 'objetos')}{hasCoins(saved.currency) ? ` y ${coinText(saved.currency)}` : ''}. Reemplaza lo que hoy tenga el fondo.</span></span></label>
        {/if}
        {#if campaign.creatures.length || campaign.templates.length || campaign.notes.length}
          <fieldset class="space-y-2">
            <legend class="group-title">Material del DM</legend>
            {#if campaign.creatures.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={creatures} disabled={busy} />{count(campaign.creatures.length, 'criatura propia', 'criaturas propias')}</label>{/if}
            {#if campaign.templates.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={templates} disabled={busy} />{count(campaign.templates.length, 'plantilla de encuentro', 'plantillas de encuentros')}</label>{/if}
            {#if campaign.notes.length}<label class="flex items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={notes} disabled={busy} />{count(campaign.notes.length, 'nota', 'notas')}</label>{/if}
            <p class="text-ink-soft">Se suman a lo que ya hay. Lo repetido no se duplica.</p>
          </fieldset>
        {/if}
      {/if}
    {/if}
  </div>
  {#snippet footer()}
    {#if restored || report}<button type="button" class="btn btn-primary" onclick={onClose}>Listo</button>
    {:else}
      <button type="button" class="btn" onclick={onClose} disabled={busy}>Cancelar</button>
      <button type="button" class="btn btn-primary" onclick={restore} disabled={busy || (target ? !character : !hasWork)}>{busy ? 'Cargando…' : target?.current && character ? 'Reemplazar' : 'Cargar'}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .file { width: 100%; padding: 0.5rem; border: 1px dashed var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); }
  .file::file-selector-button { min-height: 2.25rem; margin-right: 0.75rem; padding-inline: 0.875rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: transparent; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
  .file:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
</style>
