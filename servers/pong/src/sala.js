import { Room } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import * as J from "./jogo.js";

const Jogador = schema({
  lado: t.uint8().default(0),
  y: t.float32().default(J.A / 2),
  pontos: t.uint8().default(0),
  online: t.boolean().default(true),
  revanche: t.boolean().default(false),
}, "Jogador");

const Bola = schema({
  x: t.float32().default(J.L / 2),
  y: t.float32().default(J.A / 2),
  vx: t.float32().default(0),
  vy: t.float32().default(0),
}, "Bola");

const Estado = schema({
  // esperando | contagem | jogando | fim
  fase: t.string().default("esperando"),
  contagem: t.uint8().default(0),
  vencedor: t.int8().default(-1),
  jogadores: t.map(Jogador),
  bola: t.ref(Bola),
}, "Estado");

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const novoCodigo = () =>
  Array.from({ length: 5 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");

export class SalaPong extends Room {
  maxClients = 2;
  patchRate = 1000 / 30;
  maxMessagesPerSecond = 120;

  messages = {
    // O cliente so diz ONDE quer a raquete; quem move, com limite, e o servidor.
    alvo: (client, y) => {
      if (typeof y !== "number" || !Number.isFinite(y)) return;
      if (this.alvos.has(client.sessionId)) this.alvos.set(client.sessionId, J.limitar(y, 0, J.A));
    },
    revanche: (client) => {
      const j = this.state.jogadores.get(client.sessionId);
      if (!j || this.state.fase !== "fim") return;
      j.revanche = true;
      const todos = [...this.state.jogadores.values()];
      if (todos.length === 2 && todos.every((x) => x.revanche)) this.novaPartida();
    },
  };

  async onCreate(options) {
    this.roomId = novoCodigo();
    this.alvos = new Map();
    this.tempo = 0;    // segundos que faltam na contagem
    this.saque = 0;    // para que lado vai o proximo saque
    const estado = new Estado();
    estado.bola = new Bola();
    this.state = estado;
    this.setSimulationInterval((ms) => this.tick(Math.min(ms, 50) / 1000), 1000 / 60);
    if (options?.privada === true) await this.setPrivate(true);
  }

  onJoin(client) {
    const ocupado = [...this.state.jogadores.values()].some((j) => j.lado === 0);
    const j = new Jogador();
    j.lado = ocupado ? 1 : 0;
    this.state.jogadores.set(client.sessionId, j);
    this.alvos.set(client.sessionId, J.A / 2);
    if (this.state.jogadores.size === 2) this.novaPartida();
  }

  // Caiu a conexao: segura a vaga e pausa a partida.
  onDrop(client) {
    const j = this.state.jogadores.get(client.sessionId);
    if (j) j.online = false;
    this.allowReconnection(client, 15);
  }

  onReconnect(client) {
    const j = this.state.jogadores.get(client.sessionId);
    if (j) j.online = true;
    // Volta com contagem, para ninguem ser pego de surpresa.
    if (this.state.fase === "jogando" || this.state.fase === "contagem") this.contar();
  }

  onLeave(client) {
    this.state.jogadores.delete(client.sessionId);
    this.alvos.delete(client.sessionId);
    for (const j of this.state.jogadores.values()) { j.pontos = 0; j.revanche = false; }
    this.state.fase = "esperando";
    this.state.vencedor = -1;
    J.centralizar(this.state.bola);
  }

  // Deploy: avisa antes de derrubar, para a tela explicar o que houve.
  onBeforeShutdown() {
    this.broadcast("reinicio");
    this.clock.setTimeout(() => this.disconnect(), 1500);
  }

  novaPartida() {
    for (const j of this.state.jogadores.values()) { j.pontos = 0; j.revanche = false; }
    this.state.vencedor = -1;
    this.saque = Math.random() < 0.5 ? 0 : 1;
    J.centralizar(this.state.bola);
    this.contar();
  }

  /** Contagem de 3 s. Se a bola ja estava em jogo, ela continua de onde parou. */
  contar(segundos = 3) {
    this.state.fase = "contagem";
    this.tempo = segundos;
    this.state.contagem = segundos;
  }

  tick(dt) {
    const s = this.state;
    const jogadores = [...s.jogadores];
    if (jogadores.some(([, j]) => !j.online)) return;

    const raquetes = [J.A / 2, J.A / 2];
    for (const [id, j] of jogadores) {
      j.y = J.moverRaquete(j.y, this.alvos.get(id), dt);
      raquetes[j.lado] = j.y;
    }

    if (s.fase === "contagem") {
      this.tempo -= dt;
      s.contagem = Math.max(0, Math.ceil(this.tempo));
      if (this.tempo <= 0) {
        s.fase = "jogando";
        if (s.bola.vx === 0) J.sacar(s.bola, this.saque);
      }
      return;
    }
    if (s.fase !== "jogando") return;

    const ponto = J.andarBola(s.bola, raquetes, dt);
    if (ponto === -1) return;

    const quem = jogadores.map(([, j]) => j).find((j) => j.lado === ponto);
    quem.pontos++;
    this.saque = 1 - ponto; // saca para quem levou o ponto
    J.centralizar(s.bola);
    if (quem.pontos >= J.PONTOS) {
      s.fase = "fim";
      s.vencedor = ponto;
    } else {
      this.contar(1);
    }
  }
}
