import type en from './locales/en';

/** Un pedazo de una frase: texto suelto, o texto que la pantalla muestra destacado o como enlace. */
export type Part = string | { tag: string; text: string };

/** La misma forma que el inglés: a otro idioma no le puede faltar ni sobrar nada. */
export type Translation<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => infer R ? (...args: A) => R : T[K] extends string ? string : Translation<T[K]>;
};
export type Messages = Translation<typeof en>;
