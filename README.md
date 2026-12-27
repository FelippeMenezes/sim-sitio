<div align="center">
  <img src="apps/web/public/icon.svg" width="96" alt="Ícone do Sim Sítio: uma casa de telhado vermelho">
  <h1>Sim Sítio</h1>
  <p><strong>O sonho de largar tudo e ir morar no sítio, agora sem boleto e sem carrapato.</strong></p>
  <p>Um city builder isométrico para jogar no navegador, com o charme dos jogos dos anos 2000.<br>Leve que nem prosa na varanda: roda até naquele computador que já devia estar aposentado.</p>
</div>

<img width="1920" height="1006" alt="image" src="https://github.com/user-attachments/assets/6b85e73a-a033-496a-b590-719a158bfe17" />

<img width="1920" height="1006" alt="image" src="https://github.com/user-attachments/assets/adbf9960-b18b-4fe8-beea-7ddf6b12ef40" />

## Pode entrar, a porteira tá aberta

Você acaba de ganhar um pedaço de terra, umas moedas e nenhum juízo. Daqui para a frente é com você:

- **Abra as estradas.** Sem estrada, ninguém sai de casa para trabalhar. E olha que aqui nem atola quando chove.
- **Levante as casas.** Cabem 5 moradores em cada uma. É apertado, mas em casa de sítio sempre cabe mais um. Aqui, não: são 5 mesmo.
- **Encha a despensa.** Com comida no estoque e vaga em casa, chega gente nova a cada 5 minutos. Igual parente em feriado, só que esses trabalham.
- **Distribua o serviço.** Escolha a função de cada um na lista, ou pegue o cabra pelo cangote e solte na roça. Ele esperneia, mas vai.
- **Toque a produção.** A fazenda dá comida, a serraria dá madeira, e as duas dão um dinheirinho.
- **Aproveite a vista.** Tem rio, tem lagoa, tem mata e tem até praia com coqueiro. Sítio com praia: o corretor nem acreditou.

Funciona no computador e no celular, sem instalar nada. Só não funciona onde não pega sinal, como todo sítio que se preze.

> **A obra não acabou.** Como toda reforma de sítio, esta também está "quase pronta". Hoje o jogo tem um jogador e a era medieval. O plano é ir da Idade da Pedra a um futuro distópico, com vizinhos que ajudam no mutirão ou brigam por causa da cerca, em tempo real.

## Monte o seu sítio

Antes de capinar, separe as ferramentas: **Node 22 ou mais novo** e **Docker**.

```sh
npm install                                      # traz as ferramentas do galpão
cp apps/server/.env.example apps/server/.env     # pega a chave da porteira
npm run db:up                                    # abre o paiol (o banco de dados)
npm run db:migrate                               # arruma as prateleiras (as tabelas)
```

Depois, em dois terminais:

```sh
npm run dev:server   # acorda o caseiro
npm run dev:web      # abre a janela da varanda
```

Passe um café e abra **http://localhost:5173**. Para jogar no celular, use a mesma rede Wi-Fi e o endereço de rede que o segundo comando mostra.

## Do que o sítio é feito

- **A fachada (interface):** React e Vite
- **O terreno (mapa):** PixiJS, com WebGL. Se a máquina não aguentar, vai de Canvas 2D, que é o fogão a lenha: antigo, mas nunca deixou ninguém com fome
- **O caseiro (servidor):** Node, Fastify e Socket.IO
- **O paiol (banco):** PostgreSQL e Prisma
- **A cerca (para nada fugir):** TypeScript, com testes em Vitest

## Como a roça funciona por dentro

