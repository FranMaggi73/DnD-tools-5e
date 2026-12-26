import { mapsApi, NO_SECRET, NO_TABLE, type Live, type MapSecret, type MapTable, type StoredMap } from '$lib/api/maps';
import { openPicture } from '$lib/mesa/image';
import { Explored } from '$lib/mesa/explored';
import { applyChange, changeOf, decodeLights, decodeWalls, encodeLights, encodeWalls, publicWalls, type Change } from '$lib/mesa/stored';
import type { Scene, Token } from '$lib/mesa/scene';
import type { Area } from '$lib/mesa/measure';
import type { SharedArea } from '$lib/mesa/measuring.svelte';

/** Cada cuánto se guarda lo explorado, como mucho: en una sesión larga es lo que más escribiría. */
const EVERY = 60_000;
/** Cuántos pasos se pueden deshacer. */
const STEPS = 50;

/** El mapa abierto y todo lo que llega en vivo. Se crea dentro de un componente y se apaga con él. */
export class LiveMap {
  readonly campaignId: string = '';
  readonly uid: string = '';
  readonly isMaster: boolean = false;
  table = $state.raw<MapTable>(NO_TABLE);
  maps = $state.raw<StoredMap[]>([]);
  secret = $state.raw<MapSecret>(NO_SECRET);
  tokens = $state.raw<Token[]>([]);
  /** Las áreas que alguien dejó a la vista. */
  areas = $state.raw<SharedArea[]>([]);
  image = $state.raw<ImageBitmap | null>(null);
  /** Lo que ya vio quien mira. Null mientras no se sepa. */
  explored = $state.raw<Explored | null>(null);
  /** A quién imita quien dirige, para ver el mapa como lo ve. */
  viewer = $state('');
  /** Lo último que falló, para mostrarlo. */
  failure = $state.raw<{ cause: unknown; saving: boolean } | null>(null);
  #shown = $state.raw<StoredMap | null>(null);
  /** El que eligió quien dirige para trabajar, que puede no ser el que ven los demás. */
  #chosen = $state('');
  #known = $state({ table: false, maps: false, map: '', tokens: '' });
  #cut = $state<Record<string, boolean>>({});
  #waiting = $state<Record<string, boolean>>({});
  #again = $state(0);
  #past = $state.raw<{ mapId: string; change: Change }[]>([]);

