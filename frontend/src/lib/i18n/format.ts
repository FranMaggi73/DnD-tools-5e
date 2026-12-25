import { LOCALES, locale } from './index';

const tag = () => LOCALES[locale()].format;

/** Sin opciones, la fecha corta del idioma. Con `dateStyle` y `timeStyle` también muestra la hora. */
export const formatDate = (value: string | number | Date, options?: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(tag(), options).format(new Date(value));
export const formatNumber = (value: number, options?: Intl.NumberFormatOptions): string => new Intl.NumberFormat(tag(), options).format(value);
/** Para ordenar lo que se muestra. El orden de los turnos no la usa: tiene que ser el mismo para toda la mesa. */
export const compareText = (a: string, b: string, options?: Intl.CollatorOptions): number => a.localeCompare(b, tag(), options);
/** «a, b y c», o «a o b» con `disjunction`. */
export const formatList = (parts: string[], type: 'conjunction' | 'disjunction' = 'conjunction'): string => new Intl.ListFormat(tag(), { type }).format(parts);
