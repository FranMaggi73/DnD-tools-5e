import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { catalogApi } from '../frontend/src/lib/api/catalog';
import { creatureDarkvision, speciesDarkvision } from '../frontend/src/lib/rules/darkvision';

beforeAll(() => { vi.stubGlobal('fetch', async (path: string) => new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8'))); });
afterAll(() => { vi.unstubAllGlobals(); });

test('species with darkvision say how far, and the drow lineage goes further', async () => {
  const elf = await catalogApi.getOption('srd-2024_elf');
  expect(speciesDarkvision([elf])).toBe(60);
  expect(speciesDarkvision([elf], 'Drow')).toBe(120);
  expect(speciesDarkvision([elf], 'Wood Elf')).toBe(60);
  expect(speciesDarkvision([await catalogApi.getOption('srd-2024_dwarf')])).toBe(120);
  expect(speciesDarkvision([await catalogApi.getOption('srd-2024_human'), null])).toBe(0);
});
test('the 2014 wording, a source that can only be named, and nothing at all', () => {
  const feature = (name: string, desc: string) => ({ features: [{ name, desc }] }) as any;
  expect(speciesDarkvision([feature('Darkvision', 'You have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you.')])).toBe(60);
  expect(speciesDarkvision([feature('Darkvision', 'You have 60 feet.'), feature('Superior Darkvision', 'You can see in dim light within 120 feet.')])).toBe(120);
  expect(speciesDarkvision([feature('Darkvision', '')])).toBeNull();
  expect(speciesDarkvision([])).toBe(0);
});
test('creatures say it in their senses', () => {
  expect(creatureDarkvision('darkvision 60 ft., passive Perception 13')).toBe(60);
  expect(creatureDarkvision('blindsight 30 ft., darkvision 120 ft., passive Perception 20')).toBe(120);
  expect(creatureDarkvision('passive Perception 10')).toBe(0);
  expect(creatureDarkvision(undefined)).toBe(0);
});
