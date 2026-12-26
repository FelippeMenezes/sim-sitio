// Modelo do morador: boneco com pernas e braços que dobram, chapéu e ferramenta
// da profissão na ida, e a produção nas costas na volta. Tem também as poses de
// quem está parado em casa e de quem o jogador pegou com a mão.

import type { JobType } from '@sim-sitio/shared';
import { HANGING, LOOKS, STANDING, type Outfit, type WalkerCell } from '../src/game/walkerArt.ts';
import { metal, plain, wood } from './materials.ts';
import { beam } from './parts.ts';
import { axesAlong, ellipsoid, normalize, rod, type Material, type Shape, type Vec } from './raytracer.ts';

/** O boneco é pensado em metros; cada metro vale isto no mapa. */
const METER = 0.205;
/** Meio passo, em metros. Combina com STRIDES_PER_TILE (walkers.ts): 4 passadas por tile. */
const HALF_STEP = 0.0625 / METER;

/** Um ponto do corpo em metros: à frente, à esquerda e para cima. */
type Joint = readonly [number, number, number];
type Place = (forward: number, left: number, up: number) => Vec;

/** A posição de pernas e braços. O 1º de cada par é o lado esquerdo. */
interface Stance {
  /** Quanto o corpo sobe. */
  bob: number;
  /** `sole` é a altura da bota, que nem sempre acompanha o tornozelo. */
  legs: readonly { knee: Joint; foot: Joint; sole: number }[];
  arms: readonly { elbow: Joint; hand: Joint }[];
}

/** Converte pontos do corpo em pontos do mapa, conforme a direção em que a pessoa olha. */
function placeFor(direction: number): Place {
  const [fx, fy] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[direction]!;
  return (f, l, u) => [(fx * f - fy * l) * METER, (fy * f + fx * l) * METER, u * METER];
}

/** Monta um morador numa direção, num passo da caminhada, com ou sem a produção. */
export function walkerModel({ direction, step, returning }: WalkerCell, look: number, job: JobType): Shape[] {
  // Passo 0: a perna esquerda na frente; 2: a direita; 1 e 3: uma apoia e a outra passa.
  const legs = ([1, -1] as const).map((side) => {
    const swing = step === 0 ? side : step === 2 ? -side : 0;
    const passing = (step === 1 && side === -1) || (step === 3 && side === 1);
    return {
      knee: [passing ? 0.24 : swing * HALF_STEP * 0.5 + 0.05, side * 0.12, passing ? 0.55 : 0.47] as const,
      foot: [swing * HALF_STEP, side * 0.12, passing ? 0.24 : swing < 0 ? 0.12 : 0.07] as const,
      sole: passing ? 0.21 : 0.08,
    };
  });
  // Um braço balança ao contrário das pernas; o outro segura a carga no ombro.
  const reach = step === 0 ? -0.24 : step === 2 ? 0.24 : 0;
  // O corpo sobe um pouco quando as pernas se cruzam: é o que dá peso ao andar.
  const bob = step % 2 ? 0.04 : 0;
  const arms = [
    { elbow: [reach * 0.35 - 0.03, 0.31, 1.12], hand: [reach + 0.04, 0.31, 0.9] },
    { elbow: [0.06, -0.33, 1.1], hand: [0.24, -0.25, 1.22] },
  ] as const;
  const at = placeFor(direction);
  return [...body(look, job, direction, { bob, legs, arms }), ...load(job, returning, at, (z) => z + bob)];
}

/** Monta um morador fora da caminhada, de frente para quem olha: de pé ou pendurado. */
export function posedModel(look: number, outfit: Outfit, pose: number): Shape[] {
  if (pose === STANDING) {
    const sides = [1, -1] as const;
    return body(look, outfit, 1, {
      bob: 0,
      legs: sides.map((side) => ({ knee: [0.02, side * 0.13, 0.47], foot: [0, side * 0.14, 0.07], sole: 0.08 })),
      arms: sides.map((side) => ({ elbow: [-0.02, side * 0.33, 1.12], hand: [0.05, side * 0.32, 0.88] })),
    });
  }
  // Pendurado: esperneia. O 2º quadro é o espelho do 1º.
  const m = pose === HANGING[0] ? 1 : -1;
  const kick: Stance['legs'] = [
    { knee: [0.26, 0.17, 0.56], foot: [0.12, 0.22, 0.22], sole: 0.19 },
    { knee: [-0.02, -0.16, 0.46], foot: [-0.26, -0.2, 0.2], sole: 0.18 },
  ];
  const wave: Stance['arms'] = [
    { elbow: [0.04, 0.46, 1.5], hand: [0.06, 0.52, 1.82] },
    { elbow: [0.04, -0.48, 1.36], hand: [0.1, -0.7, 1.5] },
  ];
  const flip = ([f, l, u]: Joint): Joint => [f, l * m, u];
  const legs = kick.map(({ knee, foot, sole }) => ({ knee: flip(knee), foot: flip(foot), sole }));
  const arms = wave.map(({ elbow, hand }) => ({ elbow: flip(elbow), hand: flip(hand) }));
  // O lado esquerdo vem sempre primeiro.
  return body(look, outfit, 1, { bob: 0, legs: m > 0 ? legs : legs.reverse(), arms: m > 0 ? arms : arms.reverse() });
}

