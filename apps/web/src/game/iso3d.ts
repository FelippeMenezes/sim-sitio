// Peças para montar construções com volume: projeção com altura, caixas e
// tons de luz. É o "3D de maquete": as formas são calculadas em três
// dimensões, mas viram uma imagem pronta, que custa pouco para mostrar.
//
// Convenção de luz do mapa: o sol vem da esquerda. A face esquerda é clara, a
// direita é escura e a sombra cai para a direita.

import type { Graphics } from 'pixi.js';
import { TILE_H, TILE_W } from './iso';

type Range = readonly [number, number];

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

/** Uma caixa: topo e as duas faces visíveis. `right` é a face na sombra. */
export function drawBox(
  g: Graphics,
  [u0, u1]: Range,
  [v0, v1]: Range,
  [z0, z1]: Range,
  top: number,
  left: number,
  right = left,
): void {
  g.poly(poly(iso(u0, v1, z1), iso(u1, v1, z1), iso(u1, v1, z0), iso(u0, v1, z0))).fill(left);
  g.poly(poly(iso(u1, v1, z1), iso(u1, v0, z1), iso(u1, v0, z0), iso(u1, v1, z0))).fill(right);
  g.poly(poly(iso(u0, v0, z1), iso(u1, v0, z1), iso(u1, v1, z1), iso(u0, v1, z1))).fill(top);
}

/** Cor da sombra no chão: verde bem escuro, para não virar um buraco preto na grama. */
export const SHADOW = { color: 0x0c1a08, alpha: 0.32 };

/** Sombra que um prédio de base retangular faz no chão, caindo para a direita. */
export function drawCastShadow(g: Graphics, [u0, u1]: Range, [v0, v1]: Range): void {
  // A sombra não passa do tile: por cima do vizinho, ela seria coberta por ele.
  const right = Math.min(0.48, u1 + 0.2);
  const back = Math.max(-0.48, v0 - 0.14);
  g.poly(poly(iso(u0, v1), iso(u1, v1), iso(right, v1 - 0.16), iso(right, back), iso(u0 + 0.2, back), iso(u0, v0))).fill(SHADOW);
}

/** Medidas de um telhado de duas águas, com a cumeeira no sentido de `u`. */
export interface RoofShape {
  u: Range;
  /** Cumeeira: posição e altura. */
  ridge: { v: number; z: number };
  /** Beiral da frente: posição e altura. */
  eave: { v: number; z: number };
  /** Até onde o telhado vai atrás. */
  backV: number;
  rows: number;
  columns: number;
  color: number;
}

/**
 * Telhado peça por peça (telha ou tabuinha): cada fiada é mais clara perto da
 * cumeeira, onde bate o sol. Só a água da frente aparece; a de trás fica
 * escondida pela cumeeira.
 */
export function drawRoof(g: Graphics, { u: [u0, u1], ridge, eave, backV, rows, columns, color }: RoofShape): void {
  /** Ponto da água do telhado: `t` vai de 0 (cumeeira) a 1 (beiral). */
  const at = (u: number, t: number) => iso(u, ridge.v + (eave.v - ridge.v) * t, ridge.z + (eave.z - ridge.z) * t);
  const strip = (from: number, to: number, t0: number, t1: number) =>
    poly(at(from, t0), at(to, t0), at(to, t1), at(from, t1));

  g.poly(strip(u0, u1, 0, 1)).fill(color);
  const width = (u1 - u0) / columns;
  for (let row = 0; row < rows; row++) {
    const light = 1.18 - row * 0.05;
    for (let column = 0; column < columns; column++) {
      // Variação fixa por peça (não aleatória): o prédio é sempre igual.
      const grain = 0.9 + ((row * 5 + column * 3) % 4) * 0.06;
      const from = u0 + column * width;
      g.poly(strip(from, from + width, row / rows, (row + 1) / rows)).fill(shade(color, light * grain));
    }
    // A sombra que cada fiada faz na de baixo.
    g.poly(strip(u0, u1, (row + 0.72) / rows, (row + 1) / rows)).fill({ color: shade(color, 0.3), alpha: 0.35 });
  }

  // Cumeeira e as tábuas que fecham o telhado na lateral, em cima do vão.
  g.moveTo(...at(u0, 0)).lineTo(...at(u1, 0)).stroke({ width: 2, color: shade(color, 1.3) });
  const slope = (ridge.v - backV) / (eave.v - ridge.v);
  const back = iso(u1, backV, ridge.z + (eave.z - ridge.z) * slope);
  g.moveTo(...at(u1, 1)).lineTo(...at(u1, 0)).lineTo(...back).stroke({ width: 2, color: shade(color, 0.5) });
}
