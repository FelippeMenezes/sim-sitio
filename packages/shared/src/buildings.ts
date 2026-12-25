// Catálogo das construções. Fica no `shared` porque os dois lados precisam dele:
// o servidor para validar e cobrar, o navegador para mostrar nome, preço e cor.
//
// Os números são um ponto de partida para balancear depois.
// Quando você escrever a simulação, é aqui que entram campos como
// "quantas pessoas a casa abriga" ou "quanta comida a fazenda produz".

import type { BuildingType, Resources } from './city';

/** Definição de uma construção: nome exibido, custo e aparência no mapa. */
export interface BuildingDef {
  name: string;
  cost: Partial<Resources>;
  /** Cores no estilo isométrico: topo, face esquerda e face direita. */
  colors: { top: number; left: number; right: number };
  /** Altura do bloco em pixels (0 = rente ao chão, como a estrada). */
  height: number;
}

/** Todas as construções disponíveis, indexadas pelo tipo. */
export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  road: {
    name: 'Estrada',
    cost: { gold: 5 },
    colors: { top: 0x8a7f6a, left: 0x6b624f, right: 0x5a523f },
    height: 0,
  },
  house: {
    name: 'Casa',
    cost: { gold: 20, wood: 10 },
    colors: { top: 0xb5452f, left: 0xd8c39a, right: 0xb9a47c },
    height: 14,
  },
  farm: {
    name: 'Fazenda',
    cost: { gold: 30, wood: 5 },
    colors: { top: 0xd9c24a, left: 0x8f7a2a, right: 0x7a6620 },
    height: 3,
  },
  lumberMill: {
    name: 'Serraria',
    cost: { gold: 40 },
    colors: { top: 0x5c3d22, left: 0x8a6440, right: 0x704f31 },
    height: 18,
  },
};

/** Recursos com que toda cidade nova começa. */
export const STARTING_RESOURCES: Resources = { gold: 500, food: 100, wood: 100 };
