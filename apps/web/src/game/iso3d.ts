// Peças para desenhar em código com volume (hoje, a estrada): projeção com
// altura e tons de luz. As construções são modelos fotografados (apps/web/art).
//
// Convenção de luz do mapa: o sol vem da esquerda. A face esquerda é clara, a
// direita é escura e a sombra cai para a direita.

import { TILE_H, TILE_W } from './iso';

/**
 * Projeta um ponto do lote na tela. `u` e `v` são os lados do tile (de -0.5 a
 * 0.5, com o centro em 0) e `z` é a altura em pixels. Pensar em "lado, fundo,
 * altura" é bem mais simples que calcular cada vértice na tela.
 */
export function iso(u: number, v: number, z = 0): [number, number] {
  return [((u - v) * TILE_W) / 2, ((u + v) * TILE_H) / 2 - z];
}

/** Junta pontos no formato do PixiJS: [x1, y1, x2, y2, ...]. */
export function poly(...points: [number, number][]): number[] {
  return points.flat();
}

/** Clareia (`factor` > 1) ou escurece (< 1) uma cor, sem estourar o branco. */
export function shade(color: number, factor: number): number {
  const channel = (shift: number) => Math.min(255, Math.round(((color >> shift) & 0xff) * factor)) << shift;
  return channel(16) | channel(8) | channel(0);
}

/** Cor da sombra no chão: verde bem escuro, para não virar um buraco preto na grama. */
export const SHADOW = { color: 0x0c1a08, alpha: 0.32 };
