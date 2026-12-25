type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** Elige la forma según las reglas del idioma. Los archivos de textos usan el `plural` de su carpeta. */
export function pluralFor(language: string) {
  const rules = new Intl.PluralRules(language);
  return (count: number, forms: Forms) => forms[rules.select(count)] ?? forms.other;
}
