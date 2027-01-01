import { Room } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import * as C from "./corrida.js";

const Carro = schema({
  nome: t.string(), cor: t.uint8().default(0), bot: t.boolean().default(false), online: t.boolean().default(true),
  correndo: t.boolean().default(false), vaga: t.uint8().default(0),
  // x, z, h, vx, vz valem para o instante tc da corrida
  x: t.float32().default(0), z: t.float32().default(0), h: t.float32().default(0),
  vx: t.float32().default(0), vz: t.float32().default(0), tc: t.float32().default(0),
  sinais: t.uint8().default(0), // 1 derrapando, 2 turbo, 4 fora, 8 e 16 carga
  progresso: t.float32().default(0), volta: t.uint8().default(0),
  chegou: t.float32().default(-1), melhor: t.float32().default(-1), lugar: t.uint8().default(0),
}, "Carro");
const Estado = schema({
  fase: t.string().default("sala"), // sala | corrida
  pista: t.uint8().default(0), nivel: t.uint8().default(1),
  dono: t.string().default(""), publica: t.boolean().default(true),
  auto: t.int8().default(-1),       // segundos ate largar sozinho, em sala publica
  t: t.float32().default(0),        // relogio da corrida; negativo = contagem
  carros: t.map(Carro),
}, "Estado");

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const novoCodigo = () => Array.from({ length: 5 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");
const LARGADA = -4.2, ESPERA_AUTO = 20, ESPERA_FIM = 30, CORRIDA_MAX = 360;
const VEL_MAX = 72; // turbo + folga, em m/s
const inteiro = (v, n) => Number.isInteger(v) && v >= 0 && v < n;

export class SalaCorrida extends Room {
  maxClients = 6;
  patchRate = 50;
  maxMessagesPerSecond = 60;

  messages = {
    pista: (c, v) => { if (this.manda(c) && inteiro(v, C.PISTAS.length)) this.state.pista = v; },
    nivel: (c, v) => { if (this.manda(c) && inteiro(v, C.NIVEIS.length)) this.state.nivel = v; },
    cor: (c, v) => { if (this.state.fase === "sala" && inteiro(v, 6) && !this.gente().some((g) => g.cor === v)) this.state.carros.get(c.sessionId).cor = v; },
    largar: (c) => { if (this.manda(c)) this.largar(); },
    relogio: (c, eco) => { if (typeof eco === "number") c.send("relogio", [eco, this.agora()]); },
    carro: (c, v) => this.mover(c, v),
  };

  async onCreate(options) {
    this.roomId = novoCodigo();
    this.fis = new Map(); // id -> carro na fisica
    this.auto = 0;
    const s = new Estado(); s.publica = options?.privada !== true; s.pista = Math.floor(Math.random() * C.PISTAS.length);
    this.state = s;
    this.setSimulationInterval((ms) => this.tick(ms / 1000), 1000 / 60);
    if (!s.publica) await this.setPrivate(true);
  }

  gente() { return [...this.state.carros.values()].filter((c) => !c.bot); }
  manda(client) { return this.state.fase === "sala" && client.sessionId === this.state.dono; }
  agora() { return this.state.fase === "corrida" ? (performance.now() - this.inicio) / 1000 : 0; }

  onJoin(client, { nome, cor } = {}) {
    const usadas = this.gente().map((g) => g.cor), livres = [0, 1, 2, 3, 4, 5].filter((c) => !usadas.includes(c));
    const c = new Carro();
    c.nome = (typeof nome === "string" ? nome.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 12) : "") || "Piloto";
    c.cor = livres.includes(cor) ? cor : livres[0];
    this.state.carros.set(client.sessionId, c);
    if (!this.state.dono) this.state.dono = client.sessionId;
    this.contarAuto();
  }
  onDrop(client) {
    const c = this.state.carros.get(client.sessionId); if (c) c.online = false;
    this.passarDono(); this.allowReconnection(client, 15);
  }
  onReconnect(client) {
    const c = this.state.carros.get(client.sessionId); if (c) c.online = true;
    this.passarDono();
  }
  onLeave(client) {
    this.state.carros.delete(client.sessionId); this.fis.delete(client.sessionId);
    this.passarDono(); this.contarAuto();
  }
  passarDono() {
    const s = this.state; if (s.carros.get(s.dono)?.online) return;
    s.dono = [...s.carros].find(([, c]) => !c.bot && c.online)?.[0] ?? "";
  }
  /** Sala publica com 2 ou mais pessoas larga sozinha. */
  contarAuto() {
    const s = this.state, liga = s.publica && s.fase === "sala" && this.gente().length >= 2;
    if (!liga) { this.auto = 0; s.auto = -1; } else if (!this.auto) { this.auto = ESPERA_AUTO; s.auto = ESPERA_AUTO; }
  }
  onBeforeShutdown() { this.broadcast("reinicio"); this.clock.setTimeout(() => this.disconnect(), 1500); }

  largar() {
    const s = this.state;
    for (const [id, c] of s.carros) if (c.bot) s.carros.delete(id);
    this.pista = C.montarPista(C.PISTAS[s.pista]); this.fis.clear(); this.feito = 0; this.primeiro = null;
    // Pessoas na frente, em ordem sorteada; computador atras, com as cores que sobraram.
    const gente = [...s.carros].map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
    const cores = [0, 1, 2, 3, 4, 5].filter((c) => !gente.some(([, g]) => g.cor === c));
    gente.forEach(([id, c], vaga) => { c.vaga = vaga; this.fis.set(id, C.criarCarro(this.pista, vaga)); });
    for (let i = 0; gente.length + i < 6; i++) {
      const c = new Carro(); c.bot = true; c.nome = "Robô " + (i + 1); c.cor = cores[i]; c.vaga = gente.length + i;
      s.carros.set("bot" + i, c); this.fis.set("bot" + i, C.criarBot(this.pista, c.vaga, i, C.NIVEIS[s.nivel]));
    }
    for (const [id, c] of s.carros) { const f = this.fis.get(id); f.tc = 0; Object.assign(c, { correndo: true, chegou: -1, melhor: -1, lugar: 0, volta: 0, sinais: 0 }); this.publicar(c, f, 0); }
    this.inicio = performance.now() - LARGADA * 1000;
    s.t = LARGADA; s.auto = -1; this.auto = 0; s.fase = "corrida";
    if (s.publica) this.lock();
  }

  publicar(c, f, tc) {
    c.x = f.x; c.z = f.z; c.h = f.h; c.vx = f.vx; c.vz = f.vz; c.tc = tc; c.progresso = f.progresso; c.volta = f.volta;
    if (f.chegou !== null) c.chegou = f.chegou;
    if (f.voltas.length) c.melhor = Math.min(...f.voltas);
  }

  /** v = [x, z, h, vx, vz, sinais, tc]. O servidor confere a velocidade e conta as voltas. */
  mover(client, v) {
    const s = this.state, c = s.carros.get(client.sessionId), f = this.fis.get(client.sessionId);
    if (s.fase !== "corrida" || !f || !Array.isArray(v) || v.length !== 7 || !v.every(Number.isFinite)) return;
    const [x, z, h, vx, vz, sinais, tc] = v, agora = this.agora(), dt = tc - f.tc;
    if (tc < 0 || dt <= 0 || tc > agora + 0.25) return;
    const parado = Math.hypot(vx, vz) < 1, d = Math.hypot(x - f.x, z - f.z);
    // parado: "voltar a pista" anda ate a largura da quadra de uma vez
    const novo = { x, z, i: f.i, progresso: f.progresso };
    C.localizar(this.pista, novo, Math.ceil(Math.min(60, dt * VEL_MAX / 2)) + 4);
    if (d > dt * VEL_MAX + 3 + (parado ? C.MURO : 0) || Math.abs(novo.lado) > C.MURO + 1 || Math.hypot(vx, vz) > VEL_MAX) {
      return client.send("volta", [f.x, f.z, f.h, f.i, f.progresso]);
    }
    const antes = f.progresso, tAntes = f.tc;
    Object.assign(f, novo, { h, vx, vz, tc });
    // Tempo exato de cruzar a linha, entre as duas mensagens; atrasar o proprio relogio nao ajuda.
    const linha = (f.volta + 1) * this.pista.N, k = f.progresso > antes ? Math.max(0, Math.min(1, (linha - antes) / (f.progresso - antes))) : 1;
    C.contarVolta(f, this.pista.N, Math.max(tAntes + dt * k, agora - 0.5));
    c.sinais = sinais & 31;
    this.publicar(c, f, tc);
  }

  tick(dt) {
    const s = this.state;
    if (s.fase === "sala") {
      if (this.auto > 0) { this.auto -= dt; s.auto = Math.max(0, Math.ceil(this.auto)); if (this.auto <= 0) this.largar(); }
      return;
    }
    const t = this.agora(); s.t = t;
    if (t <= 0) return;
    const pessoas = [...s.carros].filter(([id, c]) => !c.bot && this.fis.has(id));
    for (const [id, c] of pessoas) this.fis.get(id).sumido = !c.online;
    const ref = pessoas.reduce((a, [id]) => a + this.fis.get(id).progresso, 0) / (pessoas.length || 1);
    const todos = [...this.fis.values()], nivel = C.NIVEIS[s.nivel];
    let n = 0;
    for (; this.feito < t && n < 60; this.feito += C.PASSO, n++) for (const f of todos) if (f.bot) {
      C.andarBot(this.pista, f, todos, this.feito, nivel, ref, C.PASSO); C.contarVolta(f, this.pista.N, this.feito);
    }
    if (n === 60) this.feito = t; // servidor engasgou: nao tenta recuperar tudo
    for (const [id, f] of this.fis) if (f.bot) { const c = s.carros.get(id); this.publicar(c, f, this.feito); c.sinais = f.fora ? 4 : 0; }

    const chegaram = pessoas.filter(([id]) => this.fis.get(id).chegou !== null);
    if (chegaram.length && this.primeiro === null) this.primeiro = t;
    const acabou = !pessoas.length || (chegaram.length === pessoas.length && t > this.ultimaChegada(pessoas) + 2.5) ||
      (this.primeiro !== null && t > this.primeiro + ESPERA_FIM) || t > CORRIDA_MAX;
    if (acabou) this.encerrar();
  }
  ultimaChegada(pessoas) { return Math.max(...pessoas.map(([id]) => this.fis.get(id).chegou)); }

  encerrar() {
    const s = this.state, ids = new Map([...this.fis].map(([id, f]) => [f, id]));
    C.classificar(this.fis.values()).forEach((f, i) => { const c = s.carros.get(ids.get(f)); if (c) c.lugar = i + 1; });
    for (const c of s.carros.values()) c.correndo = false;
    s.fase = "sala"; if (s.publica) this.unlock();
    this.contarAuto();
  }
}
