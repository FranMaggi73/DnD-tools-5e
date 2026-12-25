import type { Translation } from '../../types';
import type en from '../en/catalog';

export default {
  official: 'Oficial',
  playtest: 'Material de teste',
  homebrew: 'Homebrew',
  thirdParty: 'Terceiros',
  unclassified: 'Sem classificação',
  badPath: 'Caminho de catálogo inválido.',
  loadFailed: 'Não foi possível carregar o catálogo. Tente de novo.',
  outdated: 'Atualize a página para carregar o catálogo.',
  // Lo que se retiró del catálogo.
  missing: 'Esta ficha não está mais disponível no catálogo.',
  missingRules: 'As regras desta magia não estão mais disponíveis no catálogo. Ainda dá para conjurá-la; marque abaixo se ela exige concentração.',
  missingSpell: 'Esta magia não está mais disponível no catálogo. Ela continua no livro com o nome e o nível, e ainda pode ser conjurada.',
  missingFighter: 'A ficha desta criatura não está mais disponível no catálogo. São mostrados os dados registrados no combate.',
  missingSummon: 'A ficha dela não está mais disponível no catálogo. Ela continua no combate com os dados que o DM controla.',
  incomplete: 'A ficha do catálogo está incompleta.',
  // Lo que no se tradujo, como los libros de Kobold Press.
  englishOnly: 'Esta ficha está disponível apenas em inglês.',
  // En un formulario, cuando el nombre guardado se lee traducido.
  shownAs: (name) => `O original em inglês é salvo. Aparece como “${name}” enquanto ninguém o mudar.`,
  examples: { beasts: 'lobo, urso, aranha…', monsters: 'kobold, goblin, dragão…', creatures: 'lobo, bandido, ogro…' }
} satisfies Translation<typeof en>;
