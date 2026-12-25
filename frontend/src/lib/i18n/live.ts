/**
 * Una tabla de textos que se puede exportar como constante: cada lectura va al idioma elegido en ese momento.
 * `export const DAMAGE_LABELS = live(() => m.rules.damage)`. Sirve también con `Object.keys`, `Object.entries` e `in`.
 * Lo que se guarde aparte, por ejemplo `const x = DAMAGE_LABELS.fire`, ya no cambia: para eso hace falta un `$derived`.
 */
export const live = <T extends object>(read: () => T): Readonly<T> => new Proxy({} as T, {
  get: (_, key) => Reflect.get(read(), key),
  has: (_, key) => Object.hasOwn(read(), key),
  ownKeys: () => Reflect.ownKeys(read()),
  getOwnPropertyDescriptor: (_, key) => Object.getOwnPropertyDescriptor(read(), key)
});
