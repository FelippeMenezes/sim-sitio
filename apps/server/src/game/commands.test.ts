// Testes dos comandos de construir e demolir. Funções puras dispensam mock:
// basta montar um estado, aplicar o comando e conferir o resultado.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE, STARTING_RESOURCES, terrainAt, type Terrain } from '@sim-sitio/shared';
import { applyAssignJob, applyBuild, applyDemolish, applyTouchTree } from './commands';
import { newCity, peopleAt } from './testCity';

describe('applyBuild', () => {
  it('constrói num tile vazio e cobra o custo', () => {
    const result = applyBuild(newCity(), { x: 2, y: 3, building: 'house' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.tiles[3 * MAP_SIZE + 2]).toBe('house');
    expect(result.state.resources).toEqual({ gold: 480, food: 100, wood: 90 });
  });

  it('não altera o estado original (função pura)', () => {
    const city = newCity();
    applyBuild(city, { x: 0, y: 0, building: 'road' });

    expect(city.tiles[0]).toBeNull();
    expect(city.resources.gold).toBe(500);
  });

  it('recusa tile ocupado', () => {
    const first = applyBuild(newCity(), { x: 1, y: 1, building: 'road' });
    if (!first.ok) throw new Error('setup falhou');

    const second = applyBuild(first.state, { x: 1, y: 1, building: 'house' });
    expect(second).toEqual({ ok: false, error: 'Esse terreno já está ocupado.' });
  });

  /** O primeiro tile do mapa com o terreno pedido (assim o teste não quebra se o mapa mudar). */
  function findTerrain(terrain: Terrain): { x: number; y: number } {
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) if (terrainAt(x, y) === terrain) return { x, y };
    }
    throw new Error(`O mapa não tem ${terrain}`);
  }

  it('recusa construir na água, sem cobrar nada', () => {
    const result = applyBuild(newCity(), { ...findTerrain('water'), building: 'road' });
    expect(result).toEqual({ ok: false, error: 'Não dá para construir na água.' });
  });

  it('permite construir onde há árvore', () => {
    expect(applyBuild(newCity(), { ...findTerrain('tree'), building: 'house' }).ok).toBe(true);
  });

  it('recusa fora do mapa', () => {
    expect(applyBuild(newCity(), { x: -1, y: 0, building: 'road' }).ok).toBe(false);
    expect(applyBuild(newCity(), { x: MAP_SIZE, y: 0, building: 'road' }).ok).toBe(false);
  });

  it('recusa quando falta recurso', () => {
    const poor = newCity([], { resources: { gold: 10, food: 0, wood: 0 } });
    expect(applyBuild(poor, { x: 0, y: 0, building: 'lumberMill' }).ok).toBe(false);
  });
});

describe('applyDemolish', () => {
  it('esvazia o tile', () => {
    const built = applyBuild(newCity(), { x: 4, y: 4, building: 'farm' });
    if (!built.ok) throw new Error('setup falhou');

    const result = applyDemolish(built.state, { x: 4, y: 4 });
    expect(result.ok && result.state.tiles[4 * MAP_SIZE + 4]).toBeNull();
  });

  it('recusa tile vazio', () => {
    expect(applyDemolish(newCity(), { x: 0, y: 0 }).ok).toBe(false);
  });
});

describe('moradores e comandos', () => {
  it('demolir a casa manda embora só quem mora nela', () => {
    const residents = [...peopleAt(0, 0, 2), { ...peopleAt(2, 0, 1)[0]!, id: 9 }];
    const result = applyDemolish(newCity(['h.h'], { residents }), { x: 0, y: 0 });
    expect(result.ok && result.state.residents.map((r) => r.id)).toEqual([9]);
  });

  it('dar função leva o morador ao trabalho e começa o turno na hora', () => {
    const city = newCity(['hrf'], { tick: 50, residents: peopleAt(0, 0, 1) });
    const result = applyAssignJob(city, { residentId: 1, job: 'farm' });
    expect(result.ok && result.state.residents[0]).toMatchObject({ job: 'farm', work: { x: 2, y: 0 }, shiftStart: 50 });
    expect(city.residents[0]!.job).toBeNull(); // função pura
  });

  it('trocar de função muda o local de trabalho', () => {
    const city = newCity(['hrf', '.m.'], { residents: peopleAt(0, 0, 1) });
    const farm = applyAssignJob(city, { residentId: 1, job: 'farm' });
    if (!farm.ok) throw new Error('setup falhou');
    const mill = applyAssignJob(farm.state, { residentId: 1, job: 'lumberMill' });
    expect(mill.ok && mill.state.residents[0]!.work).toEqual({ x: 1, y: 1 });
  });

  it('trocar de função no descanso não pula o descanso', () => {
    const residents = peopleAt(0, 0, 1, { job: 'farm', work: { x: 2, y: 0 } });
    // Tick 310: saiu do trabalho no 300 e descansa até o 360.
    const city = newCity(['hrf', '.m.'], { tick: 310, residents });
    const result = applyAssignJob(city, { residentId: 1, job: 'lumberMill' });
    expect(result.ok && result.state.residents[0]!.shiftStart).toBe(360);
  });

  it('recusa morador que não existe', () => {
    expect(applyAssignJob(newCity(), { residentId: 7, job: 'farm' }).ok).toBe(false);
  });

  it('construir a estrada que faltava põe para trabalhar quem esperava', () => {
    const city = newCity(['h.f'], { residents: peopleAt(0, 0, 1, { job: 'farm' }) });
    const result = applyBuild(city, { x: 1, y: 0, building: 'road' });
    expect(result.ok && result.state.residents[0]!.work).toEqual({ x: 2, y: 0 });
  });
});

describe('applyTouchTree', () => {
  it.each([
    { x: 1, y: 1, gain: { gold: 510 } },
    { x: 43, y: 0, gain: { wood: 110 } },
    { x: 45, y: 46, gain: { food: 110 } },
  ])('a árvore ($x, $y) dá 10 do seu recurso', ({ x, y, gain }) => {
    const city = newCity();
    const result = applyTouchTree(city, { x, y });
    expect(result.ok && result.state.resources).toEqual({ ...STARTING_RESOURCES, ...gain });
    expect(city.resources).toEqual(STARTING_RESOURCES); // função pura
  });

  it('a da esquerda traz 1 morador, se houver vaga', () => {
    const result = applyTouchTree(newCity(['h']), { x: 1, y: 46 });
    expect(result.ok && result.state.residents).toHaveLength(1);
    expect(applyTouchTree(newCity(), { x: 1, y: 46 }).ok).toBe(false);
    expect(applyTouchTree(newCity(['h'], { residents: peopleAt(0, 0, 5) }), { x: 1, y: 46 }).ok).toBe(false);
  });

  it('árvore comum, grama, fora do mapa e árvore derrubada não dão nada', () => {
    const city = newCity(['', '.r']);
    for (const at of [{ x: 0, y: 2 }, { x: 24, y: 24 }, { x: -1, y: 0 }, { x: 1, y: 1 }]) {
      expect(applyTouchTree(city, at)).toEqual({ ok: true, state: city });
    }
  });
});
