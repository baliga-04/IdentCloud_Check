// Minimal PNG decoder for small satellite crops in Workers and Node: 8-bit RGB,
// RGBA or palette images without interlacing. Larger or other formats are refused.
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_PIXELS = 256 * 256;

export type Pixels = { width: number; height: number; rgba: Uint8Array };

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function paeth(a: number, b: number, c: number) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export async function decodePNG(bytes: Uint8Array): Promise<Pixels> {
  if (bytes.length < 33 || SIGNATURE.some((v, i) => bytes[i] !== v)) throw Error("Bukan PNG");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, type = -1, palette: Uint8Array | undefined, alpha: Uint8Array | undefined;
  const parts: Uint8Array[] = [];
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset);
    const name = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (data.length !== length) throw Error("PNG terpotong");
    if (name === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      const depth = data[8];
      type = data[9];
      if (depth !== 8 || ![2, 3, 6].includes(type) || data[10] || data[11] || data[12]) throw Error("Format PNG tidak didukung");
      if (!width || !height || width * height > MAX_PIXELS) throw Error("Ukuran PNG tidak didukung");
    } else if (name === "PLTE") palette = data.slice();
    else if (name === "tRNS") alpha = data.slice();
    else if (name === "IDAT") parts.push(data);
    else if (name === "IEND") break;
    offset += 12 + length;
  }
  if (!width || !parts.length || (type === 3 && !palette)) throw Error("PNG tidak lengkap");
  const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (joined.set(p, at), at + p.length), 0);
  const raw = await inflate(joined);
  const channels = type === 6 ? 4 : type === 2 ? 3 : 1;
  const stride = width * channels;
  if (raw.length !== height * (stride + 1)) throw Error("Data PNG tidak sesuai");

  const line = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = line.subarray(y * stride, (y + 1) * stride);
    const up = y ? line.subarray((y - 1) * stride, y * stride) : undefined;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0, b = up ? up[x] : 0, c = up && x >= channels ? up[x - channels] : 0;
      const value = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1
        : filter === 4 ? paeth(a, b, c) : -1;
      if (value < 0) throw Error("Filter PNG tidak dikenal");
      out[x] = (src[x] + value) & 255;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (type === 6) rgba.set(line.subarray(i * 4, i * 4 + 4), i * 4);
    else if (type === 2) { rgba.set(line.subarray(i * 3, i * 3 + 3), i * 4); rgba[i * 4 + 3] = 255; }
    else {
      const k = line[i];
      if (!palette || k * 3 + 2 >= palette.length) throw Error("Indeks palet tidak valid");
      rgba.set(palette.subarray(k * 3, k * 3 + 3), i * 4);
      rgba[i * 4 + 3] = alpha && k < alpha.length ? alpha[k] : 255;
    }
  }
  return { width, height, rgba };
}
