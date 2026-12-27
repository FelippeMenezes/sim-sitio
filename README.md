<div align="center">
  <img src="apps/web/public/icon.svg" width="96" alt="Ícone do Sim Sítio: uma casa de telhado vermelho">
  <h1>Sim Sítio</h1>
  <p><strong>Construa sua vila medieval direto no navegador.</strong></p>
  <p>Um city builder isométrico, com o charme dos jogos dos anos 2000,<br>feito para rodar até em computador antigo.</p>
</div>

<img width="1905" height="1011" alt="image" src="https://github.com/user-attachments/assets/21256902-e219-4ea8-853d-2702468ddf94" />

## O jogo

Comece com um terreno vazio e algumas moedas. Erga casas, ligue tudo com estradas e veja os moradores saírem para trabalhar.

- **Construa:** estradas, casas, fazendas e serrarias.
- **Receba moradores:** com comida no estoque e vaga em casa, chega gente nova a cada 5 minutos.
- **Distribua o trabalho:** escolha a função de cada um na lista, ou pegue o morador com o mouse ou o dedo e solte no local.
- **Produza:** a fazenda rende comida, a serraria rende madeira, e as duas rendem ouro.
- **Explore o mapa:** rio, lagos, mata e uma praia com coqueiros.

Funciona no computador e no celular, sem instalar nada.

> **Em desenvolvimento.** Hoje o jogo tem um jogador e a era medieval. A ideia é ir da Idade da Pedra a um futuro distópico, com cidades que cooperam ou se atacam em tempo real.

## Rode no seu computador

Você precisa de **Node 22 ou mais novo** e **Docker**.

```sh
npm install
cp apps/server/.env.example apps/server/.env
npm run db:up        # inicia o banco
npm run db:migrate   # cria as tabelas
```

Depois, em dois terminais:

```sh
npm run dev:server
npm run dev:web
```

Abra **http://localhost:5173** e jogue. Para testar no celular, use a mesma rede Wi-Fi e o endereço de rede que o segundo comando mostra.

## Tecnologias

- **Interface:** React e Vite
- **Mapa:** PixiJS (WebGL, com Canvas 2D como alternativa)
- **Servidor:** Node, Fastify e Socket.IO
- **Banco:** PostgreSQL e Prisma
- **Em tudo:** TypeScript, com testes em Vitest

## Como funciona

- **O servidor manda.** O navegador só faz pedidos, como "construir uma casa aqui". Regras, custos e validações ficam no servidor, para ninguém trapacear.
- **A cidade vive na memória.** O servidor atualiza cada cidade ativa a cada 2 segundos e salva no banco a cada 30.
- **As regras são funções puras.** Recebem a cidade e devolvem uma nova, sem banco nem rede. Por isso são fáceis de testar.
- **A rede leva só o que mudou.** A cidade inteira só é enviada ao entrar ou reconectar.
- **O 3D já vem pronto.** Construções, árvores e moradores são modelos 3D transformados em imagens antes de o jogo ser publicado.
- **O mapa só é redesenhado quando algo muda.** Máquinas fracas entram sozinhas em um modo mais leve.

### Onde fica cada coisa

```
apps/web          interface e mapa
apps/web/art      modelos 3D que viram as imagens do jogo
apps/server       regras, simulação e banco
packages/shared   tipos, custos, mapa e protocolo usados pelos dois lados
```

### Editar o mapa

O mapa é um desenho em texto, em `packages/shared/src/terrain.ts`. Para mudá-lo, **troque** letras, sem apagar nem inserir: são 48 linhas de 48 letras.

- `.` terra
- `~` água
- `P` pinheiro
- `C` coqueiro
- `T` outras árvores

A cor do chão é calculada pela distância até a água. Depois de editar, rode `npm test`.

## Comandos úteis

```sh
npm test             # roda os testes
npm run typecheck    # confere os tipos
npm run art          # refaz as imagens, depois de mudar apps/web/art
npm run build:web    # gera a versão de produção
npm run db:down      # para o banco
```

Para conferir a versão de produção em `http://localhost:4173`, rode `npm run preview -w @sim-sitio/web` depois do build.

Para simular uma máquina fraca, abra o jogo com `?render=canvas&leve` no fim do endereço.

## Publicação

- **Interface:** arquivos estáticos em uma hospedagem que aceite `.htaccess`. O build já gera esse arquivo com os cabeçalhos de segurança; em outro tipo de hospedagem, configure os mesmos cabeçalhos.
- **Servidor:** Render, configurado pelo `render.yaml`.
- **Banco:** PostgreSQL no Neon.

As variáveis de ambiente estão explicadas nos arquivos `.env.example`. Em produção, `ALLOWED_ORIGINS` é obrigatória: sem ela, o servidor não inicia. Quando o mapa mudar, publique a interface e o servidor juntos.
