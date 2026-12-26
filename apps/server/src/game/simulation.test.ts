// Testes da simulação por tick. O tempo avança chamando `simulateTick` várias
// vezes, então horas de jogo rodam em milissegundos. 1 minuto = 30 ticks.

import { describe, expect, it } from 'vitest';
import { DAY_TICKS, TICKS_PER_MINUTE, activityAt, type JobType } from '@sim-sitio/shared';
import { assignWorkplaces } from './jobs';
import { simulateTick } from './simulation';
import { newCity, peopleAt, runTicks } from './testCity';

const minutes = (n: number) => n * TICKS_PER_MINUTE;
const NOTHING = { gold: 0, food: 0, wood: 0 };

describe('simulateTick', () => {
  it('avança o contador de ticks sem alterar o estado original', () => {
    const city = newCity();
    expect(simulateTick(city).tick).toBe(1);
    expect(city.tick).toBe(0);
  });
});

describe('chegada de moradores', () => {
  it('chega 1 a cada 5 minutos, sem função', () => {
    const city = newCity(['h']);
    expect(runTicks(city, minutes(5) - 1).residents).toHaveLength(0);
    expect(runTicks(city, minutes(5)).residents).toEqual([
      { id: 1, home: { x: 0, y: 0 }, job: null, work: null, shiftStart: 150 },
    ]);
    expect(runTicks(city, minutes(10)).residents).toHaveLength(2);
  });

  it('é 1 para a cidade toda, não 1 por casa', () => {
    expect(runTicks(newCity(['hhh']), minutes(5)).residents).toHaveLength(1);
  });

  it('precisa haver 10 de comida, que não é gasta', () => {
    const withFood = (food: number) => runTicks(newCity(['h'], { resources: { ...NOTHING, food } }), minutes(5));
    expect(withFood(9).residents).toHaveLength(0);
    expect(withFood(10).residents).toHaveLength(1);
    expect(withFood(10).resources.food).toBe(10);
  });

  it('cabem 5 por casa, e os novos vão para a casa mais vazia', () => {
    expect(runTicks(newCity(['h']), minutes(60)).residents).toHaveLength(5);
    const spread = runTicks(newCity(['hh']), minutes(10)).residents;
    expect(spread.map((r) => r.home.x)).toEqual([0, 1]);
  });

  it('sem casa, ninguém chega', () => {
    expect(runTicks(newCity(['rf']), minutes(20)).residents).toHaveLength(0);
  });
});

describe('comida', () => {
  it('cada morador consome 10 por dia', () => {
    const city = newCity([], { residents: peopleAt(0, 0, 3), resources: { ...NOTHING, food: 100 } });
    expect(runTicks(city, DAY_TICKS).resources.food).toBe(70);
  });

  it('nunca fica negativa', () => {
    const city = newCity([], { residents: peopleAt(0, 0, 3), resources: { ...NOTHING, food: 2 } });
    expect(runTicks(city, DAY_TICKS).resources.food).toBe(0);
  });
});

describe('turnos', () => {
  /** Cidade sem estoque com `count` moradores trabalhando desde o tick 0. */
  const working = (job: JobType, count: number) =>
    assignWorkplaces(
      newCity([job === 'farm' ? 'hrf' : 'hrm'], {
        residents: peopleAt(0, 0, count, { job }),
        resources: NOTHING,
      }),
    );

  it('trabalha 10 minutos, descansa 2 e recomeça', () => {
    const [resident] = working('farm', 1).residents;
    expect(activityAt(resident!, 0)).toBe('working');
    expect(activityAt(resident!, minutes(10) - 1)).toBe('working');
    expect(activityAt(resident!, minutes(10))).toBe('resting');
    expect(activityAt(resident!, minutes(12) - 1)).toBe('resting');
    expect(activityAt(resident!, minutes(12))).toBe('working');
  });

  it('a produção chega só no fim do turno, uma vez por ciclo de 12 minutos', () => {
    const city = working('farm', 1);
    expect(runTicks(city, minutes(10) - 1).resources).toEqual(NOTHING);
    expect(runTicks(city, minutes(10)).resources).toEqual({ gold: 1, food: 15, wood: 0 });
    expect(runTicks(city, minutes(22) - 1).resources.food).toBe(15);
    expect(runTicks(city, minutes(22)).resources.food).toBe(30);
  });

  it('rende por trabalhador: fazenda 15 de comida e 1 de ouro, serraria 10 de madeira e 2 de ouro', () => {
    expect(runTicks(working('farm', 4), minutes(10)).resources).toEqual({ gold: 4, food: 60, wood: 0 });
    expect(runTicks(working('lumberMill', 5), minutes(10)).resources).toEqual({ gold: 10, food: 0, wood: 50 });
  });

  it('sem estrada até o trabalho, não produz', () => {
    const city = assignWorkplaces(
      newCity(['h.f'], { residents: peopleAt(0, 0, 5, { job: 'farm' }), resources: NOTHING }),
    );
    expect(runTicks(city, minutes(30)).resources).toEqual(NOTHING);
  });
});
