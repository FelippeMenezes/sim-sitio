// Testes das proteções de borda: lista de origens e limitador de pedidos.

import { describe, expect, it } from 'vitest';
import { createRateLimiter, isOriginAllowed, parseAllowedOrigins } from './security';

describe('parseAllowedOrigins', () => {
  it('separa por vírgula, tira espaços e barra final', () => {
    expect(parseAllowedOrigins(' https://a.com/ , https://b.com')).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
  });

  it('vazio ou ausente vira null (aceita tudo, só em dev)', () => {
    expect(parseAllowedOrigins(undefined)).toBeNull();
    expect(parseAllowedOrigins('  ,  ')).toBeNull();
  });
});

describe('isOriginAllowed', () => {
  const allowed = ['https://jogo.exemplo.com'];

  it('aceita origem da lista', () => {
    expect(isOriginAllowed('https://jogo.exemplo.com', allowed)).toBe(true);
  });

  it('recusa outra origem ou origem ausente', () => {
    expect(isOriginAllowed('https://malicioso.com', allowed)).toBe(false);
    expect(isOriginAllowed(undefined, allowed)).toBe(false);
  });

  it('sem lista (dev), aceita tudo', () => {
    expect(isOriginAllowed(undefined, null)).toBe(true);
  });
});

describe('createRateLimiter', () => {
  it('deixa passar a rajada e depois recusa', () => {
    let time = 0;
    const tryTake = createRateLimiter({ capacity: 3, refillPerSecond: 1, now: () => time });

    expect([tryTake(), tryTake(), tryTake(), tryTake()]).toEqual([true, true, true, false]);
  });

  it('devolve fichas com o tempo, sem passar da capacidade', () => {
    let time = 0;
    const tryTake = createRateLimiter({ capacity: 2, refillPerSecond: 1, now: () => time });
    tryTake();
    tryTake();
    expect(tryTake()).toBe(false);

    time = 10_000; // 10 s depois: enche só até a capacidade (2)
    expect([tryTake(), tryTake(), tryTake()]).toEqual([true, true, false]);
  });
});
