// Transforma as fotos em PNG de 256 cores, como faziam os jogos de 2000: o
// arquivo fica perto de um terço do tamanho, e a mistura de pontinhos
// (dithering) disfarça as cores que faltam. Sem biblioteca: o Node já traz o zlib.

import { crc32, deflateSync } from 'node:zlib';

/** Imagem comum: 4 bytes por pixel (RGBA). */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Uma caixa de cores parecidas, que vai virar 1 cor da paleta. */
interface Box {
  colors: number[];
  weight: number;
  error: number;
  mean: [number, number, number, number];
}

const CHANNELS = [0, 1, 2, 3] as const;
/** A cor empacotada num número: r, g, b, a de 8 bits. */
const channel = (color: number, i: number): number => (color >>> (24 - i * 8)) & 0xff;

/** Média, peso e quanto as cores da caixa se afastam da média. */
function measure(colors: number[], counts: ReadonlyMap<number, number>): Box {
  const sum = [0, 0, 0, 0];
  let weight = 0;
  for (const color of colors) {
    const n = counts.get(color)!;
    weight += n;
    for (const i of CHANNELS) sum[i] = sum[i]! + channel(color, i) * n;
  }
  const mean = sum.map((s) => s / weight) as Box['mean'];
  let error = 0;
  for (const color of colors) for (const i of CHANNELS) error += counts.get(color)! * (channel(color, i) - mean[i]) ** 2;
  return { colors, weight, error, mean };
}

/** Escolhe as cores da paleta: divide sempre a caixa com mais erro, pelo canal que mais varia. */
function buildPalette(counts: ReadonlyMap<number, number>, size: number): Box['mean'][] {
  const boxes = [measure([...counts.keys()], counts)];
  while (boxes.length < size) {
    boxes.sort((a, b) => a.error - b.error);
    const box = boxes.pop()!;
    if (box.colors.length < 2) {
      boxes.push(box);
      break;
    }
    const spread = CHANNELS.map((i) => box.colors.reduce((s, c) => s + counts.get(c)! * (channel(c, i) - box.mean[i]) ** 2, 0));
    const axis = spread.indexOf(Math.max(...spread));
    const cut = box.mean[axis]!;
    const low = box.colors.filter((c) => channel(c, axis) <= cut);
    const high = box.colors.filter((c) => channel(c, axis) > cut);
    boxes.push(measure(low, counts), measure(high, counts));
  }
  return boxes.map((box) => box.mean);
}

/** Matriz de Bayer 4×4: o padrão de pontinhos que mistura duas cores vizinhas. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Um pedaço do arquivo PNG: tamanho, nome, dados e conferência. */
function chunk(name: string, body: Buffer): Buffer {
  const tagged = Buffer.concat([Buffer.from(name, 'latin1'), body]);
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  tagged.copy(out, 4);
  out.writeUInt32BE(crc32(tagged), body.length + 8);
  return out;
}

/** Codifica a imagem em PNG com paleta de até 256 cores e transparência. */
export function encodePng({ width, height, data }: Bitmap): Buffer {
  // As cores são contadas com 6 bits por canal: agrupa quase iguais e acelera.
  const pack = (r: number, g: number, b: number, a: number) =>
    (((r & 0xfc) << 24) | ((g & 0xfc) << 16) | ((b & 0xfc) << 8) | (a >= 252 ? 0xff : a & 0xfc)) >>> 0;
  const counts = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 4) continue;
    const key = pack(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const palette: Box['mean'][] = [[0, 0, 0, 0], ...buildPalette(counts, 255)];

  const nearest = new Map<number, number>();
  /** O índice da cor da paleta mais parecida. */
  const find = (key: number): number => {
    let best = nearest.get(key);
    if (best !== undefined) return best;
    best = 1;
    let distance = Infinity;
    for (let p = 1; p < palette.length; p++) {
      const color = palette[p]!;
      let d = 0;
      for (const i of CHANNELS) d += (channel(key, i) - color[i]) ** 2 * (i === 3 ? 2 : 1);
      if (d < distance) {
        distance = d;
        best = p;
      }
    }
    nearest.set(key, best);
    return best;
  };

  const rows = Buffer.alloc((width + 1) * height);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3]!;
      if (alpha < 4) continue;
      const shift = (BAYER[(y % 4) * 4 + (x % 4)]! / 15 - 0.5) * 9;
      const key = pack(clamp(data[i]! + shift), clamp(data[i + 1]! + shift), clamp(data[i + 2]! + shift), alpha);
      rows[y * (width + 1) + 1 + x] = find(key);
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 3, 0, 0, 0], 8); // 8 bits por pixel, com paleta
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(palette.flatMap(([r, g, b]) => [clamp(r), clamp(g), clamp(b)]))),
    chunk('tRNS', Buffer.from(palette.map((color) => clamp(color[3])))),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
