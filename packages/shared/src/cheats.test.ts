// Testes das árvores especiais: uma por quina, e nada fora delas.

import { describe, expect, it } from 'vitest';
import { cheatAt } from './cheats';
import { MAP_SIZE } from './city';

describe('cheatAt', () => {
  it('há exatamente 4 árvores, uma para cada presente', () => {
    const found = [];
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) found.push(cheatAt(x, y));
    expect(found.filter(Boolean).sort()).toEqual(['food', 'gold', 'resident', 'wood']);
  });

  it('são as mais próximas de cada quina', () => {
    expect(cheatAt(1, 1)).toBe('gold');
    expect(cheatAt(43, 0)).toBe('wood');
    expect(cheatAt(45, 46)).toBe('food');
    expect(cheatAt(1, 46)).toBe('resident');
  });

  it('fora do mapa não há nada, mesmo que o índice coincida', () => {
    expect(cheatAt(1 + MAP_SIZE, 0)).toBeNull();
  });
});
