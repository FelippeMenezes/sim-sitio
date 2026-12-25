// Proteções de borda do servidor: quais sites podem abrir conexão com o jogo
// (origem) e quantos pedidos cada um pode fazer por segundo (rate limit).
// Funções puras e sem dependências, para serem fáceis de testar.

/**
 * Lê a variável ALLOWED_ORIGINS ("https://a.com,https://b.com") e devolve a
 * lista de origens permitidas. Devolve `null` quando a variável está vazia,
 * o que significa "aceitar qualquer origem": só pode acontecer em desenvolvimento.
 */
export function parseAllowedOrigins(value: string | undefined): string[] | null {
  const list = (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length > 0 ? list : null;
}

/**
 * Diz se uma conexão pode entrar, pela origem que o navegador informou.
 *
 * Por que isso importa? O navegador não aplica CORS a WebSocket. Sem esta
 * checagem, qualquer site aberto pelo jogador poderia conectar no nosso
 * servidor em nome dele ("Cross-Site WebSocket Hijacking").
 * Não é autenticação: um programa fora do navegador pode mentir a origem.
 */
export function isOriginAllowed(origin: string | undefined, allowed: string[] | null): boolean {
  if (allowed === null) return true;
  return origin !== undefined && allowed.includes(origin);
}

interface RateLimiterOptions {
  /** Quantos pedidos cabem de uma vez (rajada). */
  capacity: number;
  /** Quantos pedidos "voltam" por segundo. */
  refillPerSecond: number;
  /** Relógio injetável, para os testes controlarem o tempo. */
  now?: () => number;
}

/**
 * Cria um limitador do tipo "balde de fichas" (token bucket). Cada pedido gasta
 * uma ficha, e as fichas voltam aos poucos. Devolve uma função que diz se o
 * pedido pode passar (`true`) ou deve ser recusado (`false`).
 */
export function createRateLimiter({
  capacity,
  refillPerSecond,
  now = Date.now,
}: RateLimiterOptions): () => boolean {
  let tokens = capacity;
  let last = now();

  return function tryTake(): boolean {
    const current = now();
    tokens = Math.min(capacity, tokens + ((current - last) / 1000) * refillPerSecond);
    last = current;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
