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
  '...T..T.~.......................TT...~~....T....',
  '.T.TTTT.~..T.T...................TTT..~~...T....',
  'T.TTTT..~~..T...................T.TT..~~.TTT....',
  '..T...T..~..T.TT..............T...TT...~~T..T...',
  '.T..TTT..~..TTTTTTTTT.............T.TT.~~TTTTT..',
  'T.T.TTT..~..TTT.TTT..........T....TTTT.T~~TTTTT.',
  '..TT.TT..~..TTTT.TTTT........T.......TT.~~TT.TTT',
  '.T.T.....~...TTTTTT.....................~~TTTT..',
  '.T....T..~T....TT.T....T................~~.TTTT.',
  '........~~....T.TTTT....................~~..TTT.',
  'TT...~~~~~~~~...TTT.....................~~TTTTT.',
  '..T..~~~~~~~~~~.TTTTT..................~~..TTT..',
  '..TT.~~~~~~~~~~.TTTTTT..........TT.....~~..T....',
  '..TT.~~~~~~~~~~TT.TTT...........TT.....~~...T...',
  '..T.T~~~~~~~~~..TTTTT...........T.....~~...T....',
  '..TT.T~~~~~~~...T...TT..............T~~.....T...',
  '.TTTT..~~~~~...T................TT...~~.T.T.T...',
  '.TTTTT..~~~..T........T........T....~~....TT...T',
  '..TTTT..T...TTTT....................~~.TTTT.....',
  '...T..T.TTTTTT.....................~~.....T.....',
  '......T.TTTTTTT....................~~.TTTT......',
  '........TT.TTT....................~~....TT......',
  '.T..T...TTT.......................~~..TTT..T....',
  '..T..T..T.........................~~..TTT.TTTT..',
  '.TT..T..T.TT......................~~...T..TT....',
  '..T..TT.T.T..T.................T..~~....T...T...',
  '....T....TTT.T....................~~.....T.T.T..',
  '..........T..T.................TT..~~...TT....T.',
  '.........T..T..................T...~~...........',
  '.........T.....................TT...~~....TT....',
  '..........T..T..................TT..~~......T...',
  '.........TTT.................T.TTT...~~~..T..T..',
  '.........TT....................TT.T~~~~~~.TT....',
  '.......TT.T...T.............T..T..~~~~~~~.......',
  '.......T..........T.........T.T..~~~~~~~~~....T.',
  '....TTTTTT..~~..............TT..~~~~~~~~~~......',
  '....T.T...~~~~~..........T.TT.T.~~~~~~~~~~....T.',
  '....TTT..~~~~~~~........TTTTT.TT~~~~~~~~~~......',
  '...TTT..~~~~~~~~............TT.TT.~~~~~~~~...T..',
  '...TT...~~~~~~~~....T.....T.TTTTT.......~~T.TTT.',
  '....TTT..~~~~~~~.......TT...T.TTTTTTTT..~~T.TTTT',
  '...T.T................T..T...T.TTTTT.TTT~~..TTT.',
  '...TT.T..........TT....T.......TT.TTTT..~~.TTTT.',
  '..T...T..........T................TT...~~.TTTT..',
  '.....T......TTTT.T.T..........TT.TT....~~..TTT..',
  '.TT.........TTTT..TTT............T....~~...TTT..',
  '.T...T...........T..T.................~~..T.TT..',
  '.....T.............T..T..............~~..TT.....',
];

/** O terreno do tile (x, y). Fora do mapa desenhado, é grama. */
export function terrainAt(x: number, y: number): Terrain {
  if (!isInsideMap(MAP_SIZE, x, y)) return 'grass';
  const symbol = TERRAIN_ROWS[y]?.[x];
  return symbol === '~' ? 'water' : symbol === 'T' ? 'tree' : 'grass';
}
