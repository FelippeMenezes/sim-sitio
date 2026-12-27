// Peças repetidas nos modelos: vigas, telhados, parede em bico e folhas.

import { plain, wood } from './materials.ts';
import {
  HEIGHT_PIXELS,
  axesAlong,
  box,
  ellipsoid,
  normalize,
  randomizer,
  rod,
  solid,
  type Material,
  type Shape,
  type Vec,
} from './raytracer.ts';

export type Range = readonly [number, number];

/** Altura em pixels do jogo convertida para a unidade do modelo. */
export const px = (pixels: number): number => pixels / HEIGHT_PIXELS;

/** Viga quadrada de um ponto a outro, em qualquer inclinação. */
export function beam(from: Vec, to: Vec, half: number, material: Material): Shape {
  const along: Vec = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const center: Vec = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  return box(center, [half, half, Math.hypot(...along) / 2], material, axesAlong(along));
}

/** Corpo de prédio cuja lateral sobe em bico até a cumeeira, que corre no sentido de x. */
export function gabledBody(x: Range, y: Range, wall: number, ridge: number, material: Material): Shape {
  const middle = (y[0] + y[1]) / 2;
  const [run, rise] = [(y[1] - y[0]) / 2, ridge - wall];
  const slope = (side: 1 | -1) => ({ normal: [0, side * rise, run] as Vec, distance: side * rise * middle + run * ridge });
  return solid(
    [
      { normal: [1, 0, 0], distance: x[1] },
      { normal: [-1, 0, 0], distance: -x[0] },
      { normal: [0, 1, 0], distance: y[1] },
      { normal: [0, -1, 0], distance: -y[0] },
      { normal: [0, 0, -1], distance: 0 },
      slope(1),
      slope(-1),
    ],
    [x[0], y[0], 0],
    [x[1], y[1], ridge],
    material,
  );
}

interface RoofShape {
  x: Range;
  ridge: { y: number; z: number };
  /** Quanto o telhado avança para cada lado da cumeeira e a que altura termina. */
  eave: { reach: number; z: number };
  rows: number;
  columns: number;
  /** Material de uma telha, dado um número sorteado de 0 a 1. */
  tile(random: number): Material;
  /** Material da cumeeira e da tábua que fecha a lateral. */
  trim: Material;
  seed: number;
}

/** Uma água do telhado: o ponto a `along` da cumeeira, afastado `off` para fora. */
type Slope = (x: number, along: number, off: number) => Vec;

/** As duas águas de um telhado e o comprimento delas, da cumeeira ao beiral. */
function slopes({ ridge, eave }: Pick<RoofShape, 'ridge' | 'eave'>): { length: number; sides: Slope[] } {
  const drop = ridge.z - eave.z;
  const length = Math.hypot(eave.reach, drop);
  const sides = [1, -1].map((side): Slope => (x, along, off) => [
    x,
    ridge.y + (side * (eave.reach * along + drop * off)) / length,
    ridge.z + (eave.reach * off - drop * along) / length,
  ]);
  return { length, sides };
}

/** O forro inclinado sob a cobertura: tapa os vãos e faz a sombra. */
function deck(at: Slope, x: Range, length: number, material: Material): Shape {
  const width = (x[1] - x[0]) / 2;
  const [top, bottom, above] = [at(0, 0, 0), at(0, 1, 0), at(0, 0, 1)];
  const down: Vec = [0, bottom[1] - top[1], bottom[2] - top[2]];
  const out: Vec = [0, above[1] - top[1], above[2] - top[2]];
  return box(at((x[0] + x[1]) / 2, length / 2, 0.004), [width, length / 2, 0.008], material, [[1, 0, 0], down, out]);
}

