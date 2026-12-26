// Peças repetidas nos modelos: vigas, telhados, parede em bico, pedras e folhas.

import { plain, wood } from './materials.ts';
import {
  HEIGHT_PIXELS,
  axesAlong,
  block,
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

/** Telhado de duas águas, telha por telha: cada uma levanta a ponta e faz sombra na de baixo. */
export function roof({ x, ridge, eave, rows, columns, tile, trim, seed }: RoofShape): Shape[] {
  const random = randomizer(seed);
  const shapes: Shape[] = [];
  const drop = ridge.z - eave.z;
  const length = Math.hypot(eave.reach, drop);
  const width = (x[1] - x[0]) / columns;
  const step = length / rows;
  for (const side of [1, -1] as const) {
    const down: Vec = [0, (side * eave.reach) / length, -drop / length];
    const out: Vec = [0, (side * drop) / length, eave.reach / length];
    const tilted = normalize([0, down[1] + out[1] * 0.16, down[2] + out[2] * 0.16]);
    const lifted = normalize([0, out[1] - down[1] * 0.16, out[2] - down[2] * 0.16]);
    /** Ponto do telhado a `along` da cumeeira, afastado `off` para fora. */
    const at = (px0: number, along: number, off: number): Vec => [
      px0,
      ridge.y + down[1] * along + out[1] * off,
      ridge.z + down[2] * along + out[2] * off,
    ];
    shapes.push(box(at((x[0] + x[1]) / 2, length / 2, 0.004), [(x[1] - x[0]) / 2, length / 2, 0.008], trim, [[1, 0, 0], down, out]));
    for (let row = 0; row < rows; row++) {
      const shift = row % 2 ? 0.5 : 0;
      for (let column = 0; column < columns + shift * 2; column++) {
        const from = Math.max(x[0], x[0] + (column - shift) * width);
        const to = Math.min(x[1], x[0] + (column - shift + 1) * width);
        const center = at((from + to) / 2, (row + 0.5) * step, 0.018 + random() * 0.004);
        shapes.push(box(center, [(to - from) / 2 - 0.0018, step * 0.58, 0.006], tile(random()), [[1, 0, 0], tilted, lifted]));
      }
    }
    for (const edge of x) shapes.push(beam(at(edge, 0, 0.012), at(edge, length, 0.012), 0.013, trim));
  }
  const pieces = Math.round(columns / 2);
  for (let i = 0; i < pieces; i++) {
    const from = x[0] + ((x[1] - x[0]) * i) / pieces;
    const to = from + (x[1] - x[0]) / pieces;
    shapes.push(rod([from, ridge.y, ridge.z + 0.018], [to, ridge.y, ridge.z + 0.018], 0.02, 0.017, tile(random())));
  }
  return shapes;
}

/** Parede de pedras irregulares em volta de um retângulo (chaminé ou base da casa). */
export function stonework(x: Range, y: Range, z: Range, courses: number, size: number, seed: number): Shape[] {
  const random = randomizer(seed);
  const shapes: Shape[] = [block([x[0] + 0.006, x[1] - 0.006], [y[0] + 0.006, y[1] - 0.006], z, plain(0x5d574c))];
  const height = (z[1] - z[0]) / courses;
  const stone = () => plain([0xa9a294, 0x99917f, 0xb5ae9f, 0x8c877c][Math.floor(random() * 4)]!, 0.85 + random() * 0.25, 0.4);
  for (let course = 0; course < courses; course++) {
    const [z0, z1] = [z[0] + course * height + 0.002, z[0] + (course + 1) * height - 0.002];
    /** Uma fiada de pedras de comprimento sorteado ao longo de um lado. */
    const run = ([from, to]: Range, place: (range: Range) => Shape) => {
      for (let at = from; at < to - 0.004; ) {
        const next = Math.min(to, at + size * (0.7 + random() * 0.7));
        shapes.push(place([at + 0.002, next - 0.002]));
        at = next;
      }
    };
    run(x, (r) => block(r, [y[1] - 0.012, y[1] + random() * 0.007], [z0, z1], stone()));
    run(y, (r) => block([x[1] - 0.012, x[1] + random() * 0.007], r, [z0, z1], stone()));
  }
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
