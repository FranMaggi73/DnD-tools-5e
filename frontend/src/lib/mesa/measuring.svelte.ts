import { newArea, type Area, type Pace, type Step } from './measure';
import type { Point, Token } from './scene';

/** Un área a la vista de todos. */
export interface SharedArea extends Area { id: string; userId: string }

/** Lo que se está midiendo. Vive en este dispositivo: nada de esto se guarda ni lo ve otra persona. */
export class Measuring {
  /** La regla: de la primera parada a la última, en casilleros. */
  stops = $state.raw<Point[]>([]);
  /** La ficha a la que se le prueba un recorrido, y por dónde. El primer punto es donde está. */
  tokenId = $state('');
  route = $state.raw<Point[]>([]);
  /** Los casilleros de terreno difícil, por `cellKey`. */
  hard = $state.raw<ReadonlySet<string>>(new Set());
  /** Si tocar el mapa marca terreno difícil en vez de sumar paradas. */
  marking = $state(false);
  /** Mostrar hasta dónde llega. */
  reaching = $state(false);
  /** Lo que la ficha elegida ya caminó en este turno, en pies. */
  spent = $state(0);
  /** La velocidad que dice la ficha, con sus efectos. Null si no se sabe. */
  sheet = $state<number | null>(null);
  /** Las que se escribieron a mano, por ficha del mapa. */
  typed = $state<Record<string, number>>({});
  /** La que vale para la ficha elegida, en pies. */
  speed = $derived<number | null>(this.typed[this.tokenId] ?? this.sheet);
  area = $state.raw<Area | null>(null);
  /** El área a la vista que se está cambiando, si es una. */
  editing = $state('');

  pick(token: Pick<Token, 'id' | 'x' | 'y'> | undefined) {
    this.tokenId = token?.id ?? '';
    this.route = token ? [{ x: token.x, y: token.y }] : [];
  }
  /** Pone un área con su medida ya cargada. De un conjuro alcanza con pasar la forma, el tamaño y el nombre. */
  place(at: Point, more: Partial<Area> = {}) { this.area = newArea(at, more); this.editing = ''; }
  shape(patch: Partial<Area>) { if (this.area) this.area = { ...this.area, ...patch }; }
  turn(degrees: number) { if (this.area) this.shape({ angle: (((this.area.angle + degrees) % 360) + 360) % 360 }); }
  dropArea() { this.area = null; this.editing = ''; }
  clear() { this.stops = []; this.pick(undefined); this.hard = new Set(); this.marking = false; this.dropArea(); }
}

/** Lo que da cada medida, solo con lo que conoce quien mira. */
export interface Measured {
  /** Pies acumulados en cada parada de la regla. */
  ruler: number[];
  route: null | { token: Token; steps: Step[]; /** Pies al llegar a cada parada. */ stops: number[]; feet: number; pace: Pace | null; /** Si una pared conocida corta el camino. */ blocked: boolean; movable: boolean };
  area: null | { cells: number; walls: boolean; tokens: { token: Token; behind: boolean }[] };
}
