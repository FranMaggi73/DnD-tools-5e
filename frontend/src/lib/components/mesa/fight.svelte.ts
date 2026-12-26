import { collection, doc, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import { errorText } from '$lib/i18n/errors';
import { api } from '$lib/api/api';
import { creatureName } from '$lib/api/catalogText';
import { fromDoc } from '$lib/api/firestore';
import { byInitiative, stepTurn, type PublicCombatant } from '$lib/rules/tablePlay';
import { readUndo } from '$lib/rules/undo';
import type { Character, Combatant, Encounter, EncounterTurn } from '$lib/types';

/** El combate en curso y las fichas, en vivo. Se crea dentro de un componente y se apaga con él. */
export class Fight {
  readonly campaignId: string = '';
  readonly uid: string = '';
  readonly isDM: boolean = false;
  encounter = $state.raw<Encounter | null>(null);
  /** Turno real, con las criaturas ocultas: solo lo recibe el DM. */
  turn = $state.raw<EncounterTurn | null>(null);
  /** Los combatientes enteros. A los jugadores no les llegan. */
  combatants = $state.raw<Combatant[]>([]);
  shown = $state.raw<PublicCombatant[]>([]);
  /** Todas las de la campaña para el DM; para quien juega, la suya. */
  characters = $state.raw<Character[]>([]);
  loading = $state(true);
  error = $state('');
  busy = $state(false);
  /** Los que se acaban de sumar: si hay un mapa, las invocaciones se ponen solas al lado de quien las trajo. */
  fresh = $state.raw<string[]>([]);
  #migrated = '';

  constructor(campaignId: string, uid: string, isDM: boolean) {
    this.campaignId = campaignId;
    this.uid = uid;
    this.isDM = isDM;
    const fail = (cause: unknown) => { this.error = errorText(cause); };

    $effect(() => onSnapshot(
      query(collection(db, 'characters'), where('campaignId', '==', campaignId), ...(isDM ? [] : [where('userId', '==', uid)])),
      (rows) => { this.characters = rows.docs.map((entry) => fromDoc<Character>(entry)); }, fail
    ));
    $effect(() => onSnapshot(
      query(collection(db, 'encounters'), where('campaignId', '==', campaignId), where('isActive', '==', true)),
      (rows) => {
        this.encounter = rows.empty ? null : fromDoc<Encounter>(rows.docs[0]);
        this.loading = false;
        const { encounter } = this;
        if (!isDM || !encounter || encounter.publicVersion === 2 || this.#migrated === encounter.id) return;
        this.#migrated = encounter.id;
        api.syncPublicCombat(encounter.id).catch(fail);
      },
      (cause) => { this.encounter = null; this.loading = false; fail(cause); }
    ));
    const id = $derived(this.encounter?.id ?? '');
    $effect(() => {
      const current = id;
      if (!current) return;
      const fighters = query(collection(db, isDM ? 'combatants' : 'combat_public'), where('encounterId', '==', current), orderBy('initiative', 'desc'));
      const stop = [onSnapshot(fighters, (rows) => {
        if (isDM) this.combatants = rows.docs.map((entry) => fromDoc<Combatant>(entry)).sort(byInitiative);
        else this.shown = rows.docs.map((entry) => fromDoc<PublicCombatant>(entry)).sort(byInitiative);
      }, fail)];
      if (isDM) stop.push(onSnapshot(doc(db, 'encounter_turns', current), (entry) => { this.turn = entry.exists() ? fromDoc<EncounterTurn>(entry) : null; }, fail));
      return () => { stop.forEach((off) => off()); this.combatants = []; this.shown = []; this.turn = null; };
    });
  }

  /** El personaje de quien mira. El DM también puede tener uno. */
  mine = $derived(this.characters.find(({ userId }) => userId === this.uid));
  count = $derived(this.isDM ? this.combatants.length : this.shown.length);
  /** Con lo que sabe quien mira de cada uno. */
  current = $derived.by((): Combatant | PublicCombatant | null => {
    const { combatants, turn, encounter } = this;
    if (!this.isDM) return this.shown.find(({ id }) => id === encounter?.activeCombatantId) ?? null;
    return combatants.find(({ id }) => id === (turn?.activeCombatantId || encounter?.activeCombatantId)) ?? (turn ? combatants[turn.turnIndex % combatants.length] : null) ?? null;
  });
  turnId = $derived(this.current?.id ?? '');
  round = $derived((this.isDM && this.turn?.round) || this.encounter?.round || 1);
  next = $derived.by(() => {
    // A los muertos no les toca; de un enemigo caído, los jugadores no saben si puede levantarse.
    const order = this.isDM ? this.combatants : this.shown.map((entry) => ({ ...entry, rules: { lifeState: ['dead', 'down'].includes(entry.state || '') ? 'dead' : 'alive' } }));
    const index = order.findIndex(({ id }) => id === this.turnId);
    if (index < 0 || order.length < 2) return null;
    const next = order[stepTurn(order, index, 1).index];
    return next.id === this.turnId ? null : next;
  });
  /** Mi lugar en el combate, si estoy peleando. */
  myFighter = $derived.by((): PublicCombatant | null => {
    const { mine, encounter } = this;
    if (!mine) return null;
    return this.shown.find(({ characterId }) => characterId === mine.id) ?? (this.combatants.find(({ characterId }) => characterId === mine.id) as unknown as PublicCombatant)
      ?? (encounter?.characterIds?.includes(mine.id) ? ({ id: `${encounter.id}_${mine.id}`, characterId: mine.id } as PublicCombatant) : null);
  });
  // El DM también puede tener personaje, pero el aviso de turno es para los jugadores.
  ownTurn = $derived(!this.isDM && !!this.mine && this.current?.characterId === this.mine.id);
  summonTurn = $derived(!this.isDM && !!this.mine && this.current?.allyId === this.mine.id);
  myTurn = $derived(this.ownTurn || this.summonTurn);
  undoStep = $derived(this.isDM ? readUndo(this.turn?.undoJson).at(-1) : undefined);

  /** La bestia en la que está transformado. */
  formOf = ({ characterId }: Pick<Combatant, 'characterId'>) => {
    const form = this.characters.find(({ id }) => id === characterId)?.build?.form;
    return form && creatureName(form.name, form.slug);
  };
  /** Hace una cosa por vez y deja a la vista lo que haya fallado. */
  run = async (action: () => Promise<unknown>): Promise<boolean> => {
    if (this.busy) return false;
    this.busy = true;
    this.error = '';
    try {
      await action();
      return true;
    } catch (cause) {
      this.error = errorText(cause);
      return false;
    } finally {
      this.busy = false;
    }
  };
  nextTurn = () => { const { encounter } = this; if (encounter) this.run(() => api.nextTurn(encounter.id)); };
  undo = () => {
    const { encounter, undoStep } = this;
    if (!encounter || !undoStep) return;
    this.run(async () => {
      const skipped = await api.undoCombat(encounter.id, undoStep.id);
      if (skipped.length) throw new Error(m.combat.undoSkipped(skipped.join(m.combat.separator)));
    });
  };
  /** A cada jugador le aparece el botón, y a medida que tiran entran solos al combate. */
  askInitiative = async (encounterId: string, chosen = this.awake) => {
    if (chosen.length) await api.askRoll(this.campaignId, { kind: 'initiative', key: '', characters: chosen, encounterId });
  };
  awake = $derived(this.characters.filter(({ rules }) => rules.lifeState !== 'dead'));
}
