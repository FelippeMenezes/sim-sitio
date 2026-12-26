// Modelo da serraria: galpão de tábuas com a serra na frente. Com trabalhador, a
// tora avança, a lâmina gira e a serragem voa. Sem, está fechada e parada.

import { glass, metal, plain, soil, wood } from './materials.ts';
import { beam, gabledBody, log, px, roof } from './parts.ts';
import { block, box, ellipsoid, randomizer, rod, type Shape, type Vec } from './raytracer.ts';

/** Quadros do ciclo. O último emenda no primeiro sem "pulo". */
export const MILL_FRAMES = 8;

const X = [-0.41, 0.41] as const;
const Y = [-0.45, -0.05] as const;
const WALL = px(14);
const RIDGE = px(26);
const MIDDLE = (Y[0] + Y[1]) / 2;

const BENCH = { x0: -0.45, x1: 0.45, y0: 0.13, y1: 0.29, z: px(5.5) };
const BENCH_Y = (BENCH.y0 + BENCH.y1) / 2;
const LOG_LENGTH = 0.38;
/** Distância entre o começo de uma tora e o da seguinte. */
const LOG_PERIOD = 0.5;

/** Um pedaço de madeira na bancada, de `from` a `to` no eixo x. */
export interface WoodPiece {
  from: number;
  to: number;
  /** Já passou pela serra (que fica em x = 0)? */
  sawn: boolean;
}

/**
 * A madeira na bancada em cada quadro. As toras andam como numa esteira: em um
 * ciclo, cada uma ocupa o lugar da próxima, e por isso o fim emenda no começo.
 * A parte que passou da serra vira tábua.
 */
export function woodOnBench(frame: number): WoodPiece[] {
  const shift = ((frame % MILL_FRAMES) / MILL_FRAMES) * LOG_PERIOD;
  const pieces: WoodPiece[] = [];
  for (let start = BENCH.x0 - LOG_PERIOD + shift; start < BENCH.x1; start += LOG_PERIOD) {
    const from = Math.max(start, BENCH.x0);
    const to = Math.min(start + LOG_LENGTH, BENCH.x1);
    if (from < Math.min(to, 0)) pieces.push({ from, to: Math.min(to, 0), sawn: false });
    if (Math.max(from, 0) < to) pieces.push({ from: Math.max(from, 0), to, sawn: true });
  }
  return pieces;
}

/** O galpão: tábuas verticais, porta de correr, janela lateral e telhado de tabuinhas. */
function shed(occupied: boolean): Shape[] {
  const random = randomizer(41);
  const board = () => wood(0xa9794a, 2, 0.8 + random() * 0.4);
  const shapes: Shape[] = [gabledBody(X, Y, WALL, RIDGE, wood(0x6d4a2b, 2))];
  const width = 0.041;
  for (let x = X[0]; x < X[1] - 0.01; x += width) shapes.push(block([x + 0.0015, x + width - 0.0015], [Y[1] - 0.01, Y[1] + 0.007], [0, WALL], board()));
  for (let y = Y[0]; y < Y[1] - 0.01; y += 0.04) {
    // Cada tábua da lateral sobe até o telhado.
    const top = RIDGE - ((RIDGE - WALL) * Math.abs(y + 0.02 - MIDDLE)) / (Y[1] - MIDDLE) - 0.015;
    shapes.push(block([X[1] - 0.01, X[1] + 0.007], [y + 0.0015, y + 0.0385], [0, top], board()));
  }
  const frame = wood(0x4f331d, 2);
  const front = Y[1] + 0.008;
  shapes.push(block([-0.17, 0.17], [front - 0.005, front + 0.004], [0, px(11)], occupied ? plain(0x1c130c) : wood(0x8a5f38, 2)));
  for (const x of [-0.18, 0.18]) shapes.push(block([x - 0.014, x + 0.014], [front - 0.01, front + 0.014], [0, px(11.6)], frame));
  shapes.push(block([-0.2, 0.2], [front - 0.01, front + 0.016], [px(11), px(12.2)], wood(0x4f331d, 0)));
  if (occupied) {
    shapes.push(block([0.19, 0.36], [front, front + 0.012], [0.01, px(10.5)], wood(0x8a5f38, 2, 1.1)));
  } else {
    shapes.push(beam([-0.15, front + 0.006, 0.02], [0.15, front + 0.006, px(10.5)], 0.011, frame));
    shapes.push(beam([-0.15, front + 0.006, px(10.5)], [0.15, front + 0.006, 0.02], 0.011, frame));
  }
  const side = X[1] + 0.007;
  shapes.push(block([side - 0.005, side + 0.008], [-0.32, -0.18], [px(5), px(11)], frame));
  shapes.push(block([side, side + 0.01], [-0.305, -0.195], [px(5.7), px(10.3)], glass(occupied)));
  shapes.push(block([side, side + 0.013], [-0.254, -0.246], [px(5), px(11)], frame));
  shapes.push(
    ...roof({
      x: [X[0] - 0.045, X[1] + 0.045],
      ridge: { y: MIDDLE, z: RIDGE },
      eave: { reach: 0.255, z: RIDGE - ((RIDGE - WALL) * 0.255) / (Y[1] - MIDDLE) },
      rows: 7,
      columns: 19,
      tile: (r) => wood([0x8b6a4a, 0x7c5c3e, 0x957555, 0x6f5136][Math.floor(r * 4)]!, 1, 0.85 + r * 0.3),
      trim: wood(0x4f331d, 1),
      seed: 9,
    }),
  );
  return shapes;
}

