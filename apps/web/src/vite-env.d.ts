// Tipos das variáveis de ambiente que o Vite injeta no código do navegador.
// Só variáveis com prefixo VITE_ chegam aqui, e elas ficam PÚBLICAS no JS:
// nunca coloque segredo numa VITE_.

/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Endereço do servidor do jogo em produção (ex.: https://sim-sitio.onrender.com). */
  readonly VITE_SERVER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
