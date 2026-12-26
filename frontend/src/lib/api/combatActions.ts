import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { DAMAGE_TYPES, type DamageType } from '$lib/rules/2024';
import type { OnSave, Rolled } from '$lib/rules/mapActions';
import type { Area } from '$lib/mesa/measure';
import type { AbilityKey } from '$lib/types';
import { currentUser } from './firestore';

// Lo que un jugador hace sobre el mapa y tiene que resolver quien dirige: un ataque, o un conjuro que pide salvaciones.
// El documento no dice nunca la CA, la vida ni las resistencias de nadie: solo si acertó.

export interface CombatAction {
  id: string; campaignId: string; encounterId: string; userId: string;
  /** Quién lo hace: el combatiente y su nombre. */
  fighterId: string; name: string;
  kind: 'attack' | 'save';
  /** El arma, el conjuro o la acción, como está guardado. */
  action: string; spell: string;
  /** Cómo se lee, en lo que hace quien dirige: no sale de su dispositivo. */
  shown?: string;
  targets: string[];
  total: number | null; natural: number | null;
  /** Lo escribe el dispositivo de quien dirige. */
  outcome: '' | 'hit' | 'miss';
  save: AbilityKey | ''; dc: number | null; onSave: OnSave | '';
  area: Area | null;
  /** Null mientras no se tiró. */
  damage: Rolled[] | null;
  critical: boolean;
  createdAt: number;
}
export type NewAction = Omit<CombatAction, 'id' | 'userId' | 'outcome' | 'createdAt' | 'shown'>;

const SLOTS = 6;
/** Los lugares se usan de a uno, en ronda: nunca se acumulan. */
let slot = Math.floor(Math.random() * SLOTS);
const read = (json: unknown) => { try { return JSON.parse(String(json || 'null')); } catch { return null; } };
export function readDamage(json: unknown): Rolled[] | null {
  const rows = read(json);
  if (!Array.isArray(rows)) return null;
  return rows.slice(0, 8).flatMap((row): Rolled[] => (Array.isArray(row) && Number.isInteger(row[0]) && row[0] >= 0 && row[0] <= 9999 ? [[row[0], (DAMAGE_TYPES as readonly string[]).includes(row[1]) ? (row[1] as DamageType) : '']] : []));
}
function readArea(json: unknown): Area | null {
  const value = read(json);
  return value && ['circle', 'cone', 'square', 'line'].includes(value.shape) && [value.x, value.y, value.size, value.width, value.angle].every((entry) => Number.isFinite(entry) && Math.abs(entry) <= 3000) ? { ...value, label: '' } : null;
}
const readAction = (id: string, data: any): CombatAction => ({
  ...data, id, targets: (data.targets as unknown[]).filter((entry): entry is string => typeof entry === 'string'), area: readArea(data.areaJson), damage: readDamage(data.damageJson),
  // Mientras no lo confirma el servidor, es de ahora.
  createdAt: data.createdAt?.toMillis?.() ?? Date.now()
});
const ref = (id: string) => doc(db, 'combat_actions', id);
const ofCampaign = (campaignId: string) => query(collection(db, 'combat_actions'), where('campaignId', '==', campaignId));

export const combatActionsApi = {
  /** El identificador se sabe enseguida; `saved` avisa cuando llegó. */
  sendAction({ area, damage, ...action }: NewAction): { id: string; saved: Promise<void> } {
    const { uid } = currentUser();
    slot = (slot + 1) % SLOTS;
    const id = `${action.campaignId}_${uid}_${slot}`;
    const saved = setDoc(ref(id), { ...action, userId: uid, outcome: '', damageJson: damage ? JSON.stringify(damage) : '',
      areaJson: area ? JSON.stringify({ shape: area.shape, x: area.x, y: area.y, size: area.size, width: area.width, angle: area.angle }) : '', createdAt: serverTimestamp() });
    return { id, saved };
  },
  sendDamage: (id: string, damage: Rolled[], critical: boolean) => updateDoc(ref(id), { damageJson: JSON.stringify(damage), critical }),
  /** El propio, hasta que quien dirige lo cierra: entonces llega null. */
  watchAction: (id: string, use: (action: CombatAction | null) => void, fail: (cause: unknown) => void): Unsubscribe =>
    onSnapshot(ref(id), (entry) => use(entry.exists() ? readAction(entry.id, entry.data()) : null), fail),
  /** Todos los de la campaña, para quien dirige. */
  watchActions: (campaignId: string, use: (actions: CombatAction[]) => void, fail: (cause: unknown) => void): Unsubscribe =>
    onSnapshot(ofCampaign(campaignId), (rows) => use(rows.docs.map((entry) => readAction(entry.id, entry.data())).sort((a, b) => a.createdAt - b.createdAt)), fail),
  setOutcome: (id: string, outcome: 'hit' | 'miss') => updateDoc(ref(id), { outcome }),
  removeAction: (id: string) => deleteDoc(ref(id)),
  async clearActions(campaignId: string) { await Promise.all((await getDocs(ofCampaign(campaignId))).docs.map((entry) => deleteDoc(entry.ref))); }
};