  constructor(campaignId: string, uid: string, isMaster: boolean) {
    this.campaignId = campaignId;
    this.uid = uid;
    this.isMaster = isMaster;
    const fail = (cause: unknown) => { this.failure = { cause, saving: false }; };
    /** Anota de cada fuente si está al día, y pasa el dato. */
    const take = <T>(name: string, use: (value: T) => void) => ({ value, pending, stale }: Live<T>) => {
      this.#cut[name] = stale;
      this.#waiting[name] = pending;
      use(value);
    };
    const forget = (name: string) => { this.#cut[name] = false; this.#waiting[name] = false; };

    $effect(() => {
      void this.#again;
      const stop = [mapsApi.watchTable(campaignId, (live) => take<MapTable>('table', (value) => {
        // Sin conexión y sin haberlo leído nunca, «no hay nada» no es una respuesta.
        if (live.stale && !this.#known.table) return;
        this.table = value;
        this.#known.table = true;
      })(live), fail)];
      if (isMaster) stop.push(mapsApi.watchMaps(campaignId, (live) => take<StoredMap[]>('maps', (value) => {
        if (live.stale && !this.#known.maps) return;
        this.maps = value;
        this.#known.maps = true;
      })(live), fail));
      return () => stop.forEach((off) => off());
    });
    $effect(() => {
      void this.#again;
      const id = this.mapId;
      if (!id || isMaster) return;
      const off = mapsApi.watchMap(id, (live) => take<StoredMap | null>('map', (value) => {
        if (live.stale && this.#known.map !== id) return;
        this.#shown = value;
        this.#known.map = id;
      })(live), fail);
      return () => { off(); this.#shown = null; this.#known.map = ''; forget('map'); };
    });
    $effect(() => {
      void this.#again;
      const id = this.mapId;
      if (!id) return;
      const stop = [mapsApi.watchTokens(campaignId, id, isMaster, (live) => take<Token[]>('tokens', (value) => {
        if (live.stale && this.#known.tokens !== id) return;
        this.tokens = value;
        this.#known.tokens = id;
      })(live), fail), mapsApi.watchAreas(campaignId, id, take<SharedArea[]>('areas', (value) => (this.areas = value)), fail)];
      if (isMaster) stop.push(mapsApi.watchSecret(id, take<MapSecret>('secret', (value) => (this.secret = value)), fail));
      return () => { stop.forEach((off) => off()); this.tokens = []; this.areas = []; this.secret = NO_SECRET; this.#known.tokens = ''; forget('tokens'); forget('areas'); forget('secret'); };
    });
    const memory = $derived(this.map?.fog && this.eyes ? JSON.stringify([this.map.id, this.map.width, this.map.height, this.map.epoch]) : '');
    $effect(() => {
      void this.#again;
      const key = memory, who = this.eyes;
      if (!key) return;
      const [id, width, height, epoch] = JSON.parse(key) as [string, number, number, number];
      let gone = false;
      mapsApi.getExplored(id, who, epoch).then((saved) => { if (!gone) { this.#unsaved = false; this.#memory = { id, epoch }; this.explored = new Explored(width, height, saved); } })
        // Sin saber lo que había no se sigue: guardar encima lo borraría.
        .catch((cause) => { if (!gone) fail(cause); });
      const leave = () => { if (document.visibilityState === 'hidden') this.#keepExplored(true); };
      document.addEventListener('visibilitychange', leave);
      return () => { document.removeEventListener('visibilitychange', leave); 
        // Si lo que cambió es que se borró, lo que quedaba sin guardar también se olvida.
        if (this.map?.id !== id || this.map.epoch === epoch) this.#keepExplored(true);
        clearTimeout(this.#timer); this.#timer = undefined; this.#unsaved = false; gone = true; this.explored = null; };
    });
    // La imagen se pide una sola vez por mapa: es lo que más pesa y no cambia nunca.
    const picture = $derived(this.map ? `${this.map.id}:${this.map.born}` : '');
    $effect(() => {
      void this.#again;
      const key = picture, id = key.slice(0, key.lastIndexOf(':'));
      if (!key) return;
      let gone = false;
      mapsApi.getPicture(id).then((data) => data && openPicture(data)).then((bitmap) => {
        if (gone) bitmap?.close(); else this.image = bitmap ?? null;
      }).catch((cause) => { if (!gone) fail(cause); });
      return () => { gone = true; this.image?.close(); this.image = null; };
    });
  }

  mapId = $derived.by(() => {
    if (!this.isMaster) return this.table.mapId;
    const has = (id: string) => this.maps.some((map) => map.id === id);
    return has(this.#chosen) ? this.#chosen : has(this.table.mapId) ? this.table.mapId : this.maps[0]?.id ?? '';
  });
  map = $derived.by((): StoredMap | null => (this.isMaster ? this.maps.find(({ id }) => id === this.mapId) ?? null : this.#shown));
  /** Todavía no se sabe si hay algo para mostrar. */
  loading = $derived(!this.#known.table || (this.isMaster ? !this.#known.maps : !!this.mapId && (this.#known.map !== this.mapId || this.#known.tokens !== this.mapId)));
  /** Se perdió la conexión: lo que se ve es lo último que llegó. */
  offline = $derived(Object.values(this.#cut).some(Boolean));
  pending = $derived(Object.values(this.#waiting).some(Boolean));

  /** De quién son los ojos: de quien juega, o de quien imita quien dirige. Vacío es quien dirige, que ve todo. */
  eyes = $derived(this.isMaster ? this.viewer : this.uid);
  #unsaved = false;
  /** De qué mapa es lo explorado: al cambiar de mapa se guarda lo del anterior. */
  #memory = { id: '', epoch: 0 };
  #savedAt = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Hay zonas nuevas. Se guardan ahora o, si hace poco que se guardó, dentro de un rato. */
  noteExplored() {
    if (this.isMaster) return;
    this.#unsaved = true;
    this.#keepExplored(false);
  }
  #keepExplored(now: boolean) {
    const { explored } = this, { id, epoch } = this.#memory;
    if (!this.#unsaved || !explored) return;
    const wait = this.#savedAt + EVERY - Date.now();
    if (!now && wait > 0) { this.#timer ??= setTimeout(() => { this.#timer = undefined; this.#keepExplored(true); }, wait); return; }
    this.#unsaved = false;
    this.#savedAt = Date.now();
    this.keep(mapsApi.saveExplored(this.campaignId, id, epoch, explored.pack()));
  }

  // Van por separado para que mover una ficha no haga leer de nuevo las paredes.
  #wallsJson = $derived((this.isMaster && this.secret.wallsJson) || this.map?.wallsJson || '[]');
  #walls = $derived(decodeWalls(this.#wallsJson));
  #lightsJson = $derived(this.map?.lightsJson || '[]');
  #lights = $derived(decodeLights(this.#lightsJson));
  scene = $derived.by((): Scene | null => this.map && {
    width: this.map.width, height: this.map.height, grid: this.map.grid, ambient: this.map.ambient, walls: this.#walls, lights: this.#lights, tokens: this.tokens
  });

  open(id: string) { this.#chosen = id; }
  retry() { this.failure = null; this.#again++; }
  /** Para lo que se guarda y no hace falta esperar: sin conexión, queda en cola y sale al volver. */
  keep(work: Promise<unknown>) { work.catch((cause) => { this.failure = { cause, saving: true }; }); }

  get canUndo() { return this.#past.some(({ mapId }) => mapId === this.mapId); }
  /** Guarda los cambios de quien dirige, y solo lo que cambió. `undoable` en falso es algo que hizo la app sola. */
  change(next: Scene, undoable = true) {
    const before = this.scene;
    const change = before && changeOf(before, next);
    if (!change) return;
    if (undoable) this.#past = [...this.#past.slice(1 - STEPS), { mapId: this.mapId, change: changeOf(next, before)! }];
    this.#save(change);
  }
  undo() {
    const at = this.#past.findLastIndex(({ mapId }) => mapId === this.mapId);
    if (at < 0) return;
    const { change } = this.#past[at];
    this.#past = this.#past.toSpliced(at, 1);
    this.#save(change);
  }
  #save(change: Change) {
    const { map, scene, secret, tokens } = this;
    if (!map || !scene) return;
    // Un paso viejo puede hablar de fichas que ya no están: esas partes se saltean.
    const next = applyChange(scene, change), real = changeOf(scene, next);
    if (!real) return;
    // Se ve en el acto; lo que llegue después de Firestore manda.
    this.tokens = next.tokens;
    const open = encodeWalls(publicWalls(next.walls)), full = encodeWalls(next.walls);
    if (real.walls) this.secret = { ...secret, wallsJson: full === open ? '' : full };
    this.maps = this.maps.map((entry) => (entry.id === map.id ? { ...entry, grid: next.grid, ambient: next.ambient, wallsJson: open, lightsJson: encodeLights(next.lights) } : entry));
    this.keep(mapsApi.save(this.campaignId, map, secret, real, tokens));
  }
  /** Quien juega: solo dónde quedó su ficha. */
  move(next: Scene) {
    for (const token of next.tokens) {
      const old = this.tokens.find(({ id }) => id === token.id);
      if (!old || (old.x === token.x && old.y === token.y && old.moved === token.moved)) continue;
      this.tokens = this.tokens.map((entry) => (entry.id === token.id ? { ...entry, x: token.x, y: token.y, moved: token.moved } : entry));
      this.keep(mapsApi.moveToken(token.id, token));
    }
  }
  /** Deja un área a la vista de todos, o cambia una propia. Devuelve falso si ya no le quedan lugares. */
  share(area: Area, replaced = ''): boolean {
    const id = replaced || mapsApi.newAreaId(this.mapId, this.areas);
    if (!id) return false;
    this.areas = [...this.areas.filter((entry) => entry.id !== id), { ...area, id, userId: this.uid }];
    this.keep(mapsApi.shareArea(this.campaignId, this.mapId, id, area));
    return true;
  }
  unshare(id: string) {
    this.areas = this.areas.filter((entry) => entry.id !== id);
    this.keep(mapsApi.removeArea(id));
  }
  setTable(patch: Partial<MapTable>) {
    this.table = { ...this.table, ...patch };
    this.keep(mapsApi.setTable(this.campaignId, this.table));
  }
  setMap(id: string, fields: Parameters<typeof mapsApi.setMap>[1]) {
    this.maps = this.maps.map((map) => (map.id === id ? { ...map, ...fields } : map));
    this.keep(mapsApi.setMap(id, fields));
  }
  setSecret(patch: Partial<Pick<MapSecret, 'notes' | 'creatures'>>) {
    this.secret = { ...this.secret, ...patch };
    this.keep(mapsApi.setSecret(this.campaignId, this.mapId, this.secret));
  }
}
