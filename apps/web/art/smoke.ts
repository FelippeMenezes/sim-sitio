// Fumaça do fogão a lenha, que escapa pelas telhas (a casa não tem chaminé), pintada sobre a foto pronta: é transparente e macia, coisa
// que o traçador de raios (só superfícies sólidas) não faz.

import type { Frame, Photo } from './raytracer.ts';

/** Quadros do ciclo. O último emenda no primeiro. */
export const SMOKE_FRAMES = 8;
const PUFFS = 4;

/** Um rolo de fumaça, em pixels do jogo a partir do centro do tile. */
export interface Puff {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

/**
 * Onde está cada rolo no quadro. Em um ciclo, cada um chega ao lugar do
 * seguinte, e por isso o fim emenda no começo. Ao subir, cresce, some aos
 * poucos e vai para a direita, com o vento.
 */
export function smokePuffs(frame: number): Puff[] {
  return Array.from({ length: PUFFS }, (_, i) => {
    const t = (i + (frame % SMOKE_FRAMES) / SMOKE_FRAMES) / PUFFS;
    // Sai da cumeeira: x = -0.2, y = -0.12, a 25 px de altura.
    return { x: -2.6 + 10 * t * t, y: -31 - 10 * t, radius: 1.8 + 2.4 * t, alpha: 0.62 * (1 - t) };
  });
}

/** Pinta a fumaça na foto, com o lado do sol mais claro. */
export function paintSmoke(photo: Photo, frame: Frame, zoom: number, puffs: readonly Puff[]): void {
  for (const { x, y, radius, alpha } of puffs) {
    for (let row = 0; row < photo.height; row++) {
      for (let column = 0; column < photo.width; column++) {
        const dx = (frame.x + (column + 0.5) / zoom - x) / radius;
        const dy = (frame.y + (row + 0.5) / zoom - y) / radius;
        const distance = Math.hypot(dx, dy);
        if (distance >= 1) continue;
        const cover = alpha * Math.min(1, (1 - distance) * 1.8);
        const light = 0.62 - 0.2 * dx - 0.12 * dy;
        const at = (row * photo.width + column) * 4;
        for (let i = 0; i < 4; i++) {
          const ink = i === 3 ? 1 : light * (i === 2 ? 1.04 : 1);
          photo.data[at + i] = photo.data[at + i]! * (1 - cover) + ink * cover;
        }
      }
    }
  }
}
