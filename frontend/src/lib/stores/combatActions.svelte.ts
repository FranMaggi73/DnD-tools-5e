import { api } from '$lib/api/api';
import type { CombatAction } from '$lib/api/combatActions';
import { attackHits, type MapAction, type OnSave } from '$lib/rules/mapActions';
import type { DamageType } from '$lib/rules/2024';
import type { Area } from '$lib/mesa/measure';
import type { Combatant } from '$lib/types';

/** El daño de un área, listo para repartir según quién se salvó. */
export interface Spread { amount: number | null; type: DamageType | ''; onSave: OnSave | null; /** Si no hizo falta pedirle a nadie: quién se salvó. */ saves: Record<string, boolean> | null; /** El pedido de salvación del que depende. */ requestId: string }

/**
 * Los ataques y conjuros sobre el mapa que falta resolver. Los de los jugadores llegan de Firestore; los de quien dirige
 * no salen de su dispositivo. Acierta o no se decide acá, en el dispositivo de quien dirige, que es el único que sabe la CA.
 */
class CombatActions {
  sent = $state.raw<CombatAction[]>([]);
  own = $state.raw<CombatAction[]>([]);
  spread = $state.raw<Spread | null>(null);
  error = $state.raw<unknown>(null);
  /** Hay un mapa abierto que puede recibir un objetivo o un área. */
  ready = $state<'' | 'map' | 'fight'>('');
  /** Lo que se acaba de lanzar desde una ficha: el mapa abre el objetivo o el área. */
  cast = $state.raw<{ characterId: string; action: MapAction } | null>(null);
  /** Cuántas veces pasó: la ficha que está abierta se cierra para dejar ver el mapa. */
  casts = $state(0);
  /** Avisa que se lanzó, si hay algo que hacer con eso en el mapa. */
  launch(characterId: string, action: MapAction) {
    if (!this.ready || !(action.area || (this.ready === 'fight' && (action.bonus !== null || action.save)))) return;
    this.cast = { characterId, action };
    this.casts++;
  }
  /** Quiénes caen en un área, contando a los ocultos. Lo sabe el mapa, si está abierto. */
  reach: ((area: Area) => string[]) | null = null;
  #count = 0;

  /** Todo lo que espera a quien dirige, lo más viejo primero. */
  waiting = $derived([...this.sent, ...this.own].sort((a, b) => a.createdAt - b.createdAt));

  watch(campaignId: string): () => void {
    const stop = api.watchActions(campaignId, (actions) => { this.sent = actions; }, (cause) => console.error('No se pudieron leer los ataques:', cause));
    return () => { stop(); this.sent = this.own = []; this.spread = null; };
  }
  add(action: Omit<CombatAction, 'id' | 'createdAt'>) { this.own = [...this.own, { ...action, id: `own-${++this.#count}`, createdAt: Date.now() }]; }
  async remove(action: CombatAction) {
    if (action.id.startsWith('own-')) { this.own = this.own.filter(({ id }) => id !== action.id); return; }
    this.sent = this.sent.filter(({ id }) => id !== action.id);
    await api.removeAction(action.id);
  }
  async judge(action: CombatAction, outcome: 'hit' | 'miss') {
    const mark = (list: CombatAction[]) => list.map((entry) => (entry.id === action.id ? { ...entry, outcome } : entry));
    if (action.id.startsWith('own-')) this.own = mark(this.own); else await api.setOutcome(action.id, outcome);
  }
  #judging = new Set<string>();
  /** Compara con la CA los que todavía no se compararon. */
  resolve(fighters: Combatant[]) {
    for (const action of this.sent) {
      const key = `${action.id}:${action.createdAt}`, target = fighters.find(({ id }) => id === action.targets[0]);
      if (action.kind !== 'attack' || action.outcome || action.total === null || !target || this.#judging.has(key)) continue;
      this.#judging.add(key);
      this.judge(action, attackHits(action.total, action.natural, target.armorClass) ? 'hit' : 'miss').catch((cause) => { this.#judging.delete(key); this.error = cause; });
    }
  }
}
export const combatActions = new CombatActions();
