// Testes das decisões de desenho do terreno: cor do chão, margem da água e tipo de árvore.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE, terrainAt } from '@sim-sitio/shared';
import { TREE_VARIANTS } from './spriteAtlas';
import { distanceToWater, groundColors, shoreSides, treeVariant } from './terrainArt';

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

  it('não alinha o mesmo tipo em fila: a mata não pode parecer plantação', () => {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
      let equal = 0;
      for (let y = 1; y < 41; y++) for (let x = 0; x < 40; x++) if (treeVariant(x, y) === treeVariant(x + dx, y + dy)) equal++;
      // Ao acaso, 1 em cada 5 vizinhos coincide (320 de 1600).
      expect(equal).toBeLessThan(480);
    }
  });
});
