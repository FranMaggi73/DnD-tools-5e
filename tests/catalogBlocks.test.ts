import { describe, expect, test } from 'vitest';
import { diceInText } from '../frontend/src/lib/rules/dice';
import { mechanicalLines } from '../frontend/src/lib/utils/catalogLabels';
import { catalogBlocks, emphasized, inline } from '../frontend/src/lib/utils/catalogBlocks';

describe('los textos del catálogo', () => {
  test('una tabla en medio del texto se separa en encabezado y filas', () => {
    expect(catalogBlocks('Antes.\n\n| d100 | Efecto |\r\n|---|:--|\n| 01–50 | *Luz* |\n| 51–00 | — |\n\nDespués.')).toEqual([
      { kind: 'text', parts: [{ text: 'Antes.' }] },
      { kind: 'table', head: [[{ text: 'd100' }], [{ text: 'Efecto' }]], rows: [[[{ text: '01–50' }], [{ text: 'Luz', bold: false, italic: true }]], [[{ text: '51–00' }], [{ text: '—' }]]] },
      { kind: 'text', parts: [{ text: 'Después.' }] }
    ]);
  });
  test('el énfasis funciona en los cuatro idiomas y una llamada suelta queda como está', () => {
    expect(inline('**意外。**施放*火球术*')).toEqual([{ text: '意外。', bold: true, italic: false }, { text: '施放' }, { text: '火球术', bold: false, italic: true }]);
    for (const text of ['charm person*, hideous laughter*', '2 * 3 * 4', 'snake_case_name', 'una | barra']) expect(inline(text)).toEqual([{ text }]);
  });
  test('sin separador no es una tabla, y no se pierde nada', () => {
    const text = '| solo una fila |\n# 1. Uno';
    expect(catalogBlocks(text)).toEqual([{ kind: 'text', parts: [{ text }] }]);
    expect(catalogBlocks('')).toEqual([]);
  });
});

describe('las tablas como vienen en cada fuente', () => {
  const plain = (text: string) => catalogBlocks(text).map((block) => block.kind === 'text' ? block.parts.map(({ text }) => text).join('')
    : [...(block.head.length ? [block.head] : []), ...block.rows].map((row) => row.map((cell) => cell.map(({ text }) => text).join('')).join(' / ')));
  test.each([
    ['pegada al párrafo', 'O una ilusión. | CD | Efecto |\n| --- | --- |\n| 8 | Tapar |', ['O una ilusión.', ['CD / Efecto', '8 / Tapar']]],
    ['toda en un renglón', 'Tabla: Presagios | Presagio | Vale | |---|----| | Bien | Bueno | | Mal | Malo | No cuenta lo demás.', ['Tabla: Presagios', ['Presagio / Vale', 'Bien / Bueno', 'Mal / Malo'], 'No cuenta lo demás.']],
    ['con los saltos escritos', 'Agitada.\\n\\n| Poción | PG |\\n|---|---|\\n| Mayor | 4d4 + 4 |', ['Agitada.', ['Poción / PG', 'Mayor / 4d4 + 4']]],
    ['sin cerrar un renglón', '| d100 | Destino\n|---|---|\n| 1 | Aquí\n| 2 | Allá |', [['d100 / Destino', '1 / Aquí', '2 / Allá']]],
    ['sin abrir el encabezado, y con otra raya', 'Nivel | Conjuros |\r\n|———|———|\r\n| 1 | niebla |', [['Nivel / Conjuros', '1 / niebla']]],
    ['sin encabezado', 'Tirá.\n\n| 1 | Ácido |\n| 2 | Frío |', ['Tirá.', ['1 / Ácido', '2 / Frío']]],
    ['con la celda partida', '| \n\nTerror\n\n | Asusta. |\n| \n\nAsombro\n\n | Hechiza. |', [['Terror / Asusta.', 'Asombro / Hechiza.']]]
  ])('%s', (_, text, expected) => expect(plain(text)).toEqual(expected));
  test('una marca adentro de otra, y la cursiva mal cerrada de A5E', () => {
    const marks = (text: string) => inline(text).map(({ text, bold, italic }) => text + (bold ? '!' : '') + (italic ? '~' : ''));
    expect(marks('_**Hoja.** Ataque:_ +8')).toEqual(['Hoja.!~', ' Ataque:~', ' +8']);
    expect(marks('lanza __fireball_ (CD 15)')).toEqual(['lanza ', 'fireball~', ' (CD 15)']);
    expect(marks('__*Tabla: Baraja*__')).toEqual(['Tabla: Baraja!~']);
    expect(marks('*速度：*30尺')).toEqual(['速度：~', '30尺']);
  });
});

describe('una acción con marcas', () => {
  const parts = (text: string) => emphasized(text, diceInText).map(({ text, formula, bold, italic }) => [text, formula || (bold ? 'negrita' : italic ? 'cursiva' : '')]);
  test('se tira igual, y el énfasis queda en lo que no es una tirada', () => {
    expect(parts('_Melee Weapon Attack:_ +9 to hit. **Hit:** 15 (3d6 + 5) damage.')).toEqual([
      ['Melee Weapon Attack:', 'cursiva'], [' ', ''], ['+9', '1d20+9'], [' to hit. ', ''], ['Hit:', 'negrita'], [' 15 (', ''], ['3d6 + 5', '3d6+5'], [') damage.', '']
    ]);
    expect(parts('**禁入：**不能进入。')).toEqual([['禁入：', 'negrita'], ['不能进入。', '']]);
    expect(parts('')).toEqual([]);
  });
  test('la ficha de una criatura dentro de un objeto también es una tabla', () => {
    expect(catalogBlocks('> #### **Avatar**\n>\n> | FUE | DES |\n> |---|---|\n> | 16 | 16 |').map((block) => block.kind)).toEqual(['text', 'table']);
  });
});
test('negrita y cursiva juntas, en cualquier orden', () => {
  for (const text of ['_**平衡。**_', '**_平衡。_**', '***平衡。***']) expect(inline(text)).toEqual([{ text: '平衡。', bold: true, italic: true }]);
});
test('lo que da una especie o un trasfondo se lee en el idioma elegido', () => {
  const option = (mechanics: object) => ({ mechanics }) as any;
  expect(mechanicalLines(option({ ability: [{ dex: 2 }], skills: [{ perception: true, 'sleight of hand': true }], languages: [{ common: true, elvish: true, anyStandard: 2 }] }))).toEqual([
    'Características: Destreza +2', 'Habilidades: Percepción; Juego de manos', 'Idiomas: común; élfico; un idioma estándar ×2'
  ]);
  expect(mechanicalLines(option({ skills: [{ choose: { from: ['arcana', 'history'], count: 1 } }], tools: [{ "thieves' tools": true }] }))).toEqual(['Habilidades: Elegir 1: Conocimiento arcano, Historia', "Herramientas: Thieves' Tools"]);
});
