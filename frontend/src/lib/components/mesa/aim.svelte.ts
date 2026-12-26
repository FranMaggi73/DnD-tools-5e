import type { MapAction } from '$lib/rules/mapActions';

/** Quién hace la acción que se está apuntando. */
export interface Doer { fighterId: string; /** Como está guardado: así va a la mesa. */ name: string; characterId: string; /** El grupo no lo ve: sus tiradas no se muestran. */ secret: boolean }

/** Lo que se está por hacer sobre el mapa: con qué, quién y a quiénes. Vive en este dispositivo hasta que se tira. */
export class Aim {
  by = $state.raw<Doer | null>(null);
  action = $state.raw<MapAction | null>(null);
  /** Los combatientes elegidos. Un ataque lleva uno solo; con salvación pueden ser varios. */
  targets = $state.raw<string[]>([]);
  /** Con cada acción nueva se empieza de cero. */
  turn = $state(0);
  /** Ya se tiró: el objetivo no cambia. */
  locked = $state(false);

  start(by: Doer, action: MapAction) { this.by = by; this.action = action; this.targets = []; this.locked = false; this.turn++; }
  /** La misma acción otra vez: el segundo golpe de un turno, otro rayo. */
  again() { this.locked = false; this.turn++; }
  pick(id: string) {
    if (this.locked) return;
    if (this.action?.save) this.targets = this.targets.includes(id) ? this.targets.filter((entry) => entry !== id) : [...this.targets, id];
    else this.targets = [id];
  }
  stop() { this.by = null; this.action = null; this.targets = []; this.locked = false; }
}
