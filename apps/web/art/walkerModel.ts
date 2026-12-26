// Modelo do morador: boneco com pernas e braços que dobram, chapéu e ferramenta
// da profissão na ida, e a produção nas costas na volta.

import type { JobType } from '@sim-sitio/shared';
import { LOOKS, type WalkerCell } from '../src/game/walkerArt.ts';
import { metal, plain, wood } from './materials.ts';
import { beam } from './parts.ts';
import { axesAlong, ellipsoid, rod, type Material, type Shape, type Vec } from './raytracer.ts';

/** O boneco é pensado em metros; cada metro vale isto no mapa. */
const METER = 0.205;
/** Meio passo, em metros. Combina com STRIDES_PER_TILE (walkers.ts): 4 passadas por tile. */
const HALF_STEP = 0.0625 / METER;

/** Monta um morador numa direção, num passo da caminhada, com ou sem a produção. */
export function walkerModel({ direction, step, returning }: WalkerCell, look: number, job: JobType): Shape[] {
  const { shirt, pants, hair, skin, dress } = LOOKS[look]!;
  const [fx, fy] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[direction]!;
  // O corpo sobe um pouco quando as pernas se cruzam: é o que dá peso ao andar.
  const bob = step % 2 ? 0.04 : 0;
  /** Ponto do corpo em metros: à frente, à esquerda e para cima. */
  const at = (forward: number, left: number, up: number): Vec => [
    (fx * forward - fy * left) * METER,
    (fy * forward + fx * left) * METER,
    up * METER,
  ];
  const limb = (a: Vec, b: Vec, r0: number, r1: number, material: Material) => rod(a, b, r0 * METER, r1 * METER, material);
  /** Elipsoide virado com o corpo: raios para a frente, para o lado e para cima. */
  const lump = (center: Vec, forward: number, left: number, up: number, material: Material) =>
    ellipsoid(center, [forward * METER, left * METER, up * METER], material, [[fx, fy, 0], [-fy, fx, 0], [0, 0, 1]]);

  const cloth = plain(shirt);
  const flesh = plain(skin, 1, 0.05);
  const boot = plain(0x3b2a1e);
  const shapes: Shape[] = [];

  // Pernas. Passo 0: a esquerda na frente; 2: a direita; 1 e 3: uma apoia e a outra passa.
  for (const side of [1, -1] as const) {
    const swing = step === 0 ? side : step === 2 ? -side : 0;
    const passing = (step === 1 && side === -1) || (step === 3 && side === 1);
    const hip = at(0, side * 0.12, 0.86 + bob);
    const foot = at(swing * HALF_STEP, side * 0.12, passing ? 0.24 : swing < 0 ? 0.12 : 0.07);
    const knee = at(passing ? 0.24 : swing * HALF_STEP * 0.5 + 0.05, side * 0.12, passing ? 0.55 : 0.47);
    if (dress) {
      // Só a canela: a coxa fica escondida, e modelá-la furaria a saia.
      shapes.push(limb(at(swing * HALF_STEP * 0.55, side * 0.12, 0.42), foot, 0.09, 0.075, flesh));
    } else {
      const fabric = plain(pants);
      shapes.push(limb(hip, knee, 0.13, 0.1, fabric), limb(knee, foot, 0.1, 0.08, fabric));
    }
    shapes.push(lump(at(swing * HALF_STEP + 0.05, side * 0.12, passing ? 0.21 : 0.08), 0.17, 0.095, 0.09, boot));
  }

  const up = (z: number) => z + bob;
  shapes.push(lump(at(0, 0, up(1.14)), 0.18, 0.25, 0.36, cloth));
  if (dress) shapes.push(limb(at(0, 0, up(1.1)), at(0, 0, up(0.36)), 0.17, 0.33, plain(pants)), lump(at(0.03, 0, up(0.98)), 0.2, 0.2, 0.06, plain(0xe9e1cd)));
  else shapes.push(limb(at(0, 0, up(0.84)), at(0, 0, up(0.92)), 0.21, 0.21, plain(0x4a3020)));

  // Braço livre, ao contrário das pernas; o outro segura a carga no ombro.
  const reach = step === 0 ? -0.24 : step === 2 ? 0.24 : 0;
  const elbow = at(reach * 0.35 - 0.03, 0.31, up(1.12));
  const hand = at(reach + 0.04, 0.31, up(0.9));
  shapes.push(limb(at(0, 0.24, up(1.38)), elbow, 0.09, 0.075, cloth), limb(elbow, hand, 0.07, 0.055, flesh), lump(hand, 0.07, 0.06, 0.07, flesh));
  const grip = at(0.24, -0.25, up(1.22));
  shapes.push(limb(at(0, -0.24, up(1.38)), at(0.06, -0.33, up(1.1)), 0.09, 0.075, cloth), limb(at(0.06, -0.33, up(1.1)), grip, 0.07, 0.055, flesh));
  shapes.push(lump(grip, 0.07, 0.07, 0.07, flesh));

  // Cabeça um pouco maior que a real: a esta distância, é o que faz ler "pessoa".
  shapes.push(lump(at(0.03, 0, up(1.64)), 0.17, 0.16, 0.19, flesh), lump(at(-0.035, 0, up(1.68)), 0.175, 0.178, 0.19, plain(hair)));
  if (dress) shapes.push(lump(at(-0.16, 0, up(1.52)), 0.09, 0.13, 0.2, plain(hair)));
  if (job === 'farm') {
    const straw = plain(0xe8c874);
    shapes.push(limb(at(0, 0, up(1.75)), at(0, 0, up(1.785)), 0.36, 0.34, straw), limb(at(0, 0, up(1.78)), at(0, 0, up(1.98)), 0.19, 0.14, straw));
    shapes.push(limb(at(0, 0, up(1.785)), at(0, 0, up(1.83)), 0.196, 0.19, plain(0x9c3b2b)));
  } else {
    shapes.push(lump(at(-0.01, 0, up(1.79)), 0.19, 0.19, 0.14, plain(0x4d6b3c)), limb(at(0, 0, up(1.71)), at(0, 0, up(1.77)), 0.195, 0.195, plain(0x35502b)));
  }

  return [...shapes, ...load(job, returning, at, up)];
}

