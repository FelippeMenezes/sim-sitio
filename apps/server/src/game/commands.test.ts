// Testes dos comandos de construir e demolir. Funções puras dispensam mock:
// basta montar um estado, aplicar o comando e conferir o resultado.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE, STARTING_RESOURCES, terrainAt, type CityState, type Terrain } from '@sim-sitio/shared';
import { applyAssignJob, applyBuild, applyDemolish, applySendToWork, applyTouchTree } from './commands';
import { newCity, peopleAt } from './testCity';

/** Uma linha do mapa que é grama nas primeiras colunas: no canto de cima há mar. */
const LAND = 20;
/** As linhas vazias acima de LAND, para desenhar a cidade de teste em terra. */
const ABOVE = Array<string>(LAND).fill('');

describe('applyBuild', () => {
  it('constrói num tile vazio e cobra o custo', () => {
    const result = applyBuild(newCity(), { x: 2, y: LAND, building: 'house' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.tiles[LAND * MAP_SIZE + 2]).toBe('house');
    expect(result.state.resources).toEqual({ gold: 480, food: 100, wood: 90 });
  });

  it('não altera o estado original (função pura)', () => {
    const city = newCity();
    applyBuild(city, { x: 0, y: LAND, building: 'road' });

    expect(city.tiles[LAND * MAP_SIZE]).toBeNull();
    expect(city.resources.gold).toBe(500);
  });

  it('recusa tile ocupado', () => {
    const first = applyBuild(newCity(), { x: 1, y: LAND, building: 'road' });
    if (!first.ok) throw new Error('setup falhou');

    const second = applyBuild(first.state, { x: 1, y: LAND, building: 'house' });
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
    const built = applyBuild(newCity(), { x: 4, y: LAND, building: 'farm' });
    if (!built.ok) throw new Error('setup falhou');

    const result = applyDemolish(built.state, { x: 4, y: LAND });
    expect(result.ok && result.state.tiles[LAND * MAP_SIZE + 4]).toBeNull();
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
    const city = newCity([...ABOVE, 'h.f'], { residents: peopleAt(0, LAND, 1, { job: 'farm' }) });
    const result = applyBuild(city, { x: 1, y: LAND, building: 'road' });
    expect(result.ok && result.state.residents[0]!.work).toEqual({ x: 2, y: LAND });
  });
});

describe('applyTouchTree', () => {
  it.each([
    { x: 3, y: 0, gain: { gold: 510 } },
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
    const city = newCity(['...r']);
    for (const at of [{ x: 0, y: 12 }, { x: 24, y: 24 }, { x: -1, y: 0 }, { x: 3, y: 0 }]) {
      expect(applyTouchTree(city, at)).toEqual({ ok: true, state: city });
    }
  });
});

describe('applySendToWork (morador levado até o local)', () => {
  /** Leva o morador 1 ao tile (x, y). */
  const send = (city: CityState, x: number, y: number) => applySendToWork(city, { residentId: 1, x, y });

  it('trabalha no local apontado, mesmo havendo outro mais perto, e continua nele', () => {
    const city = newCity(['hrrrf', '.f...'], { tick: 50, residents: peopleAt(0, 0, 1) });
    const result = send(city, 4, 0);
    if (!result.ok) throw new Error(result.error);
    expect(result.state.residents[0]).toMatchObject({ job: 'farm', work: { x: 4, y: 0 }, shiftStart: 50 });
    // Uma obra qualquer refaz a distribuição e não pode mudar a escolha.
    const later = applyBuild(result.state, { x: 9, y: 0, building: 'road' });
    expect(later.ok && later.state.residents[0]!.work).toEqual({ x: 4, y: 0 });
    expect(city.residents[0]!.job).toBeNull(); // função pura
  });

  it('a função vem da construção: da fazenda para a serraria', () => {
    const residents = peopleAt(0, 0, 1, { job: 'farm', work: { x: 2, y: 0 } });
    const result = send(newCity(['hrf', '.m.'], { residents }), 1, 1);
    expect(result.ok && result.state.residents[0]).toMatchObject({ job: 'lumberMill', work: { x: 1, y: 1 } });
  });

  it('voltar para o mesmo local não mexe no turno', () => {
    const city = newCity(['hrf'], { tick: 100, residents: peopleAt(0, 0, 1, { job: 'farm', work: { x: 2, y: 0 } }) });
    expect(send(city, 2, 0)).toEqual({ ok: true, state: city });
  });

  it('não pula o descanso', () => {
    const residents = peopleAt(0, 0, 1, { job: 'farm', work: { x: 2, y: 0 } });
    const result = send(newCity(['hrf', '.m.'], { tick: 310, residents }), 1, 1);
    expect(result.ok && result.state.residents[0]!.shiftStart).toBe(360);
  });

  it('a vaga que ele deixa vai para quem esperava', () => {
    const workers = peopleAt(0, 0, 5, { job: 'lumberMill', work: { x: 1, y: 1 } });
    const waiting = { ...peopleAt(0, 0, 1, { job: 'lumberMill' })[0]!, id: 6 };
    const result = send(newCity(['hrf', '.m.'], { residents: [...workers, waiting] }), 2, 0);
    expect(result.ok && result.state.residents.at(-1)!.work).toEqual({ x: 1, y: 1 });
  });

  it('sem vaga, sem estrada ou fora de um local de trabalho, recusa', () => {
    const full = peopleAt(0, 0, 5, { job: 'lumberMill', work: { x: 2, y: 0 } }).map((r) => ({ ...r, id: r.id + 1 }));
    expect(send(newCity(['hrm'], { residents: [...peopleAt(0, 0, 1), ...full] }), 2, 0)).toMatchObject({ error: 'Serraria sem vaga.' });
    const city = newCity(['hr.f'], { residents: peopleAt(0, 0, 1) });
    expect(send(city, 3, 0).ok).toBe(false); // falta estrada
    for (const [x, y] of [[0, 0], [1, 0], [2, 0], [-1, 0], [999, 0]] as const) expect(send(city, x, y).ok).toBe(false);
    expect(applySendToWork(city, { residentId: 7, x: 3, y: 0 }).ok).toBe(false);
  });
});
