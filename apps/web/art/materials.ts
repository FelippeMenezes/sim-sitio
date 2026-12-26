// Materiais dos modelos: cor de base mais o desgaste que faz madeira parecer
// madeira. Tudo sai de contas com ruído; não há foto nem textura de terceiros.

import { mix, noise, rgb, scale, type Material, type Rgb } from './raytracer.ts';

/** Cor lisa, com manchas leves para não parecer plástico. `rough` é a força das manchas. */
export function plain(hex: number, tint = 1, rough = 0.18): Material {
  const base = scale(rgb(hex), tint);
  return { color: (x, y, z) => scale(base, 1 - rough / 2 + rough * noise(x * 38, y * 38, z * 38)) };
}

/** Madeira com veios ao longo de um eixo do mapa (0 = x, 1 = y, 2 = z). */
export function wood(hex: number, along: 0 | 1 | 2, tint = 1): Material {
  const base = scale(rgb(hex), tint);
  const dark = scale(base, 0.52);
  return {
    color(x, y, z) {
      const stretch = [0, 1, 2].map((axis) => (axis === along ? 6 : 75));
      const grain = noise(x * stretch[0]! + tint * 40, y * stretch[1]!, z * stretch[2]!);
      return mix(dark, base, 0.35 + 0.65 * grain);
    },
  };
}

/** Reboco: claro, com manchas de umidade perto do chão. */
export function plaster(hex: number): Material {
  const base = rgb(hex);
  const damp = mix(base, rgb(0x6f6444), 0.6);
  return {
    color(x, y, z) {
      const stain = Math.max(0, 1 - z * 6) * 0.7 + 0.3 * noise(x * 14, y * 14, z * 14);
      return scale(mix(base, damp, stain * noise(x * 24, y * 24, z * 10)), 0.92 + 0.16 * noise(x * 70, y * 70, z * 70));
    },
  };
}

/** Terra arada: torrões claros e escuros. */
export function soil(hex: number): Material {
  const base = rgb(hex);
  return { color: (x, y, z) => scale(base, 0.55 + 0.4 * noise(x * 30, y * 30, z * 30) + 0.35 * noise(x * 80, y * 80, z * 80)) };
}

/** Metal: reflete o sol. */
export function metal(hex: number): Material {
  const base = rgb(hex);
  return { color: () => base, shine: 0.8 };
}

/** Vidro: aceso, solta luz quente; apagado, fica escuro e brilha um pouco. */
export function glass(lit: boolean): Material {
  const dark: Rgb = [0.03, 0.045, 0.06];
  return lit ? { color: () => rgb(0xf2b84a), glow: [0.5, 0.27, 0.06] } : { color: () => dark, shine: 0.5 };
}
