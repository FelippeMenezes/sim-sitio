// Modelo da casa: chalé medieval de vigas aparentes, base de pedra e telhado de
// barro. Vazia, está de janelas apagadas. Com morador, a luz acende e sai fumaça.

import { glass, plain, plaster, wood } from './materials.ts';
import { beam, foliage, gabledBody, log, px, roof, stonework } from './parts.ts';
import { block, rod, type Shape, type Vec } from './raytracer.ts';

const X = [-0.33, 0.25] as const;
const Y = [-0.35, 0.13] as const;
const WALL = px(18);
const RIDGE = px(31);
const MIDDLE = (Y[0] + Y[1]) / 2;
const TIMBER = 0x5b3b22;

/** Uma janela na parede da frente (`y`) ou na lateral (`x`), com moldura, cruzeta e venezianas. */
function window(wall: 'front' | 'side', at: number, z: number, lit: boolean): Shape[] {
  const frame = wood(TIMBER, 2, 0.8);
  const shutter = wood(0x44683f, 2);
  /** Bloco de `a0` a `a1` ao longo da parede, saindo `out` dela. */
  const put = (a0: number, a1: number, z0: number, z1: number, out: number, material: Parameters<typeof block>[3]) =>
    wall === 'front' ? block([a0, a1], [Y[1] - 0.01, Y[1] + out], [z0, z1], material) : block([X[1] - 0.01, X[1] + out], [a0, a1], [z0, z1], material);
  return [
    put(at - 0.045, at + 0.045, z, z + 0.125, 0.007, frame),
    put(at - 0.034, at + 0.034, z + 0.012, z + 0.113, 0.009, glass(lit)),
    put(at - 0.004, at + 0.004, z, z + 0.125, 0.012, frame),
    put(at - 0.045, at + 0.045, z + 0.06, z + 0.067, 0.012, frame),
    put(at - 0.055, at + 0.055, z - 0.014, z, 0.024, frame),
    put(at - 0.082, at - 0.048, z, z + 0.125, 0.012, shutter),
    put(at + 0.048, at + 0.082, z, z + 0.125, 0.012, shutter),
  ];
}

