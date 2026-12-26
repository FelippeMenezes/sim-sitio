// Distribui os moradores pelos locais de trabalho. O jogador escolhe a FUNÇÃO
// (fazenda ou serraria); daqui sai o local: o mais perto (em linha reta) com vaga
// e com estrada ligando à casa. Funções puras, como o resto das regras.

import {
  WORKPLACES,
  freeFrom,
  isInsideMap,
  tileIndex,
  type CityState,
  type JobType,
  type Place,
  type Resident,
  type Tile,
} from '@sim-sitio/shared';

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Os índices das estradas encostadas nos 4 lados de um lugar. */
function roadsBeside(tiles: readonly Tile[], size: number, place: Place): number[] {
  return SIDES.map(([dx, dy]) => ({ x: place.x + dx, y: place.y + dy }))
    .filter((p) => isInsideMap(size, p.x, p.y))
    .map((p) => tileIndex(size, p.x, p.y))
    .filter((index) => tiles[index] === 'road');
}

/**
 * Dá um número a cada malha de estradas ligadas entre si. Dois lugares têm
 * caminho se encostam na mesma malha. Uma passada pelo mapa responde por todos
 * os moradores, sem procurar rota um por um.
 */
export function roadNetworks(tiles: readonly Tile[], size: number): Map<number, number> {
  const network = new Map<number, number>();
  let count = 0;
  tiles.forEach((tile, start) => {
    if (tile !== 'road' || network.has(start)) return;
    count++;
    network.set(start, count);
    const pending = [start];
    for (let at = pending.pop(); at !== undefined; at = pending.pop()) {
      for (const next of roadsBeside(tiles, size, { x: at % size, y: Math.floor(at / size) })) {
        if (network.has(next)) continue;
        network.set(next, count);
        pending.push(next);
      }
    }
  });
  return network;
}

/** Há estrada ligando os dois lugares? */
export function hasRoadBetween(tiles: readonly Tile[], size: number, a: Place, b: Place): boolean {
  const networks = roadNetworks(tiles, size);
  const near = new Set(roadsBeside(tiles, size, a).map((index) => networks.get(index)));
  return roadsBeside(tiles, size, b).some((index) => near.has(networks.get(index)));
}

/** Um local de trabalho durante a distribuição. */
interface Workplace {
  place: Place;
  type: JobType;
  networks: Set<number>;
  free: number;
}

/**
 * Refaz a distribuição. Chamada quando algo muda: construção, demolição, função
 * trocada. Quem está num lugar que ainda serve continua nele, sem perder o
 * turno. Quem perdeu o caminho ou o local perde o turno e procura outro.
 *
 * Se ninguém mudar, devolve o MESMO estado: é assim que o CityManager sabe que
 * não precisa avisar os jogadores.
 */
export function assignWorkplaces(state: CityState): CityState {
  const { residents, tiles, size, tick } = state;
  if (!residents.some((r) => r.job || r.work)) return state;

  const roads = roadNetworks(tiles, size);
  const networksOf = (place: Place) => new Set(roadsBeside(tiles, size, place).map((index) => roads.get(index)!));

  const workplaces = new Map<number, Workplace>();
  tiles.forEach((tile, index) => {
    if (tile !== 'farm' && tile !== 'lumberMill') return;
    const place = { x: index % size, y: Math.floor(index / size) };
    workplaces.set(index, { place, type: tile, networks: networksOf(place), free: WORKPLACES[tile].slots });
  });

  const homes = new Map<number, Set<number>>();
  /** Este morador pode trabalhar aqui: função certa, vaga e estrada até a casa. */
  const suits = (resident: Resident, workplace: Workplace): boolean => {
    if (workplace.type !== resident.job || workplace.free <= 0) return false;
    const key = tileIndex(size, resident.home.x, resident.home.y);
    let networks = homes.get(key);
    if (!networks) homes.set(key, (networks = networksOf(resident.home)));
    return [...networks].some((id) => workplace.networks.has(id));
  };

  // 1ª volta: quem já está bem fica, para ninguém tomar a vaga dele.
  const staying = new Set<number>();
  for (const resident of residents) {
    const current = resident.work && workplaces.get(tileIndex(size, resident.work.x, resident.work.y));
    if (!current || !suits(resident, current)) continue;
    current.free--;
    staying.add(resident.id);
  }

  // 2ª volta: os outros vão para o local mais perto que servir.
  let changed = false;
  const next = residents.map((resident) => {
    if (staying.has(resident.id)) return resident;
    let best: Workplace | null = null;
    let bestDistance = Infinity;
    for (const workplace of resident.job ? workplaces.values() : []) {
      const { x, y } = workplace.place;
      const distance = Math.abs(x - resident.home.x) + Math.abs(y - resident.home.y);
      if (distance < bestDistance && suits(resident, workplace)) {
        best = workplace;
        bestDistance = distance;
      }
    }
    if (!best && !resident.work) return resident; // continua esperando
    if (best) best.free--;
    changed = true;
    return { ...resident, work: best?.place ?? null, shiftStart: freeFrom(resident, tick) };
  });
  return changed ? { ...state, residents: next } : state;
}
