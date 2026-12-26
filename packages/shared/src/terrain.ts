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
 * Uma linha por `y`, uma letra por `x`: `.` grama, `~` água, `T` árvore.
 * O centro fica livre, porque é onde a câmera abre e a cidade começa.
 */
export const TERRAIN_ROWS: readonly string[] = [
  '...T..T.~............................~~....T....',
  '.T.T.T..~..T.T.TT.T...................~~........',
  'T.TTTT..~~..T....T..............T.....~~........',
  '.TTT..T..~.....T.T............T....T...~~.......',
  '.T.TTTT..~...TTTTTTTT......T...........~~.......',
  'T.TTTTT..~..TTT.TTT......TTTTT..........~~TTTT..',
  'T.TT.TT..~..TTT..TTTT.....TTTTT.........~~.T...T',
  '.T.T.....~....TTTTT.......TTTTT.........~~TTTT..',
  '.T.......~T....T.......T.TT.TT.T........~~.TT.T.',
  '........~~....T.TTTT.......TTTT.........~~...TTT',
  '.....~~~~~~~~...T..........TT...........~~T..TT.',
  '.....~~~~~~~~~~.....T........T.........~~..TTT..',
  '.....~~~~~~~~~~...TTTT..........TT.....~~..T....',
  '.....~~~~~~~~~~TT...TT........TTTT.....~~...T...',
  '.....~~~~~~~~~....TTT.T..T....TTT.....~~......T.',
  '......~~~~~~~.......TTT......TTT....T~~.........',
  '.......~~~~~.......T.........T..TT...~~.........',
  '........~~~.........T.T........T....~~.........T',
  '...T................................~~..........',
  '...................................~~...........',
  '...T...............................~~.......T...',
  '....T.............................~~.......T.TT.',
  'TT..T.....T.......................~~....TTTTT...',
  '..TTTT..T.........................~~.....TTTTTTT',
  'TTT.TT..T.TT......................~~......TT.T.T',
  'T.TTTTT.T.T..T....................~~.....T.TT...',
  'TT.TT....TTTTTT...................~~.....TTT.TT.',
  '.T...T....TTTT.....................~~...TT.TT.T.',
  '.........T.TT......................~~.......T.T.',
  '.........TT.T.......................~~..........',
  '..........T.........................~~..........',
  '.....................................~~~..T.....',
  '...................................~~~~~~.......',
  '..........T...T...................~~~~~~~.......',
  '.......T..........T..............~~~~~~~~~....T.',
  '.........T..~~..............T...~~~~~~~~~~......',
  '..........~~~~~..........TTTT.T.~~~~~~~~~~....T.',
  '.........~~~~~~~........TTTTT..T~~~~~~~~~~......',
  '........~~~~~~~~..........T.TT.T..~~~~~~~~...T..',
  '..T.....~~~~~~~~..........T.TTTTT.......~~..TTTT',
  '...T.....~~~~~~~.....T.TT.TTT...TT......~~T.T..T',
  '...T..................T.TTTTTT..T.......~~...TTT',
  '...TT............TT.TTTT.TTTTTTT........~~.TTTTT',
  '..T...T..........T..TTT.TTTTTTTT...T...~~.T.T.TT',
  'TTTT.T...........T.T..TT...T..TT.......~~..TT...',
  '.TT..T............TTT.T...............~~........',
  '.T.TTT...........T..T.................~~.....T..',
  '.T...T.............T..T..............~~.........',
];

/** O terreno do tile (x, y). Fora do mapa desenhado, é grama. */
export function terrainAt(x: number, y: number): Terrain {
  if (!isInsideMap(MAP_SIZE, x, y)) return 'grass';
  const symbol = TERRAIN_ROWS[y]?.[x];
  return symbol === '~' ? 'water' : symbol === 'T' ? 'tree' : 'grass';
}
