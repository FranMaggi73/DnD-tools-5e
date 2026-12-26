import { mapsApi, NO_SECRET, NO_TABLE, type Live, type MapSecret, type MapTable, type StoredMap } from '$lib/api/maps';
import { openPicture } from '$lib/mesa/image';
import { applyChange, changeOf, decodeLights, decodeWalls, encodeLights, encodeWalls, publicWalls, type Change } from '$lib/mesa/stored';
import type { Scene, Token } from '$lib/mesa/scene';

/** Cuántos pasos se pueden deshacer. */
const STEPS = 50;

/** El mapa abierto y todo lo que llega en vivo. Se crea dentro de un componente y se apaga con él. */
export class LiveMap {
  readonly campaignId: string;
  readonly uid: string;
  readonly isMaster: boolean = false;
  table = $state.raw<MapTable>(NO_TABLE);
  maps = $state.raw<StoredMap[]>([]);
  secret = $state.raw<MapSecret>(NO_SECRET);
  tokens = $state.raw<Token[]>([]);
  image = $state.raw<ImageBitmap | null>(null);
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
      })(live), fail)];
      if (isMaster) stop.push(mapsApi.watchSecret(id, take<MapSecret>('secret', (value) => (this.secret = value)), fail));
      return () => { stop.forEach((off) => off()); this.tokens = []; this.secret = NO_SECRET; this.#known.tokens = ''; forget('tokens'); forget('secret'); };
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
  /** Guarda los cambios de quien dirige, y solo lo que cambió. */
  change(next: Scene) {
    const before = this.scene;
    const change = before && changeOf(before, next);
    if (!change) return;
    this.#past = [...this.#past.slice(1 - STEPS), { mapId: this.mapId, change: changeOf(next, before)! }];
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
      if (!old || (old.x === token.x && old.y === token.y)) continue;
      this.tokens = this.tokens.map((entry) => (entry.id === token.id ? { ...entry, x: token.x, y: token.y } : entry));
      this.keep(mapsApi.moveToken(token.id, token));
    }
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