/** O que leva no ombro: a ferramenta na ida; o feixe de trigo ou a tora na volta. */
function load(job: JobType, returning: boolean, at: (f: number, l: number, u: number) => Vec, up: (z: number) => number): Shape[] {
  const S = -0.27;
  if (!returning) {
    const handle = wood(0x9a6b3c, 2);
    const steel = metal(0xc4ccd2);
    const shapes = [rod(at(0.32, S, up(1.12)), at(-0.42, S, up(1.95)), 0.035 * METER, 0.03 * METER, handle)];
    if (job === 'farm') {
      shapes.push(rod(at(-0.42, S - 0.14, up(1.95)), at(-0.42, S + 0.14, up(1.95)), 0.03 * METER, 0.03 * METER, steel));
      for (const l of [-0.14, 0, 0.14]) shapes.push(rod(at(-0.42, S + l, up(1.95)), at(-0.56, S + l, up(2.11)), 0.028 * METER, 0.015 * METER, steel));
    } else {
      shapes.push(beam(at(-0.44, S, up(1.99)), at(-0.28, S, up(2.14)), 0.075 * METER, steel));
    }
    return shapes;
  }
  if (job === 'farm') {
    const shapes: Shape[] = [];
    for (let i = 0; i < 22; i++) {
      const [a, r] = [i * 2.4, 0.045 * Math.sqrt(i)];
      const [f, l] = [Math.cos(a) * r, Math.sin(a) * r];
      const straw = plain(0xd9b04a, 0.8 + (i % 5) * 0.1);
      const top = at(-0.36 + f * 1.3, l * 1.5, up(1.72 + (i % 3) * 0.05));
      shapes.push(rod(at(-0.34 + f, l, up(0.85)), top, 0.035 * METER, 0.03 * METER, straw));
      shapes.push(ellipsoid(top, [0.045 * METER, 0.045 * METER, 0.12 * METER], plain(0xf0cc66, 0.85 + (i % 4) * 0.1), axesAlong([0, 0, 1])));
    }
    shapes.push(rod(at(-0.34, 0, up(1.18)), at(-0.34, 0, up(1.26)), 0.24 * METER, 0.24 * METER, plain(0x8a4b2a)));
    return shapes;
  }
  const [from, to] = [at(0.6, S, up(1.52)), at(-0.62, S, up(1.62))];
  const [tipA, tipB] = [at(0.615, S, up(1.519)), at(-0.635, S, up(1.621))];
  return [rod(from, to, 0.125 * METER, 0.12 * METER, plain(0x7a5331, 1, 0.6)), rod(tipA, tipB, 0.1 * METER, 0.095 * METER, plain(0xe0b980))];
}
