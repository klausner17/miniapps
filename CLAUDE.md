# CLAUDE.md

Mini apps estaticos (HTML, CSS e JS num `index.html` por app, sem build nem
framework), servidos juntos por nginx em `klausner.site/app/miniapps/`.

## Estrutura

- `apps/index.html`: home com a lista de apps (array `apps` no script).
- `apps/<nome>/index.html`: um app. Links relativos (roda em `/app/miniapps/<nome>/`).
- `servers/<nome>/`: servidor de um app online (Colyseus), com Dockerfile proprio.
  `pong` e `pe-na-tabua` nao tem banco; `blocaria` guarda os mundos em SQLite (`/dados`). O nginx
  repassa `/app/miniapps/<nome>/ws/` para o container `miniapps-<nome>:2567`.
- `Dockerfile` + `nginx.conf`: imagem servida na VPS. `Permissions-Policy` libera so o microfone.
- Como roda na VPS (compose, rede, Caddy): repo `vps-infra`, pasta `miniapps/`.

## App novo

1. Pasta `apps/<nome>/` com `index.html`.
2. Cartao na `apps/index.html` (nome, descricao, etiquetas, cor e desenho em SVG).
3. Nada muda no Dockerfile, no compose nem no Caddy. App com servidor: pasta em
   `servers/`, nome na `location` do `nginx.conf` e um servico no compose do `vps-infra`.

## Convencoes

- Textos em portugues do Brasil.
- Visual neobrutalista: fundo amarelo `#ffe14d`, cartoes brancos, bordas pretas
  de 3px, sombra dura `5px 5px 0 #111`, botoes rosa `#ff6bcb`, ciano `#4dd9ff`
  e lima `#a3ff5c` que afundam ao clicar; titulos Archivo 900, texto Space Grotesk.
- Tudo roda no navegador: nenhum dado sai do aparelho de quem usa. Excecao: jogos
  online (`servers/`), que avisam na tela o que passa pelo servidor e o que fica gravado.
- Precisa funcionar com 380px de largura, sem rolagem lateral.

## Testar

```bash
docker build -t miniapps . && docker run --rm -d --name mt -p 8099:80 miniapps
# http://localhost:8099/app/miniapps/
```

Se o Docker nao estiver rodando: `dockerd &`. Playwright e Chromium ja vem
instalados; para microfone use `--use-fake-ui-for-media-stream` e
`--use-fake-device-for-media-stream`. `espeak-ng -v pt-br -w x.wav "frase"` gera
vozes para testar apps de audio.

Pong: `cd servers/pong && npm ci && npm test`. As medidas da quadra se repetem em
`servers/pong/src/jogo.js` e `apps/pong/index.html`: mude nos dois. O SDK em
`apps/pong/vendor/` e copia de `@colyseus/sdk`: atualize junto com o servidor.

Pe na Tabua (`cd servers/pe-na-tabua && npm ci && npm test`): `corrida.js` (pistas,
fisica, robos) e IGUAL em `apps/pe-na-tabua/js/` e `servers/pe-na-tabua/src/`. Cada
aparelho simula o proprio carro; o servidor confere a velocidade, conta as voltas e
dirige os robos.

Blocaria (`cd servers/blocaria && npm ci && npm test`):

- `mundo.js` (blocos e geracao) e IGUAL em `apps/blocaria/js/` e
  `servers/blocaria/src/`: edite um e copie. So o que mudou no terreno vai para o
  banco, entao mexer na geracao altera os mundos ja existentes.
- O id de um bloco e a posicao dele em `BLOCOS` e fica gravado: bloco novo so no fim.
- `vendor/three-*.js` e um pacote so com as classes usadas, feito com esbuild
  (`export { ... } from "three"`, `--bundle --minify --format=esm`).

## Deploy (na VPS, a mao)

```bash
cd ~/repos/miniapps && git pull
cd ~/repos/vps-infra/miniapps && docker compose up -d --build
```
