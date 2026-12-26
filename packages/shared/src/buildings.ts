// Catálogo das construções. Fica no `shared` porque os dois lados precisam dele:
// o servidor para validar e cobrar, o navegador para mostrar nome, preço e cor.
//
// Aqui ficam só os DADOS (quanto cabe, quanto rende). A regra que os usa está
// no servidor (simulation.ts e jobs.ts).

import type { BuildingType, Resources } from './city';
import type { JobType } from './residents';

/** Definição de uma construção: nome exibido e custo. */
export interface BuildingDef {
  name: string;
  cost: Partial<Resources>;
}

/** Moradores por casa. */
export const HOUSE_CAPACITY = 5;

/** Um local de trabalho: vagas e o que CADA trabalhador entrega por turno. */
export interface WorkplaceDef {
  slots: number;
  yieldPerShift: Partial<Resources>;
}

/** Os locais de trabalho, indexados pela função. */
export const WORKPLACES: Record<JobType, WorkplaceDef> = {
  farm: { slots: 10, yieldPerShift: { food: 15, gold: 1 } },
  lumberMill: { slots: 5, yieldPerShift: { wood: 10, gold: 2 } },
};

/** Todas as construções disponíveis, indexadas pelo tipo. */
export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  road: {
    name: 'Estrada',
    cost: { gold: 5 },
  },
  house: {
    name: 'Casa',
    cost: { gold: 20, wood: 10 },
  },
  farm: {
    name: 'Fazenda',
    cost: { gold: 30, wood: 5 },
  },
  lumberMill: {
    name: 'Serraria',
    cost: { gold: 40 },
  },
};

/** Recursos com que toda cidade nova começa. */
export const STARTING_RESOURCES: Resources = { gold: 500, food: 100, wood: 100 };
