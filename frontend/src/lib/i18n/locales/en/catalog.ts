export default {
  official: 'Official',
  playtest: 'Playtest',
  homebrew: 'Homebrew',
  thirdParty: 'Third party',
  unclassified: 'Unclassified',
  badPath: 'Invalid catalog path.',
  loadFailed: 'The catalog could not be loaded. Try again.',
  outdated: 'Refresh the page to load the catalog.',
  // Lo que se retiró del catálogo.
  missing: 'This entry is no longer available in the catalog.',
  missingRules: 'Its rules are no longer available in the catalog. You can still cast it; check the box below if it needs concentration.',
  missingSpell: 'This spell is no longer available in the catalog. It stays in the spellbook with its name and level, and can still be cast.',
  missingFighter: "This creature's stat block is no longer available in the catalog. The data recorded in the combat is shown.",
  missingSummon: 'Its stat block is no longer available in the catalog. It stays in the combat with the numbers the DM tracks.',
  incomplete: 'The catalog entry is incomplete.',
  // Lo que no se tradujo, como los libros de Kobold Press.
  englishOnly: 'This entry is only available in English.',
  // En un formulario, cuando el nombre guardado se lee traducido.
  shownAs: (name: string) => `The English original is saved. It is shown as “${name}” until someone changes it.`,
  examples: { beasts: 'wolf, bear, spider…', monsters: 'kobold, goblin, dragon…', creatures: 'wolf, bandit, ogre…' }
};
