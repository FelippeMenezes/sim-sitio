// Modelos das árvores: carvalho, pinheiro, faia, pinheiro fino e bétula. São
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
];
