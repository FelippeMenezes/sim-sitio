// Testes do mapa. O terreno é editado à mão, letra por letra, então o principal
// é pegar erro de digitação: linha torta, letra desconhecida, rio interrompido.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from './city';
import { TERRAIN_ROWS, terrainAt, treeKindAt } from './terrain';

describe('mapa', () => {
  it('tem MAP_SIZE linhas de MAP_SIZE letras conhecidas', () => {
    expect(TERRAIN_ROWS).toHaveLength(MAP_SIZE);
    for (const row of TERRAIN_ROWS) {
      expect(row).toHaveLength(MAP_SIZE);
      expect(row).toMatch(/^[.~TPC]+$/);
    }
  });

  it('o centro, onde a cidade começa, não tem água nem árvore', () => {
    const middle = MAP_SIZE / 2;
    for (let y = middle - 4; y <= middle + 4; y++) {
      for (let x = middle - 4; x <= middle + 4; x++) expect(terrainAt(x, y)).toBe('grass');
    }
  });

  it('o rio atravessa o mapa de cima a baixo sem interrupção', () => {
    // Anda pela água a partir da borda y = 0, só pelos 4 lados de cada tile.
    const pending = TERRAIN_ROWS.map((_, x) => ({ x, y: 0 })).filter((p) => terrainAt(p.x, p.y) === 'water');
    const seen = new Set(pending.map((p) => `${p.x},${p.y}`));
    for (let p = pending.pop(); p; p = pending.pop()) {
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        const next = { x: p.x + dx, y: p.y + dy };
        const key = `${next.x},${next.y}`;
        if (terrainAt(next.x, next.y) !== 'water' || seen.has(key)) continue;
        seen.add(key);
        pending.push(next);
      }
    }
    expect([...seen].some((key) => key.endsWith(`,${MAP_SIZE - 1}`))).toBe(true);
  });

  it('pinheiro e coqueiro também são árvores', () => {
    TERRAIN_ROWS.forEach((row, y) =>
      [...row].forEach((symbol, x) => {
        const kind = ({ P: 'pine', C: 'palm', T: 'other' } as Record<string, string>)[symbol] ?? null;
        expect(treeKindAt(x, y)).toBe(kind);
        expect(terrainAt(x, y) === 'tree').toBe(kind !== null);
      }),
    );
    expect(treeKindAt(-1, 0)).toBeNull();
  });

  it('fora do mapa é grama', () => {
    expect(terrainAt(-1, 0)).toBe('grass');
    expect(terrainAt(0, MAP_SIZE)).toBe('grass');
  });
});