/** Monta a casa. O quadro da fumaça não entra aqui: ela é pintada sobre a foto (veja smoke.ts). */
export function houseModel(occupied: boolean): Shape[] {
  const timber = (axis: 0 | 1 | 2) => wood(TIMBER, axis);
  const [front, side] = [Y[1] + 0.002, X[1] + 0.002];
  const shapes: Shape[] = [
    gabledBody(X, Y, WALL, RIDGE, plaster(0xe9d9b4)),
    ...stonework([X[0] - 0.01, X[1] + 0.01], [Y[0] - 0.01, Y[1] + 0.01], [0, px(3.5)], 2, 0.06, 11),
    ...roof({
      x: [X[0] - 0.05, X[1] + 0.05],
      ridge: { y: MIDDLE, z: RIDGE },
      eave: { reach: 0.275, z: RIDGE - ((RIDGE - WALL) * 0.275) / (Y[1] - MIDDLE) },
      rows: 9,
      columns: 15,
      tile: (r) => plain([0xc05a38, 0xb04c30, 0xcc6c42, 0xa54630][Math.floor(r * 4)]!, 0.88 + r * 0.2, 0.3),
      trim: wood(TIMBER, 1, 0.8),
      seed: 5,
    }),
    ...stonework([-0.24, -0.13], [-0.2, -0.09], [px(20), px(36)], 6, 0.05, 23),
    block([-0.252, -0.118], [-0.212, -0.078], [px(35.5), px(37)], plain(0x8f887a)),
    block([-0.215, -0.155], [-0.175, -0.115], [px(37), px(37.3)], plain(0x14110f)),
  ];

  // Vigas: montantes, travessas e as diagonais que firmam os cantos.
  for (const x of [X[0] + 0.015, -0.135, 0.055, X[1] - 0.015]) shapes.push(beam([x, front, 0.08], [x, front, WALL], 0.015, timber(2)));
  shapes.push(beam([X[0], front, WALL - 0.02], [X[1], front, WALL - 0.02], 0.016, timber(0)));
  for (const y of [Y[0] + 0.015, Y[1] - 0.015]) shapes.push(beam([side, y, 0.08], [side, y, WALL], 0.015, timber(2)));
  shapes.push(
    beam([side, Y[0], WALL], [side, Y[1], WALL], 0.016, timber(1)),
    beam([side, MIDDLE, WALL], [side, MIDDLE, RIDGE - 0.03], 0.013, timber(2)),
    beam([side, Y[0] + 0.03, 0.1], [side, Y[0] + 0.12, WALL], 0.011, timber(2)),
    beam([side, Y[1] - 0.03, 0.1], [side, Y[1] - 0.12, WALL], 0.011, timber(2)),
  );
  shapes.push(...window('front', -0.225, px(6.5), occupied), ...window('front', 0.15, px(6.5), occupied));
  shapes.push(...window('side', MIDDLE, px(6.5), occupied));

  // Porta de tábuas, com degrau, e o telhadinho em cima.
  shapes.push(block([-0.1, 0.02], [front - 0.01, front + 0.008], [0, px(11)], wood(TIMBER, 2, 0.7)));
  for (let i = 0; i < 4; i++) {
    shapes.push(block([-0.085 + i * 0.0235, -0.064 + i * 0.0235], [front, front + 0.013], [0, px(10.2)], wood(0x9a6a3c, 2, 0.9 + (i % 2) * 0.2)));
  }
  shapes.push(block([-0.11, 0.03], [front, front + 0.06], [0, 0.022], plain(0xa39c8c)));
  // Caminho de pedras chatas até a rua.
  for (const [x, y, r] of [[-0.05, 0.25, 0.04], [-0.02, 0.33, 0.045], [-0.06, 0.41, 0.042]] as const) {
    shapes.push(rod([x, y, 0], [x, y, 0.012], r, r * 0.9, plain(0xb3a98f, 1, 0.4)));
  }

  // Quintal: arbustos com flor, barril e lenha.
  shapes.push(...foliage([-0.26, 0.25, 0.06], [0.085, 0.07, 0.075], 90, 0.02, 0x4f8a38, 31));
  shapes.push(...foliage([0.2, 0.23, 0.05], [0.07, 0.06, 0.06], 70, 0.019, 0x5b9440, 37));
  const flowers: readonly Vec[] = [[-0.29, 0.31, 0.1], [-0.23, 0.32, 0.09], [-0.25, 0.27, 0.14], [0.19, 0.29, 0.08], [0.23, 0.27, 0.1]];
  for (const [i, at] of flowers.entries()) shapes.push(rod(at, [at[0], at[1] + 0.01, at[2] + 0.006], 0.012, 0.008, plain(i % 2 ? 0xf3e27a : 0xe4574f)));
  shapes.push(
    rod([0.34, 0.08, 0], [0.34, 0.08, 0.06], 0.038, 0.046, wood(0x8c5e34, 2)),
    rod([0.34, 0.08, 0.06], [0.34, 0.08, 0.12], 0.046, 0.038, wood(0x8c5e34, 2)),
    rod([0.34, 0.08, 0.03], [0.34, 0.08, 0.042], 0.0465, 0.0475, plain(0x4a4a4c)),
    rod([0.34, 0.08, 0.085], [0.34, 0.08, 0.097], 0.0475, 0.0465, plain(0x4a4a4c)),
  );
  for (const [y, z] of [[-0.32, 0.025], [-0.27, 0.025], [-0.22, 0.025], [-0.295, 0.068], [-0.245, 0.068]] as const) {
    shapes.push(...log([0.28, y, z], [0.39, y, z], 0.025, 0.9));
  }
  return shapes;
}
