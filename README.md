# Sim Sítio

City builder isométrico para navegador (desktop e celular). A cidade evolui da Idade da Pedra ao futuro distópico, e jogadores podem atacar ou cooperar com outras cidades em tempo real.

**Estado atual:** MVP single-player, só a era medieval.

## Stack

- **packages/shared:** tipos, catálogo de construções e o protocolo de rede (com validação via zod). Usado pelos dois lados.
- **apps/server:** Node + Fastify + Socket.IO + Prisma 7 + PostgreSQL. Roda a simulação.
- **apps/web:** React + Vite (interface) + PixiJS (mapa isométrico em WebGL).

## Como rodar

Pré-requisitos: Node 22+ e Docker.

```sh
npm install
cp apps/server/.env.example apps/server/.env   # se ainda não existir
npm run db:up        # Postgres no Docker, porta 5433
npm run db:migrate   # cria as tabelas

# em dois terminais:
npm run dev:server   # http://localhost:3000
npm run dev:web      # http://localhost:5173
```

**Testar no celular:** com o celular na mesma rede Wi-Fi, abra `http://<IP-do-computador>:5173`. O Vite mostra o IP ao iniciar.

Outros comandos:

```sh
npm run build -w @sim-sitio/web && npm run preview -w @sim-sitio/web
                     # build de produção em http://localhost:4173, com CSP ativa
npm test             # testes (vitest)
npm run typecheck    # confere os tipos dos 3 pacotes
npm run art          # refaz as imagens do mapa (só depois de mexer em apps/web/art)
npm run db:down      # para o Postgres
```

## Publicar

Tudo nos planos grátis:
- **Visual (`apps/web`):** arquivos estáticos em qualquer hospedagem que aceite `.htaccess` (hoje, um subdomínio na Hostinger). O build gera o `.htaccess` com os cabeçalhos de segurança.
- **Servidor (`apps/server`):** Render, plano Free, configurado pelo `render.yaml`.
- **Banco:** Postgres no Neon, plano Free.
- **Variáveis:**
  - servidor: `DATABASE_URL`, `ALLOWED_ORIGINS` (obrigatória em produção), `NODE_ENV=production`;
  - front, no build: `VITE_SERVER_URL`.

  Veja os arquivos `.env.example`.

## Arquitetura

**Servidor autoritativo.** O navegador só envia intenções (`city:build`, `city:demolish`, `city:assignJob`, `city:sendToWork`) e desenha o que recebe. Todas as regras e validações rodam no servidor, então o jogador não consegue trapacear pelo DevTools.

**Cidades em memória, banco como "lugar de dormir".**
- O `CityManager` mantém as cidades ativas na memória e roda um tick a cada 2s.
- Salva no Postgres a cada 15 ticks e ao desligar (SIGINT/SIGTERM).
- Se o processo cair de repente, perde-se até 30s de jogo.

**Lógica de jogo em funções puras.**
- `commands.ts`, `jobs.ts` e `simulation.ts` recebem estado e devolvem estado novo, sem banco nem rede.
- Isso facilita testar e permite salvar de forma assíncrona sem copiar nada.

**Regras dos moradores.**
- Com 10 de comida no estoque e vaga em alguma casa, chega 1 morador a cada 5 minutos. Cabem 5 por casa.
- Cada morador consome 10 de comida por dia (24 horas de cidade ativa).
- O jogador escolhe a função de cada um (fazenda ou serraria) e pode trocar. O servidor escolhe o local mais perto com vaga e com estrada até a casa. Sem estrada, ele não sai de casa.
- Também dá para pegar o morador com o mouse ou o dedo e soltar na fazenda ou serraria. Aí quem escolhe o local é o jogador; o servidor só confere a vaga e a estrada. Quem não tem trabalho espera na frente de casa.
- O turno dura 10 minutos desde a saída de casa, e o descanso, 2 minutos desde a saída do trabalho. A produção entra no fim do turno:
  - fazenda (10 vagas): 15 de comida e 1 de ouro por trabalhador;
  - serraria (5 vagas): 10 de madeira e 2 de ouro por trabalhador.
- Demolir uma casa manda embora quem mora nela. Perder o caminho ou o trabalho no meio do turno, ou trocar de função, perde o turno.
- Os números ficam em `packages/shared/src` (`city.ts`, `buildings.ts`, `residents.ts`).

