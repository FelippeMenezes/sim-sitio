// Decisões de desempenho tomadas UMA vez, ao abrir o jogo.
//
// Público-alvo: computadores antigos de caixa de supermercado. Processador
// fraco de 2 núcleos, 2–4 GB de RAM e vídeo integrado antigo, que às vezes
// nem tem WebGL liberado pelo navegador.
//
// Parâmetros de URL para forçar um modo (úteis para testar e dar suporte):
//   ?render=canvas  desenha com Canvas 2D (só processador)
//   ?render=webgl   força WebGL
//   ?leve           liga o modo leve da interface

export type RendererKind = 'webgl' | 'canvas';

const params = new URLSearchParams(window.location.search);

/**
 * Ordem de tentativa dos renderizadores.
 * WebGPU fica de fora: máquina antiga não tem, e testar custa tempo na abertura.
 */
export function rendererPreference(): RendererKind[] {
  const forced = params.get('render');
  if (forced === 'canvas' || forced === 'webgl') return [forced];
  return ['webgl', 'canvas'];
}

/**
 * Heurística de máquina fraca. `deviceMemory` só existe no Chrome/Edge;
 * nos outros navegadores, contamos só os núcleos.
 */
export function isLowEndDevice(): boolean {
  if (params.has('leve')) return true;
  const cores = navigator.hardwareConcurrency || 4;
  const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return cores <= 2 || memoryGb <= 2;
}

/** Modo leve da interface: sem desfoque nem animações (veja styles.css). */
export function enableLowFx(): void {
  document.documentElement.classList.add('low-fx');
}

/**
 * Quantos quadros por segundo as animações do mapa usam. 8 é o ritmo
 * "picotado" do pixel art retrô e custa pouco. Máquina fraca ou Canvas 2D:
 * metade. Quem pediu menos movimento no sistema (prefers-reduced-motion): 0,
 * e cada construção fica parada no primeiro quadro.
 */
export function mapAnimationFps(slowRenderer: boolean): number {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  return slowRenderer ? 4 : 8;
}
