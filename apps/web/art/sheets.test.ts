// Testes das folhas prontas: o PNG publicado tem o tamanho que o jogo espera
// recortar, cabe em placa de vídeo antiga e é pequeno. Falhou depois de mudar um
// recorte? Rode `npm run art`.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_FRAME, ATLAS_ZOOM, BUILDING_COLUMNS, STRIPS, cellArea, stripStart } from '../src/game/spriteAtlas.ts';
import { WALKER_CELLS, WALKER_FRAME, WALKER_SHEET_CELLS } from '../src/game/walkerArt.ts';
import { photograph, block } from './raytracer.ts';
import { plain } from './materials.ts';

const total = STRIPS.reduce((sum, { frames }) => sum + frames, 0);
const sheets = [
  { name: 'buildings', width: BUILDING_COLUMNS * ART_FRAME.width, height: Math.ceil(total / BUILDING_COLUMNS) * ART_FRAME.height },
  { name: 'walkers', width: WALKER_CELLS.length * WALKER_FRAME.width, height: Math.ceil(WALKER_SHEET_CELLS / WALKER_CELLS.length) * WALKER_FRAME.height },
];

describe('folhas de sprites', () => {
  it.each(sheets)('$name tem o tamanho certo, até 2048 px de lado e menos de 300 KB', ({ name, width, height }) => {
    const png = readFileSync(new URL(`../src/assets/${name}.png`, import.meta.url));
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(size).toEqual([width * ATLAS_ZOOM, height * ATLAS_ZOOM]);
    expect(Math.max(...size)).toBeLessThanOrEqual(2048);
    expect(png.length).toBeLessThan(300 * 1024);
  });

  it('as animações ficam em fila, sem uma pisar na outra', () => {
    let next = 0;
    for (const { name, frames } of STRIPS) {
      expect(stripStart(name)).toBe(next);
      next += frames;
    }
    expect(cellArea(9, 8, ART_FRAME)).toMatchObject({ x: ART_FRAME.width, y: ART_FRAME.height });
  });
});

describe('photograph', () => {
  const frame = { x: -32, y: -40, width: 64, height: 56 };
  const photo = photograph([block([-0.25, 0.25], [-0.25, 0.25], [0, 0.5], plain(0xffffff, 1, 0))], frame, 1, 4);
  /** Cor (verde) e opacidade no ponto (x, y) do jogo. */
  const at = (x: number, y: number) => {
    const i = ((y - frame.y) * photo.width + (x - frame.x)) * 4;
    return { light: photo.data[i + 1]!, alpha: photo.data[i + 3]! };
  };

  it('o sol vem da esquerda: a face esquerda é mais clara que a direita', () => {
    expect(at(-8, -5).alpha).toBeCloseTo(1);
    expect(at(-8, -5).light).toBeGreaterThan(at(8, -5).light * 1.4);
  });

  it('a sombra cai no chão à direita, escura e transparente, e a esquerda fica livre', () => {
    expect(at(20, -2).alpha).toBeGreaterThan(0.2);
    expect(at(20, -2).alpha).toBeLessThan(0.9);
    expect(at(20, -2).light).toBe(0);
    expect(at(-26, 0).alpha).toBeLessThan(0.1);
  });
});
