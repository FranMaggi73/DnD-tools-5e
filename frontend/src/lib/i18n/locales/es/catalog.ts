import type { Translation } from '../../types';
import type en from '../en/catalog';

export default {
  official: 'Oficial',
  playtest: 'Pruebas',
  homebrew: 'Homebrew',
  thirdParty: 'Terceros',
  unclassified: 'Sin clasificar',
  badPath: 'Ruta de catálogo inválida.',
  loadFailed: 'No se pudo cargar el catálogo propio. Volvé a intentarlo.',
  outdated: 'Actualizá la página para cargar el catálogo.',
  // Lo que se retiró del catálogo.
  missing: 'Esta ficha ya no está disponible en el catálogo.',
  missingRules: 'Sus reglas ya no están disponibles en el catálogo. Se puede lanzar igual; marcá abajo si necesita concentración.',
  missingSpell: 'Este conjuro ya no está disponible en el catálogo. Sigue en el libro con su nombre y su nivel, y se puede lanzar.',
  missingFighter: 'La ficha de esta criatura ya no está disponible en el catálogo. Se muestran los datos registrados en el combate.',
  missingSummon: 'Su ficha ya no está disponible en el catálogo. Sigue en el combate con los datos que lleva el DM.',
  incomplete: 'La ficha del catálogo está incompleta.',
  // Lo que no se tradujo, como los libros de Kobold Press.
  englishOnly: 'Esta ficha está disponible solo en inglés.',
  // En un formulario, cuando el nombre guardado se lee traducido.
  shownAs: (name) => `Se guarda el original en inglés. Se muestra como «${name}» mientras nadie lo cambie.`,
  examples: { beasts: 'lobo, oso, araña…', monsters: 'kobold, goblin, dragón…', creatures: 'lobo, bandido, ogro…' }
} satisfies Translation<typeof en>;
