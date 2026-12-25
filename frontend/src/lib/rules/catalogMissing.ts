import { locale, m, type Locale } from '$lib/i18n';

/** La ficha se quitó del catálogo, o nunca estuvo. Reintentar no sirve, a diferencia de un corte de conexión. */
export class CatalogMissing extends Error {
  constructor() { super(m.catalog.missing); }
}
/**
 * Lo ve solo el DM, en las notas de la criatura: sin la ficha no se saben sus defensas. Se guarda en su idioma, como
 * cualquier nota suya. Van los cuatro juntos para reconocer la que ya se escribió con otro idioma elegido.
 */
const NOTES: Record<Locale, string> = {
  en: 'Its stat block is no longer in the catalog. Check its resistances, immunities and legendary actions by hand.',
  es: 'Su ficha ya no está en el catálogo. Revisá a mano sus resistencias, inmunidades y acciones legendarias.',
  'pt-BR': 'A ficha dela não está mais no catálogo. Confira à mão as resistências, imunidades e ações lendárias.',
  'zh-Hans': '它的数据卡已不在资料目录中。请手动核对它的抗性、免疫和传奇动作。'
};
export function missingSheetNote(notes: string): string {
  if (Object.values(NOTES).some((note) => notes.includes(note))) return notes;
  const note = NOTES[locale()];
  const next = notes ? `${notes}\n${note}` : note;
  return next.length > 4000 ? notes : next;
}
