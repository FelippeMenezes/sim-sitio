// Modelo da casa: moradia popular do interior do Brasil nos anos 1700. Baixa e
// comprida, de taipa caiada com barrado azul, janela de madeira (vidro era luxo)
// e telha de barro capa e canal. Vazia, está toda fechada. Com morador, as
// janelas abrem, a luz acende e a fumaça do fogão a lenha escapa pelas telhas.

import { glass, plain, plaster, soil, wood } from './materials.ts';
import { barrelRoof, beam, gabledBody, log, px } from './parts.ts';
import { block, ellipsoid, normalize, randomizer, rod, type Shape, type Vec } from './raytracer.ts';

const X = [-0.37, 0.27] as const;
const Y = [-0.36, 0.12] as const;
const WALL = px(14.5);
const RIDGE = px(24);
const MIDDLE = (Y[0] + Y[1]) / 2;
/** O azul das portas, janelas e barrado, comum nas casas caiadas. */
const BLUE = 0x2f64a3;
const TIMBER = 0x5b3b22;

/** Janela de madeira na parede da frente (`y`) ou na lateral (`x`): folhas abertas com luz dentro, ou fechadas. */
function window(wall: 'front' | 'side', at: number, z: number, open: boolean): Shape[] {
  const height = 0.135;
  /** Bloco de `a0` a `a1` ao longo da parede, saindo `out` dela. */
  const put = (a0: number, a1: number, z0: number, z1: number, out: number, material: Parameters<typeof block>[3]) =>
    wall === 'front' ? block([a0, a1], [Y[1] - 0.01, Y[1] + out], [z0, z1], material) : block([X[1] - 0.01, X[1] + out], [a0, a1], [z0, z1], material);
  const shapes = [put(at - 0.055, at + 0.055, z - 0.012, z + height + 0.012, 0.008, wood(BLUE, 2))];
  if (open) {
    shapes.push(put(at - 0.04, at + 0.04, z, z + height, 0.011, glass(true)));
    for (const side of [-1, 1]) {
      const [a, b] = [at + side * 0.057, at + side * 0.1];
      shapes.push(put(Math.min(a, b), Math.max(a, b), z, z + height, 0.014, wood(BLUE, 2, 1.15)));
    }
  } else {
    shapes.push(put(at - 0.041, at - 0.002, z, z + height, 0.013, wood(BLUE, 2, 1.2)));
    shapes.push(put(at + 0.002, at + 0.041, z, z + height, 0.013, wood(BLUE, 2, 1.2)));
  }
  return shapes;
}

