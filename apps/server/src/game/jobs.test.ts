// Testes da distribuição de trabalho: estrada, vagas e quem fica onde está.

import { describe, expect, it } from 'vitest';
import type { JobType } from '@sim-sitio/shared';
import { assignWorkplaces } from './jobs';
import { newCity, peopleAt } from './testCity';

/** Põe `count` moradores da casa (0, 0) numa função e devolve onde cada um trabalha. */
function placesFor(rows: string[], job: JobType, count = 1) {
  return assignWorkplaces(newCity(rows, { residents: peopleAt(0, 0, count, { job }) })).residents.map((r) => r.work);
}

describe('assignWorkplaces', () => {
  it('sem estrada, mesmo ao lado, ninguém trabalha', () => {
    expect(placesFor(['hf'], 'farm')).toEqual([null]);
    expect(placesFor(['hr.rf'], 'farm')).toEqual([null]);
  });

  it('com estrada ligando, trabalha', () => {
    expect(placesFor(['hrrrf'], 'farm')).toEqual([{ x: 4, y: 0 }]);
    expect(placesFor(['hr..', '.rrf'], 'farm')).toEqual([{ x: 3, y: 1 }]);
  });

  it('diagonal não liga estrada', () => {
    expect(placesFor(['hr..', '..rf'], 'farm')).toEqual([null]);
  });

  it('escolhe o local mais perto da função certa', () => {
    expect(placesFor(['hrrrrf', '.m.f..'], 'farm')).toEqual([{ x: 3, y: 1 }]);
    expect(placesFor(['hrrrrf', '.m.f..'], 'lumberMill')).toEqual([{ x: 1, y: 1 }]);
  });

  it.each([
    { job: 'farm', letter: 'f', slots: 10 },
    { job: 'lumberMill', letter: 'm', slots: 5 },
  ] as const)('$job tem $slots vagas; o próximo vai para a seguinte ou espera', ({ job, letter, slots }) => {
    const one = placesFor([`hr${letter}`], job, slots + 1);
    expect(one.filter(Boolean)).toHaveLength(slots);
    const two = placesFor([`hrr${letter}`, `.${letter}..`], job, slots + 1);
    expect(two.filter(Boolean)).toHaveLength(slots + 1);
  });

  it('quem já trabalha não perde o lugar nem o turno para um novato', () => {
    const veteran = { ...peopleAt(0, 0, 1)[0]!, id: 99, job: 'lumberMill' as const, work: { x: 2, y: 0 }, shiftStart: 7 };
    const city = newCity(['hrm'], { tick: 100, residents: [...peopleAt(0, 0, 5, { job: 'lumberMill' }), veteran] });
    const { residents } = assignWorkplaces(city);
    expect(residents.at(-1)).toBe(veteran);
    expect(residents.filter((r) => r.work)).toHaveLength(5);
  });

  it('estrada cortada: o morador para e perde o turno', () => {
    const residents = peopleAt(0, 0, 1, { job: 'farm', work: { x: 2, y: 0 }, shiftStart: 0 });
    const { residents: after } = assignWorkplaces(newCity(['h.f'], { tick: 200, residents }));
    expect(after[0]).toMatchObject({ job: 'farm', work: null, shiftStart: 200 });
  });

  it('se nada muda, devolve o mesmo estado', () => {
    const settled = assignWorkplaces(newCity(['hrf'], { residents: peopleAt(0, 0, 3, { job: 'farm' }) }));
    expect(assignWorkplaces(settled)).toBe(settled);
    const waiting = newCity(['h.f'], { residents: peopleAt(0, 0, 1, { job: 'farm' }) });
    expect(assignWorkplaces(waiting)).toBe(waiting);
  });
});
