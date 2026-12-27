// Testes das decisões de desenho do terreno: cor do chão, margem da água e tipo de árvore.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE, terrainAt, treeKindAt, type TreeKind } from '@sim-sitio/shared';
import { TREE_VARIANTS } from './spriteAtlas';
import { distanceToWater, greenAt, groundColors, isBeach, shoreSides, treeVariant } from './terrainArt';

describe('cor do chão', () => {
  it('muda depois de 5 e depois de 13 tiles da água', () => {
    const [dark, medium, light] = [greenAt(1), greenAt(6), greenAt(14)];
    expect(new Set([dark, medium, light]).size).toBe(3);
    expect(greenAt(5)).toBe(dark);
    expect(greenAt(5.1)).toBe(medium);
    expect(greenAt(13)).toBe(medium);
    expect(greenAt(13.1)).toBe(light);
  });

  it('mede a distância em linha reta até a água mais próxima', () => {
    expect(distanceToWater(12, 37)).toBe(0); // dentro do lago
    // Na linha 37, o lago termina em x = 15, e a outra água está longe.
    expect(terrainAt(15, 37)).toBe('water');
    expect(distanceToWater(20, 37)).toBe(5);
    expect(distanceToWater(21, 37)).toBe(6);
  });
});

describe('praia', () => {
  it('toda terra que encosta no mar é areia, e a areia nunca está na água', () => {
    // Percorre o mar a partir da quina de cima.
    const pending = [{ x: 0, y: 0 }];
    const sea = new Set(['0,0']);
    for (let at = pending.pop(); at; at = pending.pop()) {
      expect(isBeach(at.x, at.y)).toBe(false);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = { x: at.x + dx, y: at.y + dy };
        const key = `${next.x},${next.y}`;
        if (next.x < 0 || next.y < 0 || sea.has(key)) continue;
        if (terrainAt(next.x, next.y) !== 'water') {
          expect(isBeach(next.x, next.y)).toBe(true);
          continue;
        }
        sea.add(key);
        pending.push(next);
      }
    }
    expect(sea.size).toBeGreaterThan(1);
  });

  it('em volta da praia a terra é marrom em 2 tons, até 5 e até 13 tiles; mais perto de outra água, é verde', () => {
    const beach: { x: number; y: number }[] = [];
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (isBeach(x, y)) beach.push({ x, y });
    const near = new Set();
    const far = new Set();
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (terrainAt(x, y) === 'water' || isBeach(x, y)) continue;
        const toBeach = Math.sqrt(Math.min(...beach.map((b) => (b.x - x) ** 2 + (b.y - y) ** 2)));
        const colors = groundColors(x, y);
        if (toBeach > 13 || toBeach > distanceToWater(x, y)) expect(colors).toBe(greenAt(distanceToWater(x, y)));
        else (toBeach <= 5 ? near : far).add(colors);
      }
    }
    // Um tom por faixa, diferentes entre si, da areia clara e dos verdes.
    expect([near.size, far.size]).toEqual([1, 1]);
    expect(new Set([...near, ...far, groundColors(beach[0]!.x, beach[0]!.y), greenAt(1), greenAt(6), greenAt(14)]).size).toBe(6);
  });

  it('rio e lago não têm praia: a grama vai até a água', () => {
    expect(isBeach(16, 37)).toBe(false); // colado no lago
    expect(groundColors(16, 37)).toBe(greenAt(1));
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 25; x < MAP_SIZE; x++) expect(isBeach(x, y)).toBe(false);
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
    expect(terrainAt(12, 37)).toBe('water');
    expect(shoreSides(12, 37, MAP_SIZE)).toEqual([]);
  });
});

describe('treeVariant', () => {
  it('é sempre a mesma na mesma posição, e as espécies não compartilham desenho', () => {
    expect(treeVariant(5, 9, 'pine')).toBe(treeVariant(5, 9, 'pine'));
    const used = (kind: TreeKind) => [...new Set(Array.from({ length: MAP_SIZE }, (_, x) => treeVariant(x, 0, kind)))].sort();
    expect(used('pine')).toEqual([1, 3]);
    expect(used('palm')).toEqual([5, 6]);
    expect(used('other')).toEqual([0, 2, 4]);
    expect(used('pine').length + used('palm').length + used('other').length).toBe(TREE_VARIANTS);
  });

  it.each([['pine', 2], ['palm', 2], ['other', 3]] as const)('não alinha o mesmo desenho em fila (%s)', (kind, count) => {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
      let equal = 0;
      for (let y = 1; y < 41; y++) {
        for (let x = 0; x < 40; x++) if (treeVariant(x, y, kind) === treeVariant(x + dx, y + dy, kind)) equal++;
      }
      // Ao acaso, 1 em cada `count` vizinhos coincide. A folga é de 20%.
      expect(equal).toBeLessThan((1600 / count) * 1.2);
    }
  });
});

describe('onde cada árvore cresce', () => {
  it('pinheiro só no verde-escuro, e só coqueiro na areia e no marrom perto do mar', () => {
    const beach: { x: number; y: number }[] = [];
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (isBeach(x, y)) beach.push({ x, y });
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const kind = treeKindAt(x, y);
        if (kind === 'pine') expect(groundColors(x, y)).toBe(greenAt(1));
        // 25 = 5 tiles ao quadrado: a areia e o 1º tom de marrom.
        if (kind === 'other') expect(beach.some((b) => (b.x - x) ** 2 + (b.y - y) ** 2 <= 25)).toBe(false);
      }
    }
  });
});