/** Bananeira: tronco verde e folhas largas que caem em arco. */
function bananaTree([x, y]: readonly [number, number], height: number, seed: number): Shape[] {
  const random = randomizer(seed);
  const shapes: Shape[] = [rod([x, y, 0], [x, y, height], 0.022, 0.014, plain(0x8a9a4c))];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + random() * 0.5;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const tint = 0.8 + random() * 0.4;
    /** A nervura da folha: sobe e depois cai. */
    const spine = (t: number): Vec => [x + c * 0.17 * t, y + s * 0.17 * t, height + 0.17 * t - 0.2 * t * t];
    for (let k = 0; k < 4; k++) {
      const [a, b] = [spine(k / 4), spine((k + 1) / 4)];
      const along = normalize([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const across: Vec = [-s, c, 0];
      const up: Vec = [along[1] * across[2] - along[2] * across[1], along[2] * across[0] - along[0] * across[2], along[0] * across[1] - along[1] * across[0]];
      const middle: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      shapes.push(ellipsoid(middle, [0.034 - Math.abs(k - 1.5) * 0.007, 0.005, 0.034], plain(0x5f9c3a, tint), [across, up, along]));
    }
  }
  return shapes;
}

/** Monta a casa. O quadro da fumaça não entra aqui: ela é pintada sobre a foto (veja smoke.ts). */
export function houseModel(occupied: boolean): Shape[] {
  const [front, side] = [Y[1] + 0.002, X[1] + 0.002];
  const shapes: Shape[] = [
    gabledBody(X, Y, WALL, RIDGE, plaster(0xf4efe2)),
    // O barrado azul esconde o barro que a chuva respinga na cal.
    block([X[0] - 0.004, X[1] + 0.004], [Y[0] - 0.004, Y[1] + 0.004], [0, px(3.2)], plain(BLUE, 1.05, 0.3)),
    ...barrelRoof({
      x: [X[0] - 0.05, X[1] + 0.055],
      ridge: { y: MIDDLE, z: RIDGE },
      eave: { reach: 0.31, z: RIDGE - ((RIDGE - WALL) * 0.31) / (Y[1] - MIDDLE) },
      rows: 6,
      columns: 16,
      tile: (r) => plain([0xb8603c, 0xa95434, 0xc6714a, 0x96492f][Math.floor(r * 4)]!, 0.88 + r * 0.22, 0.4),
      trim: plain(0x6b3423),
      seed: 5,
    }),
  ];
  // Pontas dos caibros sob o beiral.
  for (let x = X[0] + 0.03; x < X[1]; x += 0.09) shapes.push(beam([x, front - 0.01, WALL - 0.012], [x, front + 0.05, WALL - 0.035], 0.008, wood(TIMBER, 1)));

  shapes.push(...window('front', -0.24, px(5.2), occupied), ...window('front', 0.15, px(5.2), occupied));
  shapes.push(...window('side', MIDDLE + 0.06, px(5.2), occupied));

  // Porta azul de tábuas, com batente e soleira de pedra.
  shapes.push(block([-0.115, 0.025], [front - 0.01, front + 0.008], [0, px(11.4)], wood(BLUE, 2, 0.8)));
  for (let i = 0; i < 4; i++) {
    shapes.push(block([-0.098 + i * 0.0268, -0.073 + i * 0.0268], [front, front + 0.013], [0, px(10.6)], wood(BLUE, 2, 1.05 + (i % 2) * 0.2)));
  }
  shapes.push(block([-0.125, 0.035], [front, front + 0.055], [0, 0.018], plain(0xa39c8c)));

  // Onde o reboco caiu, aparece o pau a pique: barro com a trama de varas.
  for (const [y, z, width, height] of [[-0.31, 6.2, 0.045, 0.05], [-0.265, 7.4, 0.04, 0.035], [-0.27, 5, 0.03, 0.03], [-0.33, 8, 0.022, 0.03]] as const) {
    shapes.push(ellipsoid([side - 0.004, y, px(z)], [0.007, width, height], soil(0xc08a58)));
  }
  for (const y of [-0.325, -0.295, -0.265]) shapes.push(rod([side + 0.002, y, px(5)], [side + 0.002, y, px(7.4)], 0.003, 0.003, wood(0x7c5836, 2)));

  // Terreiro: banco na frente, pote de barro, pilão, lenha e as bananeiras.
  shapes.push(block([0.08, 0.24], [0.19, 0.235], [0.045, 0.058], wood(0x8c5e34, 0)));
  for (const x of [0.1, 0.22]) shapes.push(block([x - 0.008, x + 0.008], [0.197, 0.228], [0, 0.045], wood(0x6e4c2c, 2)));
  shapes.push(
    ellipsoid([-0.19, 0.2, 0.038], [0.036, 0.036, 0.04], plain(0xb5633b)),
    rod([-0.19, 0.2, 0.07], [-0.19, 0.2, 0.092], 0.017, 0.022, plain(0xa85a35)),
    rod([0.345, 0.1, 0], [0.345, 0.1, 0.05], 0.03, 0.02, wood(0x8c5e34, 2)),
    rod([0.345, 0.1, 0.05], [0.345, 0.1, 0.1], 0.02, 0.036, wood(0x8c5e34, 2)),
    rod([0.345, 0.1, 0.08], [0.365, 0.075, 0.2], 0.009, 0.011, wood(0xa9794a, 2)),
  );
  for (const [y, z] of [[-0.32, 0.025], [-0.27, 0.025], [-0.22, 0.025], [-0.295, 0.068], [-0.245, 0.068]] as const) {
    shapes.push(...log([0.3, y, z], [0.4, y, z], 0.025, 0.9));
  }
  shapes.push(...bananaTree([-0.36, 0.27], 0.27, 31), ...bananaTree([-0.27, 0.33], 0.18, 37));
  return shapes;
}
