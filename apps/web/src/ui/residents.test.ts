// Testes dos textos do painel de moradores.

import { describe, expect, it } from 'vitest';
import type { Resident } from '@sim-sitio/shared';
import { residentName, residentStatus } from './residents';

const farmer: Resident = { id: 1, home: { x: 0, y: 0 }, job: 'farm', work: { x: 2, y: 0 }, shiftStart: 100 };

describe('residentName', () => {
  it('é sempre o mesmo para o mesmo id, e ninguém repete', () => {
    expect(residentName(1)).toBe('Alcides');
    expect(residentName(31)).toBe('Alcides 2');
    expect(new Set(Array.from({ length: 90 }, (_, i) => residentName(i + 1))).size).toBe(90);
  });
});

describe('residentStatus', () => {
  it('explica quem não trabalha', () => {
    expect(residentStatus({ ...farmer, job: null, work: null }, 100)).toBe('Sem função');
    expect(residentStatus({ ...farmer, work: null }, 100)).toBe('Esperando vaga com estrada até a casa');
  });

  it('mostra quanto falta do turno e do descanso', () => {
    expect(residentStatus(farmer, 100)).toBe('Trabalhando · faltam 10 min');
    expect(residentStatus(farmer, 399)).toBe('Trabalhando · faltam 1 min');
    expect(residentStatus(farmer, 400)).toBe('Descansando · volta em 2 min');
    expect(residentStatus(farmer, 460)).toBe('Trabalhando · faltam 10 min');
    expect(residentStatus(farmer, 70)).toBe('Descansando · volta em 1 min');
  });
});
