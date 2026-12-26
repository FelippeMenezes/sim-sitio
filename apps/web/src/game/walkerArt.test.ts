// Testes do catálogo do morador: a folha de recortes não se embaralha.

import { describe, expect, it } from 'vitest';
import { JOB_TYPES } from '@sim-sitio/shared';
import { LOOKS, OUTFITS, POSES, WALKER_CELLS, WALKER_JOBS, WALKER_SHEET_CELLS, cellIndex, lookOf, poseIndex, walkerRow } from './walkerArt';

describe('folha dos moradores', () => {
  it('cada recorte está na posição que cellIndex diz', () => {
    expect(WALKER_CELLS).toHaveLength(32);
    WALKER_CELLS.forEach((cell, i) => expect(cellIndex(cell)).toBe(i));
  });

  it('toda função tem linha, e cada aparência com função tem a sua', () => {
    expect([...WALKER_JOBS].sort()).toEqual([...JOB_TYPES].sort());
    const rows = LOOKS.flatMap((_, look) => JOB_TYPES.map((job) => walkerRow(look, job)));
    expect([...rows].sort((a, b) => a - b)).toEqual(rows.map((_, i) => i));
  });
});

describe('poses fora da caminhada', () => {
  it('ocupam o fim da folha, uma por recorte, sem pisar nas caminhadas', () => {
    const indexes = LOOKS.flatMap((_, look) =>
      OUTFITS.flatMap((outfit) => Array.from({ length: POSES }, (_, pose) => poseIndex(look, outfit, pose))),
    );
    const first = LOOKS.length * WALKER_JOBS.length * WALKER_CELLS.length;
    expect(indexes).toEqual(indexes.map((_, i) => first + i));
    expect(indexes.at(-1)).toBe(WALKER_SHEET_CELLS - 1);
  });
});

describe('lookOf', () => {
  it('é sempre a mesma, e os vestidos acompanham os nomes femininos do painel', () => {
    expect(lookOf(7)).toBe(lookOf(1));
    // Os nomes alternam: Alcides (1), Benedita (2), Caetano (3), Dalva (4)...
    for (let id = 1; id <= 60; id++) expect(Boolean(LOOKS[lookOf(id)]!.dress)).toBe(id % 2 === 0);
  });
});
