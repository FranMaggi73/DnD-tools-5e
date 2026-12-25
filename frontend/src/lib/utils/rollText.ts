import { m } from '$lib/i18n';

/** El desglose de una tirada se guarda en español («1d20 ventaja (18, 7) + 5»): acá pasa al idioma elegido, también el de las viejas. */
export const rollDetail = (detail: string): string =>
  detail.replace(/ (ventaja|desventaja)(?= \()/g, (_, word) => ` ${word === 'ventaja' ? m.rules.roll.advantage : m.rules.roll.disadvantage}`);