**Mapa igual para todos.**
- O terreno (grama, rios, lagos e árvores) é um desenho em texto em `packages/shared/src/terrain.ts`. Para mudar o mapa, troque as letras (`P` é pinheiro, `C` é coqueiro, `T` são as outras árvores). Toda linha tem 48 letras.
- É constante do jogo: não vai para o banco nem para a rede.
- Não se constrói na água. Construir sobre uma árvore a remove, e ela volta se a construção for demolida.
- A cor do chão depende da distância até a água: verde-escuro até 5 tiles, verde médio até 13 e verde-claro depois disso. Em volta do mar há 1 tile de areia clara, e ali a conta começa onde ela acaba, com dois tons de marrom no lugar do verde-escuro e do verde médio. É só visual: na areia também se constrói. Pinheiro só cresce no verde-escuro, e coqueiro fica em volta do mar (é a única árvore na areia e no marrom mais claro).
- As árvores e a água são paradas, para não gastar processador.

**Rede econômica.**
- Estado completo só ao entrar ou reconectar.
- Depois disso, apenas `city:tick` (recursos), `city:tile` (um tile que mudou) e `city:residents` (a lista de moradores, só quando ela muda).

**Mobile.**
- Pointer Events: arrastar, pinça e toque.
- `100dvh` e safe-area para o iPhone.
- Manifest de PWA ("Adicionar à tela inicial").
- Reconexão automática, inclusive quando o servidor reinicia.

**Interface.**
- As construções, as árvores e os moradores são modelos 3D fotografados, no estilo dos jogos dos anos 2000. O chão e a estrada são desenhos simples.
- Os painéis HTML (HUD, dock de ferramentas, avisos) usam visual moderno: painéis escuros translúcidos, ícones SVG próprios e fonte do sistema.
- Acessibilidade:
  - contraste de texto ≥ 4.5:1;
  - alvos de toque ≥ 64px;
  - `aria-pressed` e `aria-live` para leitores de tela;
  - foco visível no teclado;
  - atalhos 1–6 e Esc;
  - respeita "reduzir movimento".

**Máquinas**
- Desenho sob demanda: o mapa só é redesenhado quando algo muda. Parado, a página não pede nenhum quadro (antes eram ~300 por segundo).
- Animações baratas: cada construção é um sprite com quadros prontos. Um relógio único troca os quadros (8 por segundo, 4 em máquina fraca) apenas do que está visível e para quando não há nada animado na tela. Com `prefers-reduced-motion`, nada se mexe. Casa, fazenda e serraria têm dois estados: vazias, ficam paradas; ocupadas, soltam fumaça, têm trigo ao vento e serram toras. A estrada e as árvores são paradas.
- Moradores na rua: cada um vai de casa ao trabalho e volta pela rota mais curta de estrada. A rota só é refeita quando o mapa ou os moradores mudam, e a posição sai de uma conta com o relógio da cidade, sem mensagens de rede por pessoa. Cada um anda em 4 direções, com passada de 4 quadros (2 em máquina fraca) que segue a distância andada, e leva a ferramenta na ida e a produção na volta. Aparecem no máximo 300 pessoas (100 em máquina fraca).
- 3D pré-renderizado: os modelos ficam em `apps/web/art`, e `npm run art` os fotografa com sol, sombra e luz do céu (um traçador de raios próprio, sem dependência). O resultado são 2 folhas de sprites em `apps/web/src/assets`, com cerca de 160 KB no total, que vão para o Git. O navegador só cola as fotos: não há motor 3D no jogo. Máquina fraca usa as folhas na metade do tamanho.
- O chão é dividido em blocos de 8×8 tiles, e o que está fora da tela não é desenhado.
- WebGL quando disponível. Sem WebGL, ou com WebGL emulado por software, usa Canvas 2D.
- Modo leve automático (2 núcleos ou ≤ 2 GB de RAM, ou sem WebGL): painéis opacos, sem desfoque nem animações, resolução 1×.
- O zod não vai para o navegador: os schemas ficam em `@sim-sitio/shared/schemas`, só no servidor.
- Build mira em navegadores de 2020 (Chrome 87, Firefox 78, Safari 14).
- Parâmetros de URL para testar e dar suporte: `?render=canvas`, `?render=webgl`, `?leve`.
- Em dev, `__simSitio.renderCount` no console mostra quantos quadros foram desenhados.

**Segurança no navegador.**
- O build de produção é servido com CSP restritiva (`script-src 'self'`, sem `unsafe-eval`, sem terceiros), `nosniff`, `no-referrer` e bloqueio de iframe. Veja `apps/web/vite.config.ts`.
- No deploy, o servidor que hospedar os arquivos precisa enviar os mesmos cabeçalhos.
- O PixiJS roda sem `eval` graças ao import de `pixi.js/unsafe-eval`, em `IsoRenderer.ts`.


