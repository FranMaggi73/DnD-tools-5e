/** Un doble toque sin querer cuenta como uno: `false` si es el mismo botón apenas después de usarlo. */
export function singleTap(wait = 500): (key?: string) => boolean {
  let last = '';
  let until = -Infinity;
  return (key = '') => {
    const now = performance.now();
    if (key === last && now < until) return false;
    last = key;
    until = now + wait;
    return true;
  };
}
