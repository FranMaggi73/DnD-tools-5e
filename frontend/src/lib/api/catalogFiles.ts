import { m } from '$lib/i18n';
import type { CatalogSource } from '$lib/types';

// Los archivos del catálogo, que arma scripts/catalog. Se piden solo a nuestro propio sitio.
export type CatalogKind = 'monsters' | 'items' | 'options' | 'spells';
export interface CatalogManifest {
  audit?: { mechanicalChecks: number; conflicts: unknown[]; corrections: Array<{ key: string; field: string; source: string }>; excludedReferences: number; referenceRevision: string };
  schemaVersion: number; version: string; generatedAt: string;
  monsters: { count: number; index: string; packs: number }; items: { count: number; index: string; packs: number };
  options: { count: number; index: string; packs: number }; spells: { count: number; index: string; packs: number };
  sources: string; notice: string; sourceLabels: Record<string, CatalogSource>;
}

export async function json<T>(path: string, immutable = true, signal?: AbortSignal): Promise<T> {
  if (!path.startsWith('/catalog/') || path.includes('..')) throw new Error(m.catalog.badPath);
  const response = await fetch(path, { cache: immutable ? 'force-cache' : 'no-cache', signal });
  if (!response.ok) throw new Error(m.catalog.loadFailed);
  return response.json();
}
let current: Promise<CatalogManifest> | undefined;
export function manifest(): Promise<CatalogManifest> {
  return (current ||= json<CatalogManifest>('/catalog/manifest.json', false).then((value) => {
    if (value.schemaVersion !== 1) throw new Error(m.catalog.outdated);
    return value;
  }).catch((error) => { current = undefined; throw error; }));
}