/** A serra circular de pé na bancada. Em um ciclo gira 3 dentes exatos: o fim emenda no começo. */
function blade(frame: number): Shape[] {
  const teeth = 14;
  const turn = ((frame % MILL_FRAMES) / MILL_FRAMES) * 3 * ((Math.PI * 2) / teeth);
  const center: Vec = [0, BENCH_Y, BENCH.z + 0.06];
  const steel = metal(0xb9c2c9);
  const shapes = [
    rod([0, BENCH_Y - 0.006, center[2]], [0, BENCH_Y + 0.006, center[2]], 0.145, 0.145, steel),
    rod([0, BENCH_Y - 0.016, center[2]], [0, BENCH_Y + 0.016, center[2]], 0.032, 0.032, plain(0x3a3532)),
  ];
  for (let i = 0; i < teeth; i++) {
    const angle = turn + (i * Math.PI * 2) / teeth;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const k = Math.SQRT1_2;
    shapes.push(box([c * 0.143, BENCH_Y, center[2] + s * 0.143], [0.017, 0.0055, 0.017], steel, [[c * k - s * k, 0, s * k + c * k], [0, 1, 0], [-s * k - c * k, 0, c * k - s * k]]));
  }
  return shapes;
}

/** Bancada, madeira passando pela serra e lascas no ar. */
function bench(occupied: boolean, frame: number): Shape[] {
  const { x0, x1, y0, y1, z } = BENCH;
  const shapes: Shape[] = blade(frame);
  for (const y of [y0 + 0.02, y1 - 0.02]) shapes.push(block([x0, x1], [y - 0.022, y + 0.022], [z - 0.03, z], wood(0x94683d, 0)));
  for (const x of [x0 + 0.03, -0.15, 0.15, x1 - 0.03]) {
    shapes.push(block([x - 0.014, x + 0.014], [y0, y1], [0, z - 0.03], wood(0x6e4c2c, 2)));
  }
  if (!occupied) return shapes;
  for (const { from, to, sawn } of woodOnBench(frame)) {
    if (!sawn) shapes.push(...log([from, BENCH_Y, z + 0.052], [to, BENCH_Y, z + 0.052], 0.052));
    else {
      // Duas metades, com o corte da serra no meio.
      for (const [a, b] of [[0.01, 0.055], [-0.055, -0.01]] as const) {
        shapes.push(block([from, to], [BENCH_Y + a, BENCH_Y + b], [z, z + 0.05], wood(0xe3bb7c, 0)));
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    const t = ((frame + i * 1.7) % MILL_FRAMES) / MILL_FRAMES;
    const [x, y] = [-0.05 - t * 0.2, BENCH_Y + 0.05 + t * (0.05 + (i % 3) * 0.05)];
    shapes.push(ellipsoid([x, y, z + 0.09 + 0.45 * t - 0.68 * t * t], [0.009, 0.009, 0.006], plain(0xf0d9a0)));
  }
  return shapes;
}

/** Monta a serraria no quadro `frame`. */
export function lumberMillModel(occupied: boolean, frame: number): Shape[] {
  const shapes = [
    block([-0.485, 0.485], [-0.485, 0.485], [0, 0.006], soil(0xb0905f)),
    ellipsoid([-0.1, 0.33, 0], [0.15, 0.07, 0.035], soil(0xf0d79c)),
    ...shed(occupied),
    ...bench(occupied, frame),
  ];
  // Tábuas prontas empilhadas, com vão entre elas, e toras à espera.
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 3; i++) {
      const y = 0.365 + i * 0.037;
      shapes.push(block([0.13 + layer * 0.008, 0.45], [y, y + 0.032], [0.006 + layer * 0.03, 0.03 + layer * 0.03], wood(0xe0b676, 0, 0.88 + ((layer + i) % 3) * 0.1)));
    }
  }
  for (const [y, z] of [[0.38, 0.035], [0.45, 0.035], [0.415, 0.093]] as const) shapes.push(...log([-0.46, y, z], [-0.21, y, z], 0.033, 0.95));
  return shapes;
}
