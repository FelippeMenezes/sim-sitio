// Configuração do Vite: servidor de desenvolvimento (com proxy do WebSocket),
// alvo de compatibilidade do build e cabeçalhos de segurança. Os cabeçalhos
// valem no `vite preview` e viram o arquivo .htaccess usado pela Hostinger.

import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Repasse do Socket.IO para o servidor do jogo (porta 3000). O navegador fala
 * só com o Vite, então o celular não precisa enxergar a porta 3000.
 */
const proxy = {
  '/socket.io': { target: 'http://localhost:3000', ws: true },
};

/**
 * Content Security Policy: a lista do que a página pode carregar e de onde.
 * Se alguém conseguir injetar HTML ou JS (XSS), o navegador recusa scripts,
 * estilos e conexões que não venham das origens listadas.
 *
 * - script-src 'self': só os nossos arquivos JS, nada inline nem de CDN.
 * - connect-src: a própria origem e, em produção, o servidor do jogo
 *   (https para o Socket.IO e wss para o WebSocket).
 * - img-src/worker-src com blob: o PixiJS cria imagens e workers em memória.
 * - frame-ancestors 'none': ninguém coloca o jogo num iframe (clickjacking).
 *
 * No dev o Vite usa scripts inline para o hot reload e a CSP o quebraria,
 * por isso ela vale só no preview e no .htaccess (produção).
 */
function buildCsp(serverOrigin: string | null): string {
  const connect = ["'self'"];
  if (serverOrigin) connect.push(serverOrigin, serverOrigin.replace(/^http/, 'ws'));

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Cabeçalhos de segurança da versão de produção. */
function buildSecurityHeaders(serverOrigin: string | null): Record<string, string> {
  return {
    'Content-Security-Policy': buildCsp(serverOrigin),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}

/**
 * Gera o .htaccess que a Hostinger (Apache/LiteSpeed) lê para enviar os
 * cabeçalhos de segurança, forçar HTTPS e controlar o cache.
 *
 * Cache: os arquivos de /assets têm um "hash" no nome (index-CH2jyPYG.js), que
 * muda a cada build. Por isso podem ficar 1 ano no cache do navegador: em
 * máquina fraca e rede lenta, a segunda visita quase não baixa nada. Já o
 * index.html não pode ser guardado, senão o jogador fica preso na versão antiga.
 */
function hostingerHtaccess(headers: Record<string, string>): Plugin {
  const headerLines = Object.entries(headers)
    .map(([name, value]) => `  Header always set ${name} "${value}"`)
    .join('\n');

  const root = `# Gerado pelo vite.config.ts a cada build. Não edite à mão.
Options -Indexes

RewriteEngine On
RewriteCond %{HTTPS} !=on
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

<IfModule mod_headers.c>
${headerLines}
  Header always set Strict-Transport-Security "max-age=31536000"
  <Files "index.html">
    Header set Cache-Control "no-cache"
  </Files>
</IfModule>
`;

  const assets = `# Gerado pelo vite.config.ts. Arquivos com hash no nome: cache de 1 ano.
<IfModule mod_headers.c>
  Header set Cache-Control "public, max-age=31536000, immutable"
</IfModule>
`;

  return {
    name: 'sim-sitio-htaccess',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '.htaccess', source: root });
      this.emitFile({ type: 'asset', fileName: 'assets/.htaccess', source: assets });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Lê VITE_SERVER_URL dos arquivos .env* desta pasta.
  const env = loadEnv(mode, import.meta.dirname, 'VITE_');
  const serverOrigin = env.VITE_SERVER_URL ? new URL(env.VITE_SERVER_URL).origin : null;
  const securityHeaders = buildSecurityHeaders(serverOrigin);

  return {
    plugins: [react(), hostingerHtaccess(securityHeaders)],
    server: {
      // `host: true` expõe o Vite na rede local: dá para abrir no celular
      // pelo IP do computador (ex.: http://192.168.0.10:5173).
      host: true,
      port: 5173,
      proxy,
    },
    build: {
      // Computadores de caixa costumam ter navegador antigo: o Windows 7, por
      // exemplo, para no Chrome 109. O padrão do Vite 8 mira em navegadores de
      // 2023 para cá. Aqui mandamos converter a SINTAXE para navegadores de 2020.
      // Atenção: isso não cria APIs que não existem (polyfill). Se uma API nova
      // faltar, o erro aparece ao testar na máquina de verdade.
      target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
    },
    preview: {
      host: true,
      port: 4173,
      proxy,
      headers: securityHeaders,
    },
  };
});
