// Modelos das árvores: carvalho, pinheiro, faia, pinheiro fino, bétula e 2 coqueiros. São
// paradas: há árvore em quase toda tela, e assim o mapa pode dormir.

import { noise, rgb, scale, axesAlong, ellipsoid, normalize, randomizer, rod, type Material, type Shape, type Vec } from './raytracer.ts';
import { plain, wood } from './materials.ts';
import { foliage } from './parts.ts';

/** Tronco com raízes e galhos que somem na copa. */
function trunk(height: number, radius: number, material: Material): Shape[] {
  const shapes = [rod([0, 0, 0], [0, 0, height], radius, radius * 0.65, material)];
  for (let i = 0; i < 4; i++) {
    const [c, s] = [Math.cos(i * 1.57 + 0.6), Math.sin(i * 1.57 + 0.6)];
    shapes.push(rod([c * radius * 2.1, s * radius * 2.1, 0], [0, 0, radius * 2.4], radius * 0.35, radius * 0.6, material));
    shapes.push(rod([0, 0, height * 0.72], [c * 0.11, s * 0.11, height * 1.25], radius * 0.45, radius * 0.2, material));
  }
  return shapes;
}

/** Copa de vários tufos: `[x, y, z, raio]` de cada um. */
function crown(tufts: readonly (readonly [number, number, number, number])[], hex: number, seed: number): Shape[] {
  return tufts.flatMap(([x, y, z, r], i) => foliage([x, y, z], [r, r, r * 0.84], Math.round(r * r * 11500), 0.026, hex, seed + i));
}

/** Pinheiro: andares de galhos caídos, menores conforme sobem. */
function pine(height: number, reach: number, hex: number, seed: number): Shape[] {
  const random = randomizer(seed);
  const shapes = [rod([0, 0, 0], [0, 0, height * 0.9], 0.032, 0.008, wood(0x6b4a2e, 2))];
  const levels = Math.round(height * 15);
  for (let level = 0; level < levels; level++) {
    const t = level / (levels - 1);
    const z = 0.17 + (height - 0.2) * t;
    const radius = reach * (1 - t) ** 0.85 + 0.018;
    const count = Math.round(7 + 13 * (1 - t));
    for (let i = 0; i < count; i++) {
      const angle = ((i + random() * 0.6) / count) * Math.PI * 2 + level * 0.7;
      const length = radius * (0.82 + random() * 0.3);
      const out: Vec = normalize([Math.cos(angle), Math.sin(angle), -0.42 + t * 0.5]);
      const center: Vec = [out[0] * length * 0.55, out[1] * length * 0.55, z + out[2] * length * 0.55];
      shapes.push(ellipsoid(center, [0.017 + radius * 0.09, 0.013, length * 0.55], plain(hex, 0.7 + random() * 0.55), axesAlong(out)));
    }
  }
  return shapes;
}

/**
 * Coqueiro: tronco fino e curvo com anéis, folhas compridas em arco e cocos.
 * `lean` é para onde o alto do tronco pende.
 */
function palm(height: number, lean: readonly [number, number], reach: number, hex: number, seed: number): Shape[] {
  const random = randomizer(seed);
  const shapes: Shape[] = [];
  /** O tronco na fração `t` da altura: sai inclinado e se endireita no alto. */
  const stem = (t: number): Vec => [lean[0] * (Math.sin(t * 1.5) - 0.5), lean[1] * (Math.sin(t * 1.5) - 0.5), height * t];
  const rings = 14;
  for (let i = 0; i < rings; i++) {
    const width = 0.034 - 0.014 * (i / rings) + (i === 0 ? 0.012 : 0);
    // Cada gomo começa mais largo do que o anterior termina: é o degrau que vira anel.
    shapes.push(rod(stem(i / rings), stem((i + 1) / rings), width * 0.82, width, wood(0xa08560, 2, i % 2 ? 0.85 : 1.05)));
  }
  const top = stem(1);
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.57 + 0.4;
    shapes.push(ellipsoid([top[0] + Math.cos(angle) * 0.04, top[1] + Math.sin(angle) * 0.04, top[2] - 0.035], [0.027, 0.027, 0.032], plain(0x7a4f28)));
  }

  const fronds = 11;
  for (let i = 0; i < fronds; i++) {
    const angle = ((i + random() * 0.5) / fronds) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const length = reach * (0.88 + random() * 0.24);
    const lift = i % 2 ? 0.3 : 0.14; // umas folhas sobem, outras já caem
    /** A nervura da folha na fração `t`: sobe um pouco e despenca na ponta. */
    const spine = (t: number): Vec => [top[0] + c * length * t, top[1] + s * length * t, top[2] + lift * t - 0.42 * t * t];
    const tint = 0.8 + random() * 0.35;
    const steps = 12;
    for (let k = 0; k < steps; k++) {
      const from = spine(k / steps);
      shapes.push(rod(from, spine((k + 1) / steps), 0.008, 0.006, plain(0x9aa84a, tint)));
      const size = 0.095 * Math.sin(Math.PI * (0.16 + 0.76 * (k / steps))) + 0.012;
      for (const side of [1, -1] as const) {
        const out = normalize([-s * side + c * 0.75, c * side + s * 0.75, -0.5]);
        const center: Vec = [from[0] + out[0] * size * 0.8, from[1] + out[1] * size * 0.8, from[2] + out[2] * size * 0.8];
        shapes.push(ellipsoid(center, [0.014, 0.014, size], plain(hex, tint * (0.85 + random() * 0.3)), axesAlong(out)));
      }
    }
  }
  return shapes;
}

/** Casca de bétula: branca, com riscos escuros deitados. */
const BIRCH_BARK: Material = {
  color: (x, y, z) => scale(rgb(0xe4e0d2), noise(x * 12, y * 12, z * 70) > 0.68 ? 0.25 : 0.95),
};

/** A árvore de cada variante, na ordem usada pelo mapa (treeVariant). */
export const TREE_MODELS: readonly (() => Shape[])[] = [
  () => [
    ...trunk(0.34, 0.042, wood(0x7a5535, 2)),
    ...crown([[0, 0, 0.55, 0.19], [0.12, 0.04, 0.46, 0.13], [-0.1, 0.1, 0.47, 0.13], [-0.05, -0.12, 0.48, 0.13], [0.02, 0.03, 0.69, 0.13]], 0x5a9238, 51),
  ],
  () => pine(1.0, 0.25, 0x3f7a4c, 61),
  () => [
    ...trunk(0.3, 0.036, wood(0x80603f, 2)),
    ...crown([[-0.07, 0.07, 0.48, 0.15], [0.1, -0.06, 0.43, 0.14], [0.05, 0.08, 0.36, 0.1], [-0.02, -0.03, 0.6, 0.12]], 0x76a63f, 71),
  ],
  () => pine(0.84, 0.19, 0x4c8450, 81),
  () => [
    rod([0, 0, 0], [0.02, -0.02, 0.6], 0.026, 0.014, BIRCH_BARK),
    ...crown([[0, 0, 0.62, 0.13], [0.07, -0.02, 0.48, 0.1], [-0.06, 0.06, 0.46, 0.095], [0.01, -0.01, 0.76, 0.09]], 0x8fb84a, 91),
  ],
  () => palm(0.82, [0.2, -0.1], 0.36, 0x6fae3c, 101),
  () => palm(0.66, [-0.12, 0.16], 0.33, 0x86b843, 111),
];
