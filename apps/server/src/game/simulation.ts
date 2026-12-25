// Simulação da cidade: o que acontece sozinho a cada tick (população,
// produção, consumo, impostos). Regra escrita pelo dono do projeto.

import type { CityState } from '@sim-sitio/shared';

/**
 * ✍️  SUA VEZ: o coração do jogo.
 *
 * Esta função roda a cada tick (a cada 2 segundos, veja TICK_MS em CityManager.ts)
 * e calcula como a cidade evolui sozinha. Como `applyBuild`, ela é PURA: recebe
 * o estado atual e devolve um estado NOVO, sem mexer no objeto recebido.
 *
 * Perguntas de game design para responder no código:
 *   - Quantas pessoas cada casa abriga?
 *   - Quanta comida cada fazenda produz e quanto cada pessoa come por tick?
 *   - Se faltar comida, o que acontece? A população cai? Para de crescer?
 *   - A população cresce até a capacidade das casas? De uma vez ou aos poucos?
 *   - De onde vem o ouro? Imposto por pessoa?
 *   - A serraria produz madeira sozinha ou precisa de trabalhadores?
 *   - Construção sem estrada ao lado funciona? (Deixe para depois, se quiser.)
 *
 * Dicas:
 *   - Conte as construções com `state.tiles.filter(t => t === 'farm').length`.
 *   - Os números podem ir para BUILDINGS (packages/shared/src/buildings.ts),
 *     para ficarem visíveis também no navegador.
 *   - Escreva os testes em simulation.test.ts ANTES ou junto com a regra.
 *     Os `it.todo` de lá são sugestões.
 */
export function simulateTick(state: CityState): CityState {
  // Por enquanto só avança o relógio. Substitua pela sua regra.
  return { ...state, tick: state.tick + 1 };
}
