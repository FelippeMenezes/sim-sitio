// O terreno do mapa: grama, água (rios e lagos) e árvores. É o MESMO para todos
// os jogadores, então é uma constante do jogo, não parte da cidade: não vai
// para o banco nem para a rede. Servidor e navegador leem este arquivo.
//
// O mapa é um desenho em texto de propósito: dá para ver o rio no código e
// mudar o mapa trocando letras. Um gerador aleatório seria mais curto, mas
// difícil de ajustar à mão.

import { MAP_SIZE, isInsideMap } from './city';

/** O que há no chão de um tile, por baixo de qualquer construção. */
export type Terrain = 'grass' | 'water' | 'tree';

/**
 * Uma linha por `y`, uma letra por `x`: `.` grama, `~` água, `P` pinheiro, `C`
 * coqueiro, `T` outra árvore. Pinheiro só cresce perto da água (até 5 tiles, o
 * verde-escuro). Os coqueiros ficam em volta do mar, no canto de cima.
 * A areia da praia não tem letra: o desenho a põe em volta do mar sozinho.
 * O centro fica livre, porque é onde a câmera abre e a cidade começa.
 */
export const TERRAIN_ROWS: readonly string[] = [
  '~~~C..C.T.T.T.T.................PP...~~....P....',
  '~~~C..T.T.T.T...................TTP..~~...T....',
  '~~~~~.C.TT..T..T................T.PT..~~.PTT....',
  '~~~~~~~C.C..T.T................T..TPP..~~P..P...',
  '~~~~~~~~C.C.T...TTTT.T.......T....T.PT.~~TPPTP..',
  '~~~~~~~~C..T..T.T.T..........T....PPTP.T~~PTTTT.',
  '~~~~~~~~C.T.T.T.T.T..........T.......TPP~~TT.TPT',
  '~~~~~~~C..T.T..T.....................P..~~PPPP..',
  '~~~~~.C..T..T...T......T............P...~~.TTPT.',
  '~~~~C.C.T...T.T.TT.T........s............~~..TPP.',
  '.C~C..T...T..T..T.......................~~PTTTTT',
  '..T..T...T....T.T.T.................P..~~..PTP..',
  '.TT...T...T...T.T.T.T.T.........TP.....~~..P..T.',
  '.T.T..T..T...T..T...TT......T.....P.....~~P..P...',
  '..T..T..T..T.T..TT.T...........T.PPP...~~...TP...',
  '...T.T..T..T..T.T...TT........T.P...P~~P....P...',
  '.TTT...T.T.T.T.T...T............TP...~~.T.T.T..T',
  '.TTT.T..T..T.T...T.............TP.P.~~....TT..TT',
  '...TT..T.....T..T...................~~.TPPP.....',
  '...T....T....T....T.T.T.T.T........~~.....T.....',
  '......T..T.T.T.....................~~.PTPP......',
  '........T..T...T..T...............~~....TP......',
  '.T..TT...TT...T...................~~..PTT...T...',
  '.....TT...T...T...................~~..TTP.TT....',
  '..T.......T.......................~~...T..TT....',
  '..T..TT.T....T.................P..~~....T.......',
  '....T....TTT.T....................~~.....P.T....',
  '.......T...T.T.................PPPP~~...PT.T..T.',
  '........T.T.T..................T...~~P.P........',
  '........TT.....................TT...~~....PP....',
  '....T.....T..P.T..............P.PT..~~.....PT...',
  '.........PTP...P.............T.PPT...~~~..P..T..',
  '.........TP.P....P.............TT.T~~~~~~.TP....',
  '.......TP.P..PT.............T.PP..~~~~~~~.......',
  '.......T..........TP........T.T..~~~~~~~~~....P.',
  '....PPTTTT..~~P.............TT..~~~~~~~~~~....P.',
  '....T.P...~~~~~...P........PT.P.~~~~~~~~~~...PT.',
  '....TPT..~~~~~~~........TTTPP.TT~~~~~~~~~~......',
  '..TTPP..~~~~~~~~............PP.PT.~~~~~~~~P..P..',
  'TTTTP...~~~~~~~~....P.....T.PPPTT.......~~P.PTP.',
  '....PTT..~~~~~~~.......TT...T.TTPPTTPT..~~T.PTTT',
  '...T.T...................T...P.TTTTP.TPT~~..TTT.',
  '....T.P.........PPP............PT.PTTT..~~.PPPT.',
  '..T...T..........T.....T..........TT...~~PTPPT..',
  '...........PTTTT.P.T.....T.....T.PT....~~..TTP..',
  'TT..........PPTT..TTT............T....~~...TTT..',
  '.T...T.........T.TT...................~~..T.PT..',
  '...TT................................~~..TT.P...',
];

/** As letras do mapa que são árvores, e a espécie de cada uma. */
const TREE_KINDS = { P: 'pine', C: 'palm', T: 'other' } as const;

export type TreeKind = (typeof TREE_KINDS)[keyof typeof TREE_KINDS];

/** O terreno do tile (x, y). Fora do mapa desenhado, é grama. */
export function terrainAt(x: number, y: number): Terrain {
  if (!isInsideMap(MAP_SIZE, x, y)) return 'grass';
  const symbol = TERRAIN_ROWS[y]?.[x];
  if (symbol === '~') return 'water';
  return treeKindAt(x, y) ? 'tree' : 'grass';
}

/** A espécie da árvore do tile (x, y), ou null se não há árvore. Só muda o desenho: para as regras, toda árvore é igual. */
export function treeKindAt(x: number, y: number): TreeKind | null {
  const symbol = isInsideMap(MAP_SIZE, x, y) ? TERRAIN_ROWS[y]?.[x] : undefined;
  return symbol === 'P' || symbol === 'C' || symbol === 'T' ? TREE_KINDS[symbol] : null;
}
