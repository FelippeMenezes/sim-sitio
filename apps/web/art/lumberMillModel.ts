// Modelo da serraria: um engenho de serra do interior do Brasil nos anos 1700.
// Rancho aberto de esteios e sapê, com a serra vertical na frente: a circular só
// se espalhou no século seguinte. Com trabalhador, a tora avança, a lâmina sobe e
// desce, a roda gira e a serragem voa. Sem, está vazia e parada.

import { glass, metal, plain, soil, wood } from './materials.ts';
import { log, px, thatchRoof } from './parts.ts';
import { block, ellipsoid, rod, type Shape, type Vec } from './raytracer.ts';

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

/** O rancho: esteios de tronco, paredes de pau a pique só no fundo e na lateral, e cobertura de sapê. */
function shed(occupied: boolean): Shape[] {
  const clay = soil(0xb98352);
  const shapes: Shape[] = [
    block([X[0], X[1]], [Y[0], Y[0] + 0.03], [0, WALL], clay),
    block([X[1] - 0.03, X[1]], [Y[0], -0.2], [0, px(9)], clay),
  ];
  // A trama de varas que segura o barro.
  for (let y = Y[0] + 0.035; y < -0.2; y += 0.045) shapes.push(rod([X[1] + 0.002, y, 0], [X[1] + 0.002, y, px(9.6)], 0.006, 0.006, wood(0x6e4c2c, 2)));
  for (const z of [2.5, 5, 7.5]) shapes.push(rod([X[1] + 0.006, Y[0], px(z)], [X[1] + 0.006, -0.2, px(z)], 0.005, 0.005, wood(0x7c5836, 1)));

  const trunk = (tint: number) => wood(0x7a5636, 2, tint);
  for (const [i, x] of [X[0] + 0.02, -0.13, 0.15, X[1] - 0.02].entries()) {
    shapes.push(rod([x, Y[1], 0], [x, Y[1], WALL], 0.022, 0.018, trunk(0.9 + (i % 2) * 0.2)));
  }
  for (const y of [Y[0], MIDDLE]) shapes.push(rod([X[1], y, 0], [X[1], y, y === MIDDLE ? RIDGE - 0.02 : WALL], 0.022, 0.017, trunk(1)));
  // Frechais e a tesoura aparente na lateral.
  shapes.push(
    rod([X[0] - 0.03, Y[1], WALL], [X[1] + 0.03, Y[1], WALL], 0.017, 0.017, wood(0x6e4c2c, 0)),
    rod([X[1], Y[0], WALL], [X[1], Y[1], WALL], 0.015, 0.015, wood(0x6e4c2c, 1)),
  );
  // Lampião pendurado: aceso só com gente trabalhando.
  shapes.push(
    rod([0.01, Y[1] + 0.02, px(10.6)], [0.01, Y[1] + 0.02, WALL], 0.003, 0.003, plain(0x3a3532)),
    rod([0.01, Y[1] + 0.02, px(8.6)], [0.01, Y[1] + 0.02, px(10.6)], 0.016, 0.011, glass(occupied)),
  );
  shapes.push(
    ...thatchRoof({
      x: [X[0] - 0.045, X[1] + 0.05],
      ridge: { y: MIDDLE, z: RIDGE },
      eave: { reach: 0.225, z: RIDGE - ((RIDGE - WALL) * 0.225) / (Y[1] - MIDDLE) },
      rows: 5,
      columns: 46,
      tile: (r) => plain([0xb49a62, 0xa38a55, 0xc4ab72, 0x937b4a][Math.floor(r * 4)]!, 0.85 + r * 0.25, 0.4),
      trim: plain(0x5e4a2a),
      seed: 9,
    }),
  );
  return shapes;
}

/**
 * A roda dentada de madeira que move o engenho. Em um ciclo gira só o espaço
 * entre dois raios: o fim emenda no começo.
 */
function wheel(frame: number): Shape[] {
  const spokes = 6;
  const turn = (((frame % MILL_FRAMES) / MILL_FRAMES) * Math.PI * 2) / spokes;
  const center: Vec = [0.285, 0.078, px(7.6)];
  const radius = 0.15;
  const timber = wood(0x86602f, 0, 1.05);
  /** Um ponto da roda, a `r` do centro, no ângulo `a`. */
  const at = (r: number, a: number): Vec => [center[0] + Math.cos(a) * r, center[1], center[2] + Math.sin(a) * r];
  const shapes: Shape[] = [rod([center[0], -0.05, center[2]], [center[0], 0.1, center[2]], 0.024, 0.024, wood(0x5b3b22, 1))];
  for (let i = 0; i < spokes; i++) shapes.push(rod(at(0, 0), at(radius, turn + (i * Math.PI * 2) / spokes), 0.01, 0.01, timber));
  const parts = spokes * 3;
  for (let i = 0; i < parts; i++) {
    const [a, b] = [turn + (i * Math.PI * 2) / parts, turn + ((i + 1) * Math.PI * 2) / parts];
    shapes.push(rod(at(radius, a), at(radius, b), 0.015, 0.015, timber));
    shapes.push(rod(at(radius, a), at(radius + 0.034, a), 0.009, 0.007, wood(0x5b3b22, 2)));
  }
  return shapes;
}

/** A serra vertical: quadro fixo de madeira e, dentro, o caixilho que sobe e desce com a lâmina, 2 vezes por ciclo. */
function saw(frame: number): Shape[] {
  const lift = 0.045 * Math.sin(((frame % MILL_FRAMES) / MILL_FRAMES) * Math.PI * 4 + Math.PI / 4);
  const [y0, y1] = [BENCH.y0 - 0.025, BENCH.y1 + 0.025];
  const top = px(17.5);
  const post = wood(0x6e4c2c, 2);
  const steel = metal(0xb9c2c9);
  const [low, high] = [BENCH.z - 0.055 + lift, BENCH.z + 0.2 + lift];
  const shapes: Shape[] = [
    block([-0.018, 0.018], [y0 - 0.018, y0 + 0.018], [0, top], post),
    block([-0.018, 0.018], [y1 - 0.018, y1 + 0.018], [0, top], post),
    block([-0.024, 0.024], [y0 - 0.04, y1 + 0.04], [top, top + 0.035], wood(0x6e4c2c, 1)),
    block([-0.014, 0.014], [y0, y1], [high, high + 0.026], wood(0xa9794a, 1)),
    block([-0.014, 0.014], [y0, y1], [low - 0.02, low], wood(0xa9794a, 1)),
    block([-0.018, 0.02], [BENCH_Y - 0.005, BENCH_Y + 0.005], [low, high], steel),
  ];
  // Os dentes ficam do lado de onde vem a tora.
  for (let z = low + 0.012; z < high - 0.005; z += 0.024) shapes.push(rod([-0.016, BENCH_Y, z], [-0.036, BENCH_Y, z - 0.006], 0.01, 0, steel));
  return shapes;
}

/** Bancada, madeira passando pela serra e lascas no ar. */
function bench(occupied: boolean, frame: number): Shape[] {
  const { x0, x1, y0, y1, z } = BENCH;
  const shapes: Shape[] = [...saw(frame), ...wheel(frame)];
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
