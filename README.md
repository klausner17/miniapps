# miniapps

Mini apps estaticos (HTML/JS sem build), cada um numa pasta de `apps/`,
servidos juntos por um nginx em `klausner.site/app/miniapps/`. App que precisa
de servidor (jogo online) tem tambem uma pasta em `servers/`.

```
apps/
├── index.html          # lista dos apps
├── blocaria/           # jogo: mundo 3D de blocos para construir com amigos
├── cego-mudo-tradutor/ # jogo: labirinto em equipe, 3 pessoas e 1 celular
├── pe-na-tabua/        # jogo: corrida de carros 3D online, ate 6 pessoas
├── audio-reverso/      # jogo: imitar uma frase ouvida ao contrario
└── pong/               # jogo: Pong online para duas pessoas
servers/
├── blocaria/           # servidor do blocaria (Colyseus + SQLite)
├── pe-na-tabua/        # servidor do pe-na-tabua (Colyseus)
└── pong/               # servidor Colyseus do pong (Node)
```

## App novo

1. Pasta `apps/<nome>/` com um `index.html` (links relativos: o app roda em
   `/app/miniapps/<nome>/`).
2. Link na `apps/index.html`.
3. Deploy (abaixo). Nada muda no Caddy nem no compose.

## Rodar local

```bash
docker build -t miniapps . && docker run --rm -p 8099:80 miniapps
# http://localhost:8099/app/miniapps/
```

Com o pong online junto (dois containers na mesma rede):

```bash
docker network create jogos
docker build -t miniapps-pong servers/pong
docker run -d --rm --name miniapps-pong --network jogos miniapps-pong
docker run --rm -p 8099:80 --network jogos miniapps
```

Blocaria: igual, com `servers/blocaria`, nome `miniapps-blocaria` e
`-v blocaria:/dados` para guardar os mundos.

Testes dos servidores: `npm ci && npm test` dentro de `servers/<nome>`.

O microfone so funciona em `localhost` ou HTTPS.

## Producao

Como roda na VPS (compose, rede, Caddy) fica no repo `vps-infra`, pasta
`miniapps/`. Na VPS, com este repo em `~/repos/miniapps`:

```bash
cd ~/repos/miniapps && git pull
cd ~/repos/vps-infra/miniapps && docker compose up -d --build
```
