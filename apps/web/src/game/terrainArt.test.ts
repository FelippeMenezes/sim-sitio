// Testes das decisões de desenho do terreno: cor do chão, margem da água e tipo de árvore.

import { describe, expect, it } from 'vitest';
import type { Graphics } from 'pixi.js';
import { MAP_SIZE, terrainAt } from '@sim-sitio/shared';
import {
  TREE_FRAMES,
  TREE_VARIANTS,
  distanceToWater,
  drawTree,
  groundColors,
  shoreSides,
  treeTicksPerFrame,
  treeVariant,
} from './terrainArt';

describe('cor do chão', () => {
  it('muda depois de 5 e depois de 10 tiles da água', () => {
    const [dark, medium, light] = [groundColors(1), groundColors(6), groundColors(11)];
    expect(new Set([dark, medium, light]).size).toBe(3);
    expect(groundColors(5)).toBe(dark);
    expect(groundColors(5.1)).toBe(medium);
    expect(groundColors(10)).toBe(medium);
    expect(groundColors(10.1)).toBe(light);
  });

  it('mede a distância em linha reta até a água mais próxima', () => {
    expect(distanceToWater(9, 13)).toBe(0); // dentro do lago
    // Na linha 0, o rio passa em x = 8, e a outra água está longe.
    expect(terrainAt(8, 0)).toBe('water');
    expect(distanceToWater(3, 0)).toBe(5);
    expect(distanceToWater(2, 0)).toBe(6);
  });
});

describe('shoreSides', () => {
  it('só marca margem em lado que encosta em terra dentro do mapa', () => {
    const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (terrainAt(x, y) !== 'water') continue;
        for (const side of shoreSides(x, y, MAP_SIZE)) {
          const [dx, dy] = neighbors[side]!;
          expect(terrainAt(x + dx, y + dy)).not.toBe('water');
          expect(Math.min(x + dx, y + dy)).toBeGreaterThanOrEqual(0);
          expect(Math.max(x + dx, y + dy)).toBeLessThan(MAP_SIZE);
        }
      }
    }
  });

  it('o meio do lago não tem margem', () => {
    expect(terrainAt(9, 13)).toBe('water');
    expect(shoreSides(9, 13, MAP_SIZE)).toEqual([]);
  });
});

describe('treeVariant', () => {
  it('é sempre a mesma para a mesma posição e usa todas as variantes', () => {
    expect(treeVariant(5, 9)).toBe(treeVariant(5, 9));
    const used = new Set(Array.from({ length: MAP_SIZE }, (_, x) => treeVariant(x, 0)));
    expect(used).toEqual(new Set(Array.from({ length: TREE_VARIANTS }, (_, i) => i)));
  });
});

describe('vento nas árvores', () => {
  /** Anota os comandos de desenho em vez de desenhar, para comparar quadros sem tela. */
  function record(variant: number, frame: number): string[] {
    const calls: string[] = [];
    const g: unknown = new Proxy(
      {},
      {
        get: (_, name) => (...args: unknown[]) => {
          calls.push(`${String(name)} ${JSON.stringify(args)}`);
          return g;
        },
      },
    );
    drawTree(g as Graphics, frame, variant);
    return calls;
  }

  it.each([0, 1, 2])('a árvore %i se mexe, mas a sombra e o pé do tronco ficam no lugar', (variant) => {
    const frames = Array.from({ length: TREE_FRAMES }, (_, frame) => record(variant, frame));
    expect(new Set(frames.map(String)).size).toBeGreaterThan(1);
    // Os 4 primeiros comandos são a sombra e o tronco (forma + preenchimento).
    for (const frame of frames) expect(frame.slice(0, 4)).toEqual(frames[0]!.slice(0, 4));
  });

  it('a copa anda no máximo 1 pixel entre quadros seguidos, inclusive ao recomeçar', () => {
    for (let variant = 0; variant < TREE_VARIANTS; variant++) {
      for (let frame = 0; frame < TREE_FRAMES; frame++) {
        const a = record(variant, frame).join().match(/-?\d+(\.\d+)?/g)!.map(Number);
        const b = record(variant, (frame + 1) % TREE_FRAMES).join().match(/-?\d+(\.\d+)?/g)!.map(Number);
        a.forEach((value, i) => expect(Math.abs(value - b[i]!)).toBeLessThanOrEqual(1 + 1e-9));
      }
    }
  });

  it('o ritmo é de 2 quadros por segundo na máquina boa (8) e na fraca (4)', () => {
    expect(8 / treeTicksPerFrame(8)).toBe(2);
    expect(4 / treeTicksPerFrame(4)).toBe(2);
    expect(treeTicksPerFrame(0)).toBe(1); // "reduzir movimento": relógio desligado, sem divisão por zero
  });
});
