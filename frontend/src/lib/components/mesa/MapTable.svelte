<script lang="ts">
  import { tick, untrack, type Snippet } from 'svelte';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { formatList } from '$lib/i18n/format';
  import Icon, { type IconName } from '$lib/components/Icon.svelte';
  import Tabs from '$lib/components/Tabs.svelte';
  import MapView, { type MapTool } from '$lib/mesa/MapView.svelte';
  import { playerScene } from '$lib/mesa/stored';
  import { toCell, tokenDistance, type Scene, type Token } from '$lib/mesa/scene';
  import type { Combatant } from '$lib/types';
  import { getCreature } from '$lib/api/creatures';
  import { fighterName } from '$lib/api/catalogText';
  import { Measuring } from '$lib/mesa/measuring.svelte';
  import { LiveMap } from './live.svelte';
  import type { Fight } from './fight.svelte';
  import NewFight from './NewFight.svelte';
  import TurnSteps from './TurnSteps.svelte';
  import { asPlayer, badgeOf, characterSpeed, creatureSpeed, exposed, fighterOf, isOf, seenCharacter, seenFighter, type Fighter } from './onMap';
  import { placeFighters, reshape } from './placing';
  import { Aim, type Doer } from './aim.svelte';
  import AimPanel from './AimPanel.svelte';
  import FighterPanel from './FighterPanel.svelte';
  import { areaCells, behindWalls, besideToken, tokensIn, type Area } from '$lib/mesa/measure';
  import { Sight } from '$lib/mesa/vision';
  import type { MapAction } from '$lib/rules/mapActions';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import MeasurePanel from './MeasurePanel.svelte';
  import MapsDialog from './MapsDialog.svelte';
  import MapSettings from './MapSettings.svelte';
  import AddTokens from './AddTokens.svelte';
  import TokenPanel from './TokenPanel.svelte';
  import LightPanel from './LightPanel.svelte';
  import DoorPanel from './DoorPanel.svelte';
  interface Props {
    fight: Fight;
    /** Quien dirige quiere iniciar un combate: se eligen las fichas. */
    starting?: boolean;
    /** La lista de turnos, si hay un combate. Va al costado; en el celular, en otra pestaña. */
    turns?: Snippet;
    /** Para quien dirige: seguir sin el mapa. */
    onLeave?: () => void;
  }

  let { fight, starting = $bindable(false), turns, onLeave }: Props = $props();
  const { campaignId, uid, isDM: isMaster } = untrack(() => fight);
  const live = new LiveMap(campaignId, uid, isMaster);

  const measure = new Measuring();

  let view = $state<MapView>();
  let tool = $state<MapTool>('select');
  let selected = $state('');
  let gridCells = $state(1);
  let showGrid = $state(true);
  let mapsOpen = $state(false);
  let adding = $state(false);

  /** En el celular, qué se ve. En la compu el mapa está siempre. */
  let tab = $state<'map' | 'turns'>('map');
  /** Qué hay al costado: los turnos o, para quien dirige, lo del mapa. */
  let side = $state<'turns' | 'edit'>('turns');
  const FOLDED = 'dnd-mesa-turnos';
  let folded = $state(false);
  try { folded = localStorage.getItem(FOLDED) === 'no'; } catch { /* a la vista */ }
  function fold() {
    folded = !folded;
    try { localStorage.setItem(FOLDED, folded ? 'no' : 'si'); } catch { /* solo por esta vez */ }
  }
  const panel = $props.id();

  /** Lo que dijo la ficha del personaje al agregarla. */
  let checked = $state.raw<{ id: string; darkvision: number | null } | null>(null);

  let scene = $derived(live.scene);
  /** Lo que se dibuja: imitando a alguien, solo lo que le llegaría. */
  let drawn = $derived(scene && live.viewer ? playerScene(scene) : scene);
  let shown = $derived(!!live.map && live.table.mapId === live.map.id);
  let own = $derived(live.eyes ? live.tokens.filter(({ userId, hidden }) => userId === live.eyes && !hidden).map(({ id }) => id) : null);
  /** Quiénes tienen ficha en este mapa. */
  let players = $derived(isMaster ? [...new Map(live.tokens.filter(({ userId, hidden }) => userId && !hidden).map((entry) => [entry.userId!, entry.name]))] : []);
  let token = $derived(scene?.tokens.find(({ id }) => id === selected));
  let light = $derived(scene?.lights.find(({ id }) => id === selected));
  let door = $derived(scene?.walls.find(({ id, kind }) => id === selected && kind !== 'wall'));
  const movable = (entry: Token) => (isMaster ? !live.viewer : !live.table.locked && !entry.locked);
  $effect(() => { void live.mapId; selected = ''; tool = 'select'; live.viewer = ''; measure.clear(); });
  $effect(() => { if (live.viewer && !players.some(([id]) => id === live.viewer)) live.viewer = ''; });

  // ----- El combate sobre el mapa -----

  /** Los combatientes como los conoce quien mira. Imitando a alguien, solo lo que le llegaría. */
  let fighters = $derived<Fighter[]>(!isMaster ? fight.shown : live.viewer ? asPlayer(fight.combatants) : fight.combatants);
  let sheets = $derived(live.viewer ? fight.characters.filter(({ userId }) => userId === live.viewer) : fight.characters);
  let badges = $derived(Object.fromEntries(live.tokens.flatMap((entry) => {
    // De la ficha propia se sabe más que lo que ve la mesa.
    const fighter = fighterOf(entry, fighters), sheet = sheets.find(({ id }) => id === entry.characterId);
    const seen = fighter && 'rules' in fighter ? seenFighter(fighter) : sheet ? seenCharacter(sheet) : fighter && seenFighter(fighter);
    return seen ? [[entry.id, badgeOf(seen, fighter?.id === fight.turnId)]] : [];
  })));
  /** La ficha de quien tiene el turno. */
  let actor = $derived(fight.current ? live.tokens.find((entry) => isOf(entry, fight.current!)) : undefined);
  let turnKey = $derived(fight.encounter && fight.turnId ? `${fight.encounter.id}:${fight.round}:${fight.turnId}` : '');
  let acting = $derived(!!actor && !live.viewer && (isMaster || !!own?.includes(actor.id)));
  const spentBy = (entry?: Token) => (entry && entry.id === actor?.id && entry.moved?.turn === turnKey ? entry.moved.feet : 0);
  /** Lo que se movió en su turno se suma, y se guarda en la misma escritura que el lugar. */
  function change(next: Scene, step?: { id: string; feet: number }) {
    const before = step && actor?.id === step.id ? actor : undefined;
    if (before && step) {
      const moved = before.moved?.turn === turnKey ? { ...before.moved, feet: before.moved.feet + step.feet } : { turn: turnKey, feet: step.feet, x: before.x, y: before.y };
      next = { ...next, tokens: next.tokens.map((entry) => (entry.id === step.id ? { ...entry, moved } : entry)) };
    }
    if (isMaster) live.change(next); else live.move(next);
  }
  const setActor = (patch: Partial<Token>) => { if (scene && actor) change({ ...scene, tokens: scene.tokens.map((entry) => (entry.id === actor!.id ? { ...entry, ...patch } : entry)) }); };
  /** De vuelta adonde empezó el turno, sin haber gastado nada. */
  const backToStart = () => { const moved = actor?.moved; if (moved) setActor({ x: moved.x, y: moved.y, moved: { ...moved, feet: 0 } }); };
  const forget = () => { if (actor) setActor({ moved: { turn: turnKey, feet: 0, x: actor.x, y: actor.y } }); };

  // Al cambiar el turno, el mapa va a esa ficha. Al abrir la pantalla no se mueve.
  let last = '';
  $effect(() => {
    const key = turnKey, id = actor?.id;
    if (!key || !id) return;
    const passed = last && last !== key;
    last = key;
    if (passed) untrack(() => { if (!measuring) view?.center(id); });
  });

  let missing = $derived(isMaster && !live.viewer && !live.loading ? fight.combatants.filter((fighter) => !live.tokens.some((entry) => isOf(entry, fighter))) : []);
  let ignored = $state.raw<string[]>([]);
  let offered = $derived(missing.filter(({ id }) => !ignored.includes(id)));
  let placing = $state(false);
  async function put(list: Combatant[]) {
    if (!scene || placing) return;
    placing = true;
    try { await placeFighters(live, list, fight.characters, toCell(scene.grid, view?.middle() ?? { x: scene.width / 2, y: scene.height / 2 })); }
    catch (cause) { live.failure = { cause, saving: true }; } finally { placing = false; }
  }
  // Las invocaciones no esperan: van al lado de quien las trajo.
  $effect(() => {
    const ready = missing.filter(({ id, allyId }) => fight.fresh.includes(id) && allyId && live.tokens.some(({ characterId }) => characterId === allyId));
    if (!ready.length || placing) return;
    untrack(() => { fight.fresh = fight.fresh.filter((id) => !ready.some((fighter) => fighter.id === id)); put(ready); });
  });
  // Transformarse cambia el tamaño y la visión de la ficha. Lo escribe el dispositivo de quien dirige.
  $effect(() => {
    if (!isMaster || live.loading) return;
    void live.tokens;
    const { characters } = fight;
    untrack(() => { reshape(live, characters).catch((cause) => { live.failure = { cause, saving: true }; }); });
  });
  // Ocultar escribe las dos cosas juntas, pero llegan por separado: se espera un momento antes de corregir.
  let leaked = $derived(isMaster && !live.loading ? exposed(live.tokens, fight.combatants).map(({ id }) => id).join(' ') : '');
  $effect(() => {
    if (!leaked) return;
    const ids = leaked.split(' ');
    const wait = setTimeout(() => { const { scene } = live; if (scene) live.change({ ...scene, tokens: scene.tokens.map((entry) => (ids.includes(entry.id) ? { ...entry, hidden: true } : entry)) }, false); }, 1500);
    return () => clearTimeout(wait);
  });
  // ----- Lo que hace cada quien desde su ficha -----

  const aim = new Aim();
  /** El combatiente que se tocó. */
  let actsId = $state('');
  let acts = $derived(fighters.find(({ id }) => id === actsId));
  /** Se eligió marcar un área, que se acomoda con la herramienta de siempre. */
  let aimArea = $derived(aim.action?.save && tool === 'area' ? measure.area : null);
  let shaping = $state(false);
  let panelOpen = $derived(!!turns && !live.viewer && !!(aim.action || acts));
  /** Las que se pueden señalar: solo las que ve quien mira. */
  let options = $derived(aim.action ? (view?.visible() ?? []).flatMap((entry) => { const fighter = fighterOf(entry, fighters); return fighter ? [{ token: entry, fighter }] : []; }) : []);
  let doer = $derived(aim.by && options.find(({ fighter }) => fighter.id === aim.by!.fighterId)?.token);
  let reached = $derived(aimArea ? (view?.reading().area?.tokens ?? []).flatMap(({ token: { id }, behind }) => { const found = options.find((entry) => entry.token.id === id); return found ? [{ id: found.fighter.id, behind }] : []; }) : []);
  let marked = $derived(aimArea ? [] : options.filter(({ fighter }) => aim.targets.includes(fighter.id)).map((entry) => entry.token.id));
  /** El personaje propio, o su invocación si le toca a ella. Para quien dirige, quien tiene el turno. */
  let myself = $derived(isMaster ? fight.current : fight.summonTurn ? fight.current : fight.myFighter && fighters.find(({ id }) => id === fight.myFighter!.id));
  let paneBox = $state<HTMLElement>();
  let mapBox = $state<HTMLElement>();
  /** En el celular el panel queda abajo del mapa: se acerca para que se vean los dos. */
  function reveal() { tab = 'map'; if (isMaster) side = 'turns'; tick().then(() => { if (!paneBox || !mapBox || matchMedia('(min-width: 1024px)').matches) return;
    const top = scrollY + paneBox.getBoundingClientRect().top - parseFloat(getComputedStyle(mapBox).top) - mapBox.offsetHeight - 8;
    scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }); }
  function openActs(id: string) { if (aim.action) stopAim(); actsId = id; tool = 'select'; reveal(); }
  function tapped(entry: Token | null) {
    if (!turns || live.viewer) return;
    const fighter = entry && fighterOf(entry, fighters);
    if (!fighter) actsId = ''; else if (fighter.id !== actsId) { actsId = fighter.id; if (side === 'turns') reveal(); }
  }
  function placeArea(action: MapAction) {
    if (!scene || !view) return;
    // Arranca donde seguramente va: sobre el enemigo a la vista más cercano, o apuntándole.
    const entry = doer ?? live.tokens.find(({ id, characterId }) => own?.includes(id) && characterId), foe = entry && options.filter(({ token: { id }, fighter }) => id !== entry.id && fighter.type === 'creature' && !fighter.allyId && !('state' in fighter && fighter.state === 'dead') && !('rules' in fighter && fighter.rules.lifeState === 'dead'))
      .sort((a, b) => tokenDistance(scene!.grid, entry, a.token) - tokenDistance(scene!.grid, entry, b.token))[0]?.token;
    const angle = entry && foe ? ((Math.round((Math.atan2(foe.y - entry.y, foe.x - entry.x) * 180) / Math.PI / 5) * 5) + 360) % 360 : 0;
    const from = action.area?.self && entry ? (action.area.shape === 'circle' ? entry : besideToken(entry, angle)) : foe ?? toCell(scene.grid, view.middle());
    measure.place(from, { ...(action.area ? { shape: action.area.shape, size: action.area.size, width: action.area.width } : {}), angle, label: action.shown.slice(0, 40) });
    shaping = !action.area;
    tool = 'area';
  }
  /** Lo que sale de quien lo lanza gira alrededor de su ficha. */
  function turnArea(degrees: number) {
    measure.turn(degrees);
    if (aim.action?.area?.self && doer && measure.area) { const { x, y } = besideToken(doer, measure.area.angle); measure.shape({ x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 }); }
  }
  function startAim(by: Doer, action: MapAction) {
    aim.start(by, action);
    actsId = by.fighterId;
    measure.dropArea();
    tool = 'select';
    if (action.save && action.area) placeArea(action);
    reveal();
  }
  function stopAim() {
    aim.stop();
    if (tool === 'area') { measure.dropArea(); tool = 'select'; }
  }
  $effect(() => { if (!fight.encounter) untrack(() => { stopAim(); actsId = ''; }); });
  // Un conjuro lanzado desde la ficha sigue acá.
  $effect(() => {
    combatActions.ready = !scene || live.viewer ? '' : fight.encounter ? 'fight' : 'map';
    return () => { combatActions.ready = ''; };
  });
  $effect(() => {
    const { cast } = combatActions;
    if (!cast) return;
    untrack(() => {
      combatActions.cast = null;
      const { characterId, action } = cast, fighter = fighters.find((entry) => entry.characterId === characterId);
      if (fighter && (action.bonus !== null || action.save)) startAim({ fighterId: fighter.id, name: fighter.name, characterId, secret: 'hidden' in fighter && !!fighter.hidden }, action);
      // Sin nada que tirar, queda la forma lista para mostrarla a la mesa.
      else if (action.area) { stopAim(); placeArea(action); tab = 'map'; }
    });
  });
  /** A quiénes alcanza de verdad un área, con todas las fichas y todas las paredes. Solo para quien dirige. */
  function reach(area: Area): string[] {
    if (!scene) return [];
    const sight = new Sight(), cells = areaCells(area, scene.grid);
    sight.update(scene.walls);
    return tokensIn(live.tokens, cells, behindWalls(area, cells, scene.grid, sight.walls)).filter(({ behind }) => !behind).flatMap(({ token: entry }) => fighterOf(entry, fight.combatants)?.id ?? []);
  }
  $effect(() => { if (!isMaster) return; combatActions.reach = reach; return () => { combatActions.reach = null; }; });
  /** El área que espera a quien dirige también se ve en su mapa, si es del mapa que está a la vista. */
  let asked = $derived(isMaster && shown && combatActions.waiting[0]?.area ? [{ ...combatActions.waiting[0].area, id: 'pedida', userId: '' }] : []);
  /** Las que se eligen al abrir la ventana del combate; sin nada, las que vienen marcadas. */
  let joining = $state('');

  const labels = $derived({ map: m.mesa.mapLabel, feet: m.mesa.feet });
  const TOOLS = $derived<{ id: MapTool; label: string; icon: IconName; help: string }[]>([
    { id: 'select', label: m.mesa.tools.select, icon: 'focus', help: isMaster ? m.mesa.tools.selectHelpLights : live.map?.fog ? m.mesa.tools.selectHelpSight : m.mesa.tools.selectHelpPlayer },
    { id: 'ruler', label: m.mesa.tools.ruler, icon: 'ruler', help: m.mesa.tools.rulerHelp },
    { id: 'route', label: m.mesa.tools.route, icon: 'route', help: !measure.tokenId ? m.mesa.measure.pickToken : measure.marking ? m.mesa.measure.hardHelp : m.mesa.tools.routeHelp },
    { id: 'area', label: m.mesa.tools.area, icon: 'area', help: m.mesa.tools.areaHelp },
    ...(isMaster && !live.viewer ? [
      { id: 'wall', label: m.mesa.tools.wall, icon: 'wall', help: m.mesa.tools.wallHelp }, { id: 'door', label: m.mesa.tools.door, icon: 'door', help: m.mesa.tools.doorHelp },
      { id: 'secret', label: m.mesa.tools.secret, icon: 'secret', help: m.mesa.tools.secretHelp }, { id: 'light', label: m.mesa.tools.light, icon: 'torch', help: m.mesa.tools.lightHelp },
      { id: 'erase', label: m.mesa.tools.erase, icon: 'eraser', help: m.mesa.tools.eraseHelp }
    ] as const : [])
  ]);
  let help = $derived(tool === 'grid' ? m.mesa.grid.markHelp(gridCells) : TOOLS.find(({ id }) => id === tool)?.help ?? '');
  // Durante un combate quedan a mano las de jugar; las de armar el mapa, a un toque.
  const PLAY = ['select', 'ruler', 'route', 'area'];
  let building = $state(false);
  let atHand = $derived(turns && !building ? TOOLS.filter(({ id }) => PLAY.includes(id)) : TOOLS);
  let measuring = $derived(tool === 'ruler' || tool === 'route' || tool === 'area');
  let walker = $derived(tool === 'route' ? live.tokens.find(({ id }) => id === measure.tokenId) : undefined);
  /** Cada medida arranca lista: con la ficha que estaba elegida, o con un área a la vista. */
  function choose(next: MapTool) {
    tool = next;
    if (next === 'route' && !measure.tokenId) measure.pick(live.tokens.find(({ id }) => id === selected) ?? live.tokens.find(({ id }) => (own ? own.includes(id) && (own.length === 1 || id === actor?.id) : id === actor?.id)));
    if (next === 'area' && !measure.area && view && scene) measure.place(toCell(scene.grid, view.middle()));
  }
  // La velocidad la dice la ficha: la propia o, para quien dirige, cualquiera. De lo demás no hay dato, y se puede escribir.
  const slugOf = (entry: Token) => (isMaster && live.secret.creatures[entry.id]) || fighterOf(entry, fighters)?.monsterSlug || '';
  let slug = $derived.by(() => {
    const entry = walker ?? actor;
    return entry && !entry.characterId ? slugOf(entry) : '';
  });
  /** Las velocidades de las criaturas que se miraron, según el catálogo. */
  let speeds = $state.raw<Record<string, number | null>>({});
  $effect(() => {
    const wanted = slug;
    if (wanted && !(wanted in untrack(() => speeds))) getCreature(wanted).then(({ speed }) => speed?.walk ?? null, () => null).then((feet) => { speeds = { ...speeds, [wanted]: feet }; });
  });
  function speedOfToken(entry?: Token): number | null {
    if (!entry) return null;
    const sheet = fight.characters.find(({ id }) => id === entry.characterId);
    if (sheet) return characterSpeed(sheet);
    const feet = speeds[slugOf(entry)] ?? null;
    return feet === null ? null : creatureSpeed(feet, fighterOf(entry, fighters));
  }
  $effect(() => { measure.sheet = speedOfToken(walker); measure.spent = spentBy(walker); });
  function onkeydown(event: KeyboardEvent) {
    if (!isMaster || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
    if ((event.target as Element).closest('input, textarea, select, [role="dialog"]')) return;
    event.preventDefault();
    live.undo();
  }
</script>

<svelte:window {onkeydown} />

{#snippet steps()}
  {#if actor}<TurnSteps name={fighterName(fight.current!)} used={spentBy(actor)} speed={measure.typed[actor.id] ?? speedOfToken(actor)} mine={!isMaster} onAct={() => openActs(fight.turnId)} onCenter={() => view?.center(actor!.id)} onRoute={() => { selected = actor!.id; measure.pick(actor); tool = 'route'; }} onBack={backToStart} onForget={forget} />{/if}
{/snippet}
{#snippet choices()}
  {#if turns && isMaster}
    <div class="segmented choices" role="group" aria-label={m.table.side}>
      <button type="button" aria-pressed={side === 'turns'} onclick={() => (side = 'turns')}>{m.table.turns}</button>
      <button type="button" aria-pressed={side === 'edit'} onclick={() => (side = 'edit')}>{m.table.mapSide}</button>
    </div>
  {/if}
{/snippet}

{#if live.failure}
  <div class="notice mb-2" role="alert">
    <span>{live.failure.saving ? m.mesa.saveFailed : m.mesa.loadFailed} {errorText(live.failure.cause)}</span>
    <span class="flex shrink-0 gap-1">
      {#if !live.failure.saving}<button type="button" class="btn-quiet" onclick={() => live.retry()}>{m.common.retry}</button>{/if}
      <button type="button" class="btn-icon" aria-label={m.common.close} onclick={() => (live.failure = null)}><Icon name="close" /></button>
    </span>
  </div>
{/if}
{#if live.offline && !live.loading}
  <p class="offline" role="status"><Icon name="warning" />{live.pending ? m.mesa.offlinePending : m.mesa.offline}</p>
{/if}

{#if live.loading}
  <p class="flex items-center justify-center gap-2 py-16 text-[#ecdcb6]" role="status"><span class="loading loading-spinner"></span>{m.mesa.opening}</p>
{:else if !live.map || !scene}
  <div class="parchment-sheet mx-auto mt-6 max-w-xl p-6 text-center">
    <Icon name="map" class="mx-auto mb-3 text-5xl" />
    <h1 class="mb-2 text-2xl">{isMaster ? m.mesa.noMaps : m.mesa.nothingShown}</h1>
    <p>{isMaster ? m.mesa.noMapsHint : m.mesa.nothingShownHint}</p>
    {#if isMaster}<div class="mt-4 flex flex-wrap justify-center gap-3"><button type="button" class="btn-ink" onclick={() => (mapsOpen = true)}><Icon name="plus" />{m.mesa.maps.add}</button>{#if onLeave}<button type="button" class="btn-quiet" onclick={onLeave}>{m.table.withoutMap}</button>{/if}</div>{/if}
  </div>
  {#if turns}<div class="mt-4">{@render turns()}</div>{/if}
{:else}
  <div class={['table', turns ? `fighting on-${tab} side-${isMaster ? side : 'turns'}` : isMaster && 'master', { folded: turns && folded, acting: panelOpen }]}>
    {#if turns}<Tabs tabs={[{ id: 'map', label: m.mesa.link, icon: 'map' }, { id: 'turns', label: m.table.turns, icon: 'swords' }]} selected={tab} label={m.table.parts} panel={`${panel}-${tab}`} onSelect={(id) => (tab = id)} class="switch" />{/if}
    <div class="stage" id={`${panel}-map`}>
      <div class={['bar', turns && !isMaster && 'heading']}>
        {#if isMaster}
          <button type="button" class="name" onclick={() => (mapsOpen = true)}><Icon name="map" /><span class="truncate">{live.map.name}</span><Icon name="down" /></button>
          <button type="button" class="share" aria-pressed={shown} title={shown ? m.mesa.maps.hide : m.mesa.maps.show} onclick={() => live.setTable({ mapId: shown ? '' : live.mapId })}>
            <Icon name={shown ? 'eye' : 'hidden'} />{shown ? m.mesa.maps.shown : m.mesa.maps.notShown}
          </button>
        {:else}<h1 class="name plain"><span class="truncate">{live.map.name}</span></h1>{/if}
        {#if turns}<button type="button" class="share fold" aria-expanded={!folded} onclick={fold}><Icon name={folded ? 'left' : 'right'} />{folded ? m.table.showTurns : m.table.hideTurns}</button>{/if}
        {#if onLeave}<button type="button" class="tool" aria-label={m.table.withoutMap} title={m.table.withoutMap} onclick={onLeave}><Icon name="close" /></button>{/if}
      </div>
      <div class="bar tools" role="toolbar" aria-label={m.mesa.tools.label}>
        {#each atHand as { id, label, icon } (id)}
          <button type="button" class="tool" aria-pressed={tool === id} aria-label={label} title={label} onclick={() => choose(id)}><Icon name={icon} /></button>
        {/each}
        {#if turns && myself && !live.viewer && !(acting && !isMaster)}<button type="button" class="tool" aria-label={m.table.actionsOf(fighterName(myself))} title={m.table.actionsOf(fighterName(myself))} onclick={() => openActs(myself!.id)}><Icon name="swords" /></button>{/if}
        {#if isMaster && !live.viewer}
          {#if turns}<button type="button" class="tool" aria-pressed={building} aria-label={m.table.build} title={m.table.build} onclick={() => { building = !building; if (!building && !PLAY.includes(tool)) tool = 'select'; }}><Icon name="wall" /></button>{/if}
          <button type="button" class="tool" aria-label={m.mesa.undo} title={m.mesa.undo} disabled={!live.canUndo} onclick={() => live.undo()}><Icon name="undo" /></button>
          <button type="button" class="tool" aria-label={m.mesa.tokens.add} title={m.mesa.tokens.add} onclick={() => (adding = true)}><Icon name="plus" /></button>
        {/if}
      </div>
      <!-- Quien juega lo tiene arriba del mapa: en el celular, abajo no se vería. -->
      {#if acting && !isMaster && tool !== 'route' && !aim.action}{@render steps()}{/if}
      <!-- Arriba del mapa: abajo, en una pantalla baja, no se vería. -->
      {#if offered.length}
        <div class="parchment-sheet unplaced" role="status">
          <p>{m.table.unplaced(formatList(offered.map(fighterName)))}</p>
          <span><button type="button" class="btn-ink" disabled={placing} onclick={() => put(offered)}><Icon name="plus" />{m.table.place}</button><button type="button" class="btn-quiet" onclick={() => (ignored = [...ignored, ...offered.map(({ id }) => id)])}>{m.table.notNow}</button></span>
        </div>
      {/if}
      <div class={['map', { measuring }]} bind:this={mapBox}>
        <MapView bind:this={view} scene={drawn!} image={live.image} {own} fog={live.map.fog} explored={live.explored} onExplore={() => live.noteExplored()} {movable} {tool} {gridCells} bind:selected {showGrid} {measure} areas={[...live.areas, ...asked]} diagonals={live.table.diagonals} {labels}
          {badges} targets={marked} onPick={panelOpen && aim.action && !aim.locked ? (entry) => { const fighter = fighterOf(entry, fighters); if (fighter && (fighter.id !== aim.by?.fighterId || aim.action?.save)) aim.pick(fighter.id); } : null} onTap={tapped}
          onChange={(next, step) => { change(next, step); if (tool === 'grid') tool = 'select'; }} />
        {#if live.eyes && live.map.fog && !own?.length}<p class="alone parchment-sheet">{m.mesa.sight.noToken}</p>{/if}
        {#if !live.image}<p class="wait" role="status"><span class="loading loading-spinner"></span>{m.mesa.pictureLoading}</p>{/if}
        <div class="zoomers">
          {#if own?.length}<button type="button" class="tool" aria-label={m.mesa.zoom.own} title={m.mesa.zoom.own} onclick={() => view?.toOwn()}><Icon name="hero" /></button>{/if}
          <button type="button" class="tool" aria-label={m.mesa.zoom.in} title={m.mesa.zoom.in} onclick={() => view?.zoom(1.3)}><Icon name="plus" /></button>
          <button type="button" class="tool" aria-label={m.mesa.zoom.out} title={m.mesa.zoom.out} onclick={() => view?.zoom(1 / 1.3)}><Icon name="minus" /></button>
          <button type="button" class="tool" aria-label={m.mesa.zoom.all} title={m.mesa.zoom.all} onclick={() => view?.fitAll()}><Icon name="map" /></button>
        </div>
      </div>
      <p class="help hint">{live.viewer ? m.mesa.sight.viewing(players.find(([id]) => id === live.viewer)?.[1] ?? '') : help}</p>
      {#if acting && isMaster && !aim.action}{@render steps()}{/if}
      {#if (measuring && !aimArea) || (aimArea && shaping && !aim.locked) || (live.areas.length && !aimArea)}<MeasurePanel {live} {measure} {tool} reading={view?.reading()} onFollow={() => view?.follow()} onDrop={() => view?.dropStop()} onEdit={() => (tool = 'area')} />{/if}
      {#if !isMaster && live.table.locked}<p class="help"><Icon name="lock" /> {m.mesa.tokens.allLockedPlayer}</p>{/if}
    </div>
    {#if turns && panelOpen}
      <div class="act" bind:this={paneBox}>
        {@render choices()}
        {#if aim.action}
          {#key aim.turn}<AimPanel {fight} {aim} scene={scene} diagonals={live.table.diagonals} from={doer ?? undefined} {options} walled={(from, to) => !!view?.between(from, to)} area={aimArea} reached={reached.map(({ id }) => id)} behind={reached.filter(({ behind }) => behind).map(({ id }) => id)} bind:shaping
            self={!!aim.action.area?.self} onTurn={turnArea} onArea={(on) => { if (on) placeArea(aim.action!); else { measure.dropArea(); tool = 'select'; } }} onClose={stopAim} />{/key}
        {:else if acts}{#key acts.id}<FighterPanel {fight} fighter={acts} onAim={startAim} onClose={() => (actsId = '')} />{/key}{/if}
      </div>
    {/if}
    {#if turns}
      <div class="column turns" id={`${panel}-turns`} data-turns>
        {@render choices()}
        {@render turns()}
      </div>
    {/if}
    {#if isMaster}
      <aside class="column edit">{@render choices()}<div class="parchment-sheet panel-side">
        {#if players.length}
          <label class="as">{m.mesa.sight.viewAs}
            <select class="field-ink" value={live.viewer} onchange={(event) => { live.viewer = event.currentTarget.value; tool = 'select'; selected = ''; }}>
              <option value="">{m.mesa.sight.viewAsMe}</option>{#each players as [id, name] (id)}<option value={id}>{name}</option>{/each}
            </select>
          </label>
        {/if}
        {#if live.viewer}<!-- Se mira, no se toca. -->
        {:else if token}{#key token.id}<TokenPanel {live} {fight} {token} onJoin={() => { joining = token.id; starting = true; }} checked={checked?.id === token.id ? checked.darkvision : undefined} onClose={() => (selected = '')} />{/key}
        {:else if light}<LightPanel {live} {light} onClose={() => (selected = '')} />
        {:else if door}<DoorPanel {live} {door} onClose={() => (selected = '')} />{/if}
        <MapSettings {live} bind:showGrid bind:gridCells marking={tool === 'grid'} onMark={() => { tool = tool === 'grid' ? 'select' : 'grid'; selected = ''; }} />
      </div></aside>
    {/if}
  </div>
{/if}

{#if starting}<NewFight {fight} live={live.map ? live : undefined} chosen={joining} onClose={() => { starting = false; joining = ''; }} />{/if}
{#if mapsOpen}<MapsDialog {live} onClose={() => (mapsOpen = false)} />{/if}
{#if adding && scene}<AddTokens {live} center={view?.middle()} onAdded={(id, darkvision) => { selected = id; tool = 'select'; checked = darkvision === undefined ? null : { id, darkvision }; }} onClose={() => (adding = false)} />{/if}

<style>
  .table { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .stage { display: flex; flex-direction: column; gap: 0.375rem; min-width: 0; color: var(--parchment); }
  .bar { display: flex; align-items: center; gap: 0.25rem; min-width: 0; }
  .tools { flex-wrap: wrap; }
  .name { display: flex; flex: 0 1 auto; align-items: center; gap: 0.5rem; min-width: 0; min-height: 2.75rem; padding: 0 0.5rem; border-radius: 0.5rem; font-family: inherit; font-size: 1.125rem; font-weight: 700; }
  button.name:hover { background: rgba(236, 220, 182, 0.12); }
  .share { display: inline-flex; flex-shrink: 0; align-items: center; gap: 0.375rem; min-height: 2.75rem; margin-left: auto; padding: 0 0.75rem; border: 1px solid rgba(236, 220, 182, 0.45); border-radius: 0.5rem; }
  .tool { display: inline-grid; flex: 0 0 2.75rem; place-items: center; width: 2.75rem; height: 2.75rem; border: 1px solid rgba(236, 220, 182, 0.45); border-radius: 0.5rem; background: #2c1810; color: var(--parchment); }
  .tool:disabled { opacity: 0.45; }
  [aria-pressed='true'] { background: var(--gold); color: var(--ink); font-weight: 700; }
  :is(.tool, .share, .name):focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
  /* Que asome lo de abajo: ahí está el resto, y sobre el mapa la página no se desplaza. */
  .map { position: relative; height: calc(100dvh - 19rem); min-height: 18rem; border: 1px solid rgba(236, 220, 182, 0.35); border-radius: 0.5rem; overflow: hidden; }
  /* Al medir, el mapa queda siempre a la vista: lo que se desplaza son las opciones. */
  .map.measuring { position: sticky; top: 4rem; z-index: 5; height: 42dvh; min-height: 14rem; }
  /* Arriba: abajo a la derecha flotan los dados. */
  .zoomers { position: absolute; top: 0.5rem; right: 0.5rem; display: grid; gap: 0.25rem; }
  .wait { position: absolute; inset: 0.5rem auto auto 0.5rem; display: flex; align-items: center; gap: 0.5rem; padding: 0.25rem 0.75rem; border-radius: 0.5rem; background: rgba(20, 12, 6, 0.85); }
  .help { min-height: 1.5rem; }
  .unplaced { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.5rem 0.75rem; }
  .unplaced p { flex: 1 1 12rem; }
  .unplaced span { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .alone { position: absolute; inset: auto 0.75rem 0.75rem; max-width: 30rem; padding: 0.75rem; }
  .as { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.75rem; padding-bottom: 0.75rem; font-weight: 700; }
  .offline { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.375rem; padding: 0.375rem 0.75rem; border-radius: 0.5rem; background: #fff1c9; color: var(--ink); font-weight: 500; }
  .panel-side { padding: 0.875rem; min-width: 0; }
  .column { min-width: 0; }
  .choices, .fold { display: none; }
  /* Con un combate, en el celular se ve una cosa por vez. */
  .fighting .map { height: calc(100dvh - 25.5rem); }
  .fighting .map.measuring { height: 42dvh; }
  .heading { display: none; }
  /* Con las acciones abiertas, el mapa queda arriba y se desplazan ellas. */
  .act { min-width: 0; padding-bottom: 1rem; }
  .acting .hint { display: none; }
  .acting { display: flex; flex-direction: column; }
  .acting.on-map .stage { display: contents; }
  .fighting.acting .map { position: sticky; top: 7rem; z-index: 5; flex: none; height: 34dvh; min-height: 13rem; }
  .on-turns .act { display: none; }
  .fighting :global(.switch) { color: var(--parchment); }
  .on-map .turns, .on-turns :is(.stage, .edit) { display: none; }
  /* El panel ya tiene sus dados: el botón flotante taparía los suyos. */
  @media (max-width: 1023.98px) { :global(body:has(.acting.on-map) .dice-fab) { display: none; } }
  @media (min-width: 1024px) {
    .master { grid-template-columns: minmax(0, 1fr) 21rem; }
    .fighting { grid-template-columns: minmax(0, 1fr) 25rem; align-items: start; }
    .fighting.folded { grid-template-columns: minmax(0, 1fr); }
    /* Las acciones ocupan el lugar de los turnos mientras se usan, aunque el panel esté plegado. */
    .fighting.acting { display: grid; grid-template-columns: minmax(0, 1fr) 25rem; }
    .fighting.acting .stage { display: flex; }
    .fighting.acting .map { position: relative; top: auto; height: calc(100dvh - 19.5rem); }
    .fighting.acting .map.measuring { height: calc(100dvh - 19.5rem); }
    .act { position: sticky; top: 5rem; max-height: calc(100dvh - 5.5rem); overflow-y: auto; padding-bottom: 4.5rem; scrollbar-width: thin; }
    .fighting .act { display: block; }
    .acting .hint { display: block; }
    .side-edit .act { display: none !important; }
    /* Lo que queda fijo arma su propia pila: una ventana abierta desde ahí quedaría debajo de la barra. */
    :is(.column, .act):has(:global([role='dialog'])) { z-index: 60; }
    .fighting :global(.switch) { display: none; }
    .fold { display: inline-flex; }
    .heading { display: flex; }
    .fighting .map { height: calc(100dvh - 19.5rem); }
    .fighting .map.measuring { height: calc(100dvh - 26rem); }
    .choices { display: flex; color: var(--parchment); margin-bottom: 0.5rem; }
    .fighting .stage { display: flex; }
    .fighting .column, .side-turns .edit, .side-edit .turns, .folded .column { display: none; }
    .side-turns:not(.folded, .acting) .turns, .side-edit:not(.folded) .edit { display: block; }
    .fighting .column { position: sticky; top: 5rem; max-height: calc(100dvh - 5.5rem); overflow-y: auto; padding-bottom: 4.5rem; scrollbar-width: thin; }
    .map { height: calc(100dvh - 14.5rem); }
    .map.measuring { height: calc(100dvh - 24rem); }
    /* Los dados flotan abajo a la derecha. */
    .master .panel-side { max-height: calc(100dvh - 5.5rem); overflow-y: auto; padding-bottom: 4.5rem; }
  }
</style>