/** Telhado de telha de barro capa e canal: fileiras de meias canas que descem da cumeeira. */
export function barrelRoof({ x, ridge, eave, rows, columns, tile, trim, seed }: RoofShape): Shape[] {
  const random = randomizer(seed);
  const { length, sides } = slopes({ ridge, eave });
  const width = (x[1] - x[0]) / columns;
  const step = length / rows;
  const shapes: Shape[] = [];
  for (const at of sides) {
    shapes.push(deck(at, x, length, trim));
    for (let column = 0; column < columns; column++) {
      const center = x[0] + (column + 0.5) * width;
      for (let row = 0; row < rows; row++) {
        // A ponta de baixo é mais larga e fica por cima da telha seguinte.
        const lift = 0.012 + random() * 0.004;
        const end = (row + 1.1 + random() * 0.06) * step;
        shapes.push(rod(at(center, row * step, lift - 0.004), at(center, end, lift + 0.003), width * 0.36, width * 0.45, tile(random())));
      }
    }
  }
  const pieces = Math.round(columns / 2);
  const piece = (x[1] - x[0]) / pieces;
  for (let i = 0; i < pieces; i++) {
    const from = x[0] + i * piece;
    shapes.push(rod([from, ridge.y, ridge.z + 0.014], [from + piece * 1.08, ridge.y, ridge.z + 0.016], 0.021, 0.025, tile(random())));
  }
  return shapes;
}

/** Cobertura de sapê: feixes de capim em camadas, com a ponta desfiada no beiral. */
export function thatchRoof({ x, ridge, eave, rows, columns, tile, trim, seed }: RoofShape): Shape[] {
  const random = randomizer(seed);
  const { length, sides } = slopes({ ridge, eave });
  const width = (x[1] - x[0]) / columns;
  const step = length / rows;
  const shapes: Shape[] = [];
  for (const at of sides) {
    shapes.push(deck(at, x, length, trim));
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const center = x[0] + (column + 0.5) * width;
        const end = (row + 1.15 + random() * 0.35) * step;
        shapes.push(rod(at(center, row * step, 0.012), at(center + (random() - 0.5) * width, end, 0.024), width * 0.75, width * 0.4, tile(random())));
      }
    }
  }
  // O capim da cumeeira, amarrado de través.
  shapes.push(rod([x[0], ridge.y, ridge.z + 0.012], [x[1], ridge.y, ridge.z + 0.012], 0.032, 0.032, tile(0.3)));
  for (let at = x[0] + 0.06; at < x[1]; at += 0.13) shapes.push(rod([at, ridge.y, ridge.z + 0.012], [at + 0.014, ridge.y, ridge.z + 0.012], 0.036, 0.036, trim));
  return shapes;
}

/** Tufo de folhas: um miolo escuro coberto de folhas viradas para fora, cada uma de um tom. */
export function foliage(center: Vec, radii: Vec, leaves: number, size: number, hex: number, seed: number): Shape[] {
  const random = randomizer(seed);
  const shapes: Shape[] = [ellipsoid(center, [radii[0] * 0.86, radii[1] * 0.86, radii[2] * 0.86], plain(hex, 0.3))];
  for (let i = 0; i < leaves; i++) {
    // Espiral de Fibonacci: espalha as folhas por igual, sem buracos.
    const height = 1 - (2 * (i + 0.5)) / leaves;
    const ring = Math.sqrt(1 - height * height);
    const angle = i * 2.39996 + random() * 0.5;
    const out: Vec = [ring * Math.cos(angle), ring * Math.sin(angle), height];
    const reach = 0.84 + random() * 0.22;
    const s = size * (0.75 + random() * 0.6);
    const facing = normalize([out[0] + random() - 0.5, out[1] + random() - 0.5, out[2] + random() * 0.7]);
    shapes.push(
      ellipsoid(
        [center[0] + out[0] * radii[0] * reach, center[1] + out[1] * radii[1] * reach, center[2] + out[2] * radii[2] * reach],
        [s, s * 0.8, s * 0.42],
        plain(hex, 0.72 + random() * 0.55),
        axesAlong(facing),
      ),
    );
  }
  return shapes;
}

/** Tora deitada ou em pé, com o miolo claro nas duas pontas. */
export function log(from: Vec, to: Vec, radius: number, tint = 1): Shape[] {
  const axis = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 0 : 1;
  const d = normalize([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
  const push = (p: Vec, k: number): Vec => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
  return [
    rod(from, to, radius, radius * 0.95, wood(0x7a5331, axis, tint)),
    rod(push(from, -0.003), push(to, 0.003), radius * 0.8, radius * 0.76, plain(0xdcb27a)),
  ];
}
