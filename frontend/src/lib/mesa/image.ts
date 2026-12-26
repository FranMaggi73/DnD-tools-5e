import { LIMITS } from './stored';

export interface Picture { data: Uint8Array; type: 'image/webp' | 'image/jpeg'; width: number; height: number }
/** Por qué no sirvió una imagen. El texto lo pone la pantalla. */
export class PictureError extends Error {
  constructor(readonly reason: 'format' | 'small' | 'large') { super(reason); }
}

/** El lado mayor y la calidad de cada intento, de mejor a peor, hasta que entre. */
const TRIES = [[2048, 0.85], [2048, 0.72], [2048, 0.6], [1600, 0.7], [1600, 0.55], [1280, 0.6], [1024, 0.5]] as const;

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; free: () => void }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, free: () => bitmap.close() };
  } catch { /* Los dibujos vectoriales solo entran por acá. */ }
  const url = URL.createObjectURL(file);
  const free = () => URL.revokeObjectURL(url);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // Un vectorial puede no decir su tamaño.
    return { source: image, width: image.naturalWidth || 2048, height: image.naturalHeight || 2048, free };
  } catch { free(); throw new PictureError('format'); }
}

/** Achica y comprime la imagen en este mismo dispositivo: no pasa por ningún otro servicio. */
export async function compress(file: Blob, most: number = LIMITS.image): Promise<Picture> {
  const { source, width, height, free } = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    if (Math.min(width, height) < 32) throw new PictureError('small');
    for (const [side, quality] of TRIES) {
      const scale = Math.min(1, side / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new PictureError('large');
        // Lo transparente queda como papel: la otra opción es negro, y ahí no se ve nada.
        ctx.fillStyle = '#e8dcc0';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, 0, 0, w, h);
      }
      // Safari no sabe guardar WebP: devuelve otra cosa, y ahí va JPEG.
      for (const type of ['image/webp', 'image/jpeg'] as const) {
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
        if (blob?.type !== type) continue;
        if (blob.size <= most) return { data: new Uint8Array(await blob.arrayBuffer()), type, width: w, height: h };
        break;
      }
    }
    throw new PictureError('large');
  } finally {
    free();
    canvas.width = canvas.height = 0; // Libera la memoria enseguida: en un celular, una imagen grande pesa.
  }
}
export const openPicture = ({ data, type }: Pick<Picture, 'data' | 'type'>) => createImageBitmap(new Blob([data as Uint8Array<ArrayBuffer>], { type }));
