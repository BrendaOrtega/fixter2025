// Ancho y alto de un JPEG o PNG leyendo sólo su cabecera. Núcleo puro: lo usa el panel del
// podcast para comprobar que la imagen OG y las miniaturas miden lo que se declara en `og:image`.

export type ImageSize = { width: number; height: number; type: "jpeg" | "png" };

export function imageSize(bytes: Uint8Array): ImageSize | null {
  // PNG: firma de 8 bytes y el bloque IHDR con ancho y alto en big-endian.
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20), type: "png" };
  }
  // JPEG: se recorren los segmentos hasta el primer SOF (0xC0–0xCF salvo C4, C8 y CC).
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      return { width, height, type: "jpeg" };
    }
    i += 2 + length;
  }
  return null;
}