- **Quem manda é o caseiro** (*servidor autoritativo*). O navegador só manda a intenção, como `city:build`: "posso fazer uma casa aqui?". O servidor confere o pedido com **zod**, vê se o terreno está livre, cobra e só então libera. Mexer no DevTools para enganar o caseiro não adianta: ele está aqui há mais tempo que você.
- **Pedir demais também não adianta** (*rate limiting*). Cada jogador tem um balde de fichas (*token bucket*): 10 pedidos de uma vez, depois 5 por segundo. Acabou a ficha, espera o balde encher, igual fila de pastel na quermesse.
- **O caseiro tem boa memória, mas anota** (*estado em memória com snapshot*). O `CityManager` guarda as cidades ativas na memória e roda um **tick** a cada 2 segundos. A cada 15 ticks, passa tudo para o caderno, que é o **PostgreSQL**. Quando mandam fechar o sítio (`SIGTERM`), ele salva antes de apagar a luz.
- **As regras são receita de vó** (*funções puras e estado imutável*). Mesmos ingredientes, mesmo bolo. `commands.ts` e `simulation.ts` recebem um `CityState` e devolvem outro, sem tocar no banco nem na rede. Por isso são testadas no **Vitest** sem nenhum mock.
- **Só se conta a novidade** (*atualização por deltas via WebSocket*). O `city:state` traz a cidade inteira quando você chega ou reconecta. Depois, o **Socket.IO** leva só o que mudou: `city:tick`, `city:tile` e `city:residents`. É que nem fofoca boa: curta e direto ao ponto.
- **Todo mundo fala a mesma língua** (*contrato tipado*). Os eventos ficam em `packages/shared`, e o **TypeScript** confere os dois lados. Se a varanda mudar o combinado sem avisar o caseiro, o `npm run typecheck` dedura.
- **O 3D já vem de marmita** (*sprites pré-renderizados*). Um **ray tracer** próprio, em `apps/web/art`, fotografa os modelos e monta as folhas de sprites (*sprite sheets*). O **PixiJS** só esquenta e serve: não há motor 3D no navegador.
- **Sem serviço, todo mundo descansa** (*renderização sob demanda*). Nada de `requestAnimationFrame` rodando à toa: o mapa só é redesenhado quando algo muda, e o que está fora da tela nem entra na conta (*culling*). Sem **WebGL**, vai de **Canvas 2D**, e máquina fraca entra sozinha no modo leve.

### Onde fica cada coisa

```
apps/web          a varanda: interface e mapa
apps/web/art      o ateliê: modelos 3D que viram as imagens do jogo
apps/server       a casa do caseiro: regras, simulação e banco
packages/shared   o galpão: tipos, custos, mapa e protocolo usados pelos dois lados
```

### Quer mexer no terreno?

O mapa é um desenho em texto, em `packages/shared/src/terrain.ts`. São 48 linhas de 48 letras, e cada letra é um pedaço de chão:

- `.` terra
- `~` água
- `P` pinheiro
- `C` coqueiro
- `T` outras árvores

A regra é uma só: **troque** letras, sem apagar nem inserir. Tirar uma letra é tirar um mourão da cerca: o resto da fila anda, e o rio vai parar na terra do vizinho.

A cor do chão é calculada pela distância até a água. Depois de mexer, rode `npm test`, que é o agrimensor conferindo a medida.

## Serviço do dia a dia

```sh
npm test             # vê se a cerca está de pé (roda os testes)
npm run typecheck    # confere se cada coisa está no seu lugar (os tipos)
npm run art          # refaz as imagens, depois de mudar apps/web/art
npm run build:web    # deixa o sítio pronto para visita (versão de produção)
npm run db:down      # fecha o paiol (para o banco)
```

Para ver a versão de produção em `http://localhost:4173`, rode `npm run preview -w @sim-sitio/web` depois do build.

Para sentir o jogo em um computador cansado de guerra, abra com `?render=canvas&leve` no fim do endereço.

## Para receber visita (publicação)

- **Interface:** arquivos estáticos em uma hospedagem que aceite `.htaccess`. O build já gera esse arquivo com os cabeçalhos de segurança; em outro tipo de hospedagem, configure os mesmos cabeçalhos.
- **Servidor:** Render, configurado pelo `render.yaml`.
- **Banco:** PostgreSQL no Neon.

As variáveis de ambiente estão explicadas nos arquivos `.env.example`. Em produção, `ALLOWED_ORIGINS` é obrigatória: é a lista de quem pode passar da porteira, e sem ela o servidor não inicia.

Quando o mapa mudar, publique a interface e o servidor juntos. Senão, o jogador vê terra firme onde o caseiro jura que é lagoa.

---

<div align="center">
  <p>Feito com café coado e teimosia. Volte sempre, e feche a porteira ao sair. 🐄</p>
</div>
