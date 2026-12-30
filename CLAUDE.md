# CLAUDE.md

Mini apps estaticos (HTML, CSS e JS num `index.html` por app, sem build nem
framework), servidos juntos por nginx em `klausner.site/app/miniapps/`.

## Estrutura

- `apps/index.html`: home com a lista de apps (array `apps` no script).
- `apps/<nome>/index.html`: um app. Links relativos (roda em `/app/miniapps/<nome>/`).
- `servers/<nome>/`: servidor de um app online, com Dockerfile proprio. Hoje so o
  `pong` (Colyseus, sem banco). O nginx repassa `/app/miniapps/pong/ws/` para o
  container `miniapps-pong:2567`.
- `Dockerfile` + `nginx.conf`: imagem servida na VPS. `Permissions-Policy` libera so o microfone.
- Como roda na VPS (compose, rede, Caddy): repo `vps-infra`, pasta `miniapps/`.

## App novo

1. Pasta `apps/<nome>/` com `index.html`.
2. Cartao na `apps/index.html` (nome, descricao, etiquetas, cor e desenho em SVG).
3. Nada muda no Dockerfile, no compose nem no Caddy. App com servidor: pasta em
   `servers/`, `location` no `nginx.conf` e um servico no compose do `vps-infra`.

## Convencoes

- Textos em portugues do Brasil.
- Visual neobrutalista: fundo amarelo `#ffe14d`, cartoes brancos, bordas pretas
  de 3px, sombra dura `5px 5px 0 #111`, botoes rosa `#ff6bcb`, ciano `#4dd9ff`
  e lima `#a3ff5c` que afundam ao clicar; titulos Archivo 900, texto Space Grotesk.
- Tudo roda no navegador: nenhum dado sai do aparelho de quem usa. Excecao: jogos
  online (`servers/`), que avisam isso na tela e nao gravam nada.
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

## Deploy (na VPS, a mao)

```bash
cd ~/repos/miniapps && git pull
cd ~/repos/vps-infra/miniapps && docker compose up -d --build
```