/** O corpo: pernas, tronco, braços, cabeça e o chapéu da profissão. */
function body(look: number, outfit: Outfit, direction: number, { bob, legs, arms }: Stance): Shape[] {
  const { shirt, pants, hair, skin, dress } = LOOKS[look]!;
  const at = placeFor(direction);
  const [front, left] = [normalize(at(1, 0, 0)), normalize(at(0, 1, 0))];
  const limb = (a: Vec, b: Vec, r0: number, r1: number, material: Material) => rod(a, b, r0 * METER, r1 * METER, material);
  /** Elipsoide virado com o corpo: raios para a frente, para o lado e para cima. */
  const lump = (center: Vec, f: number, l: number, u: number, material: Material) =>
    ellipsoid(center, [f * METER, l * METER, u * METER], material, [front, left, [0, 0, 1]]);

  const cloth = plain(shirt);
  const flesh = plain(skin, 1, 0.05);
  const boot = plain(0x3b2a1e);
  const shapes: Shape[] = [];

  legs.forEach(({ knee, foot, sole }, i) => {
    const side = i === 0 ? 1 : -1;
    if (dress) {
      // Só a canela: a coxa fica escondida, e modelá-la furaria a saia.
      shapes.push(limb(at(foot[0] * 0.55, side * 0.12, 0.42), at(...foot), 0.09, 0.075, flesh));
    } else {
      const fabric = plain(pants);
      shapes.push(limb(at(0, side * 0.12, 0.86 + bob), at(...knee), 0.13, 0.1, fabric), limb(at(...knee), at(...foot), 0.1, 0.08, fabric));
    }
    shapes.push(lump(at(foot[0] + 0.05, foot[1], sole), 0.17, 0.095, 0.09, boot));
  });

  const up = (z: number) => z + bob;
  shapes.push(lump(at(0, 0, up(1.14)), 0.18, 0.25, 0.36, cloth));
  if (dress) shapes.push(limb(at(0, 0, up(1.1)), at(0, 0, up(0.36)), 0.17, 0.33, plain(pants)), lump(at(0.03, 0, up(0.98)), 0.2, 0.2, 0.06, plain(0xe9e1cd)));
  else shapes.push(limb(at(0, 0, up(0.84)), at(0, 0, up(0.92)), 0.21, 0.21, plain(0x4a3020)));

  arms.forEach(({ elbow, hand }, i) => {
    const [e, h] = [at(elbow[0], elbow[1], up(elbow[2])), at(hand[0], hand[1], up(hand[2]))];
    shapes.push(limb(at(0, i === 0 ? 0.24 : -0.24, up(1.38)), e, 0.09, 0.075, cloth), limb(e, h, 0.07, 0.055, flesh), lump(h, 0.07, 0.065, 0.07, flesh));
  });

  // Cabeça um pouco maior que a real: a esta distância, é o que faz ler "pessoa".
  shapes.push(lump(at(0.03, 0, up(1.64)), 0.17, 0.16, 0.19, flesh), lump(at(-0.035, 0, up(1.68)), 0.175, 0.178, 0.19, plain(hair)));
  if (dress) shapes.push(lump(at(-0.16, 0, up(1.52)), 0.09, 0.13, 0.2, plain(hair)));
  if (outfit === 'farm') {
    const straw = plain(0xe8c874);
    shapes.push(limb(at(0, 0, up(1.75)), at(0, 0, up(1.785)), 0.36, 0.34, straw), limb(at(0, 0, up(1.78)), at(0, 0, up(1.98)), 0.19, 0.14, straw));
    shapes.push(limb(at(0, 0, up(1.785)), at(0, 0, up(1.83)), 0.196, 0.19, plain(0x9c3b2b)));
  } else if (outfit === 'lumberMill') {
    shapes.push(lump(at(-0.01, 0, up(1.79)), 0.19, 0.19, 0.14, plain(0x4d6b3c)), limb(at(0, 0, up(1.71)), at(0, 0, up(1.77)), 0.195, 0.195, plain(0x35502b)));
  }
  return shapes;
}

/** O que leva no ombro: a ferramenta na ida; o feixe de trigo ou a tora na volta. */
function load(job: JobType, returning: boolean, at: Place, up: (z: number) => number): Shape[] {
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
