// Matemática da projeção isométrica (a mesma "câmera" dos city builders dos anos 90).
//
// O mapa é uma grade quadrada comum (x, y). Para desenhar, giramos 45° e
// achatamos pela metade: cada tile vira um losango com o dobro da largura
// em relação à altura (64 × 32).
//
//            (0,0)
//           /     \
//       (0,1)     (1,0)
//           \     /
//            (1,1)

export const TILE_W = 64;
export const TILE_H = 32;
const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;

/** Um ponto em pixels do mapa (antes da câmera). */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** Posição na tela do VÉRTICE DE CIMA do losango do tile (x, y). */
export function tileToScreen(x: number, y: number): { x: number; y: number } {
  return { x: (x - y) * HALF_W, y: (x + y) * HALF_H };
}

/** O inverso: dado um ponto no mundo, em qual tile ele cai. */
export function screenToTile(sx: number, sy: number): { x: number; y: number } {
  const a = sx / HALF_W;
  const b = sy / HALF_H;
  return { x: Math.floor((a + b) / 2), y: Math.floor((b - a) / 2) };
}

/**
 * Os 4 pontos de um losango centrado em (cx, cy), no formato que o PixiJS espera:
 * [x1, y1, x2, y2, ...]. `scale` encolhe o losango (1 = tile inteiro).
 */
export function diamond(cx: number, cy: number, scale = 1): number[] {
  const hw = HALF_W * scale;
  const hh = HALF_H * scale;
  return [cx, cy - hh, cx + hw, cy, cx, cy + hh, cx - hw, cy];
}
