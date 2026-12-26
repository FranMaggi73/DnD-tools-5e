import type { Point } from './scene';

/** `x`, `y` es el punto del mapa que queda arriba a la izquierda. */
export interface Camera { x: number; y: number; zoom: number }
export interface Box { width: number; height: number }

export const toScreen = (camera: Camera, point: Point): Point => ({ x: (point.x - camera.x) * camera.zoom, y: (point.y - camera.y) * camera.zoom });
export const fromScreen = (camera: Camera, point: Point): Point => ({ x: point.x / camera.zoom + camera.x, y: point.y / camera.zoom + camera.y });
const fitting = (map: Box, view: Box) => Math.min(view.width / map.width, view.height / map.height);

/** Entre la mitad de lo que muestra todo el mapa y ocho veces el tamaño real, y sin perder el mapa de vista. */
export function keep(camera: Camera, map: Box, view: Box): Camera {
  const zoom = Math.min(8, Math.max(fitting(map, view) / 2, camera.zoom));
  const hold = (at: number, size: number, seen: number) => Math.min(size - seen / 4, Math.max((-seen * 3) / 4, at));
  return { zoom, x: hold(camera.x, map.width, view.width / zoom), y: hold(camera.y, map.height, view.height / zoom) };
}
/** Todo el mapa, centrado. */
export function fit(map: Box, view: Box): Camera {
  const zoom = fitting(map, view) || 1;
  return { zoom, x: (map.width - view.width / zoom) / 2, y: (map.height - view.height / zoom) / 2 };
}
/** Acerca o aleja sin mover lo que está debajo del puntero. */
export function zoomAt(camera: Camera, at: Point, factor: number, map: Box, view: Box): Camera {
  const under = fromScreen(camera, at);
  const { zoom } = keep({ ...camera, zoom: camera.zoom * factor }, map, view);
  return keep({ zoom, x: under.x - at.x / zoom, y: under.y - at.y / zoom }, map, view);
}
/** Dos dedos: lo que estaba debajo de cada uno sigue ahí. */
export function pinch(camera: Camera, before: [Point, Point], after: [Point, Point], map: Box, view: Box): Camera {
  const gap = ([a, b]: [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
  const middle = ([a, b]: [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const from = middle(before), to = middle(after);
  return zoomAt({ ...camera, x: camera.x - (to.x - from.x) / camera.zoom, y: camera.y - (to.y - from.y) / camera.zoom }, to, gap(after) / gap(before), map, view);
}
