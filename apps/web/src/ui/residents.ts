// Textos do painel de moradores: o nome e o que cada um está fazendo. Só
// exibição; quem decide tudo é o servidor.

import {
  REST_TICKS,
  TICKS_PER_MINUTE,
  WORK_TICKS,
  activityAt,
  shiftElapsed,
  type Resident,
} from '@sim-sitio/shared';

const NAMES = [
  'Alcides', 'Benedita', 'Caetano', 'Dalva', 'Elias', 'Filomena', 'Gaspar', 'Helena', 'Inácio', 'Jurema',
  'Leopoldo', 'Matilde', 'Norberto', 'Odete', 'Pascoal', 'Quitéria', 'Raimundo', 'Selma', 'Tobias', 'Úrsula',
  'Valdemar', 'Zulmira', 'Anselmo', 'Berenice', 'Cícero', 'Dirce', 'Eurico', 'Francisca', 'Genaro', 'Hilda',
] as const;

/** O nome do morador, tirado do id: não ocupa banco nem rede. Depois do 30º, repete com um número. */
export function residentName(id: number): string {
  const index = Math.max(0, id - 1);
  const round = Math.floor(index / NAMES.length) + 1;
  const name = NAMES[index % NAMES.length]!;
  return round === 1 ? name : `${name} ${round}`;
}

/** O que o morador está fazendo, em português. */
export function residentStatus(resident: Resident, tick: number): string {
  if (!resident.job) return 'Sem função';
  if (!resident.work) return 'Esperando vaga com estrada até a casa';
  const elapsed = shiftElapsed(resident, tick);
  if (activityAt(resident, tick) === 'working') return `Trabalhando · faltam ${minutes(WORK_TICKS - elapsed!)}`;
  const left = elapsed === null ? resident.shiftStart - tick : WORK_TICKS + REST_TICKS - elapsed;
  return `Descansando · volta em ${minutes(left)}`;
}

/** Ticks em minutos, arredondados para cima ("1 min" até o último segundo). */
function minutes(ticks: number): string {
  return `${Math.ceil(ticks / TICKS_PER_MINUTE)} min`;
}
