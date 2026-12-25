/**
 * El catálogo trae en un solo texto la explicación nuestra, en español, y las declaraciones de cada editor, en inglés.
 * Se separan para mostrar la explicación en el idioma elegido y las declaraciones tal como las publicó cada uno.
 * Si el texto cambia de forma devuelve null, y se muestra entero como viene: un aviso legal no puede faltar.
 */
export function readOpenGameContent(text: string) {
  const [title, open = '', identity = '', ...rest] = text.split('\n\n');
  const publications = open.match(/^Open Game Content: .* cada editor los declaró abiertos: (.+)\. Cada ficha indica /)?.[1];
  if (title !== 'OPEN GAME CONTENT Y PRODUCT IDENTITY' || !publications || !identity.startsWith('Product Identity: ')) return null;
  const declarations = rest.map((part) => part.match(/^Declaración de (.+) \((https:\/\/[^\s)]+)\):\n([\s\S]+)$/));
  if (declarations.some((found) => !found)) return null;
  return { publications, declarations: declarations.map((found) => ({ name: found![1], url: found![2], text: found![3] })) };
}
