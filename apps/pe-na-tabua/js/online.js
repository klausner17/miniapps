// A corrida vista deste aparelho: o meu carro e simulado aqui, sem atraso, e os
// outros sao levados da ultima noticia que o servidor deu ate o instante de agora.
import * as C from "./corrida.js";

export class CorridaOnline {
  constructor(sala) {
    this.sala = sala; const meu = sala.state.carros.get(sala.sessionId);
    this.pista = C.montarPista(C.PISTAS[sala.state.pista]);
    this.eu = C.criarCarro(this.pista, meu.vaga, { cor: meu.cor, mania: 0, mao: 1 });
    this.outros = new Map(); this.carros = [this.eu];
    this.base = performance.now() - sala.state.t * 1000; this.t = sala.state.t; this.rtt = Infinity;
    this.enviado = 0; this.perguntou = 0;
  }
  /** Relogio comum: vale a pergunta que foi e voltou mais rapido. */
  acertar(eco, t) {
    const agora = performance.now(), rtt = agora - eco;
    this.rtt = this.rtt * 1.05 + 0.1; // esquece aos poucos, para acompanhar mudanca de rede
    if (rtt <= this.rtt || this.rtt === Infinity) { this.rtt = rtt; this.base = agora - (t * 1000 + rtt / 2); }
  }
  quadro(agora) {
    if (agora - this.perguntou > (this.t < 0 ? 400 : 3000)) { this.perguntou = agora; this.sala.send("relogio", agora); }
    const certo = (agora - this.base) / 1000, d = certo - this.t;
    // Antes da largada acerta de uma vez; correndo, sem o tempo voltar.
    if (this.t < 0 ? Math.abs(d) > 0.02 : d > 0.15) this.t = certo;
    const estado = this.sala.state.carros;
    estado.forEach((e, id) => {
      if (id === this.sala.sessionId || !e.correndo) return;
      let c = this.outros.get(id);
      if (!c) { c = C.criarCarro(this.pista, e.vaga, { cor: e.cor, bot: e.bot, nome: e.nome }); this.outros.set(id, c); }
      c.estado = e;
    });
    for (const id of this.outros.keys()) if (!estado.has(id)) this.outros.delete(id);
    this.carros = [...this.outros.values(), this.eu];
    if (this.t > 0 && agora - this.enviado > 48) {
      this.enviado = agora; const c = this.eu;
      const sinais = (c.derrapando ? 1 : 0) | (c.turbo ? 2 : 0) | (c.fora ? 4 : 0) | (c.carga > 1.5 ? 16 : c.carga > 0.6 ? 8 : 0);
      this.sala.send("carro", [c.x, c.z, c.h, c.vx, c.vz, sinais, this.t]);
    }
  }
  passo(cmd) {
    const dt = C.PASSO; this.t += dt; if (this.t < 0) return;
    const c = this.eu, livre = c.chegou !== null;
    const k = livre ? C.pilotar(this.pista, c, this.carros, this.t) : cmd;
    if (livre && Math.hypot(c.vx, c.vz) > 24) k.gas = 0;
    C.andar(this.pista, c, k, dt);
    for (const o of this.outros.values()) { this.levar(o, dt); if (o.estado.online) C.empurrar(c, o); }
    C.contarVolta(c, this.pista.N, this.t);
  }
  levar(c, dt) {
    const e = c.estado, idade = e.online ? Math.max(0, Math.min(0.5, this.t - e.tc)) : 0, k = Math.min(1, dt * 9);
    const ax = e.x + e.vx * idade, az = e.z + e.vz * idade;
    c.vx = e.online ? e.vx : 0; c.vz = e.online ? e.vz : 0;
    c.x += c.vx * dt; c.z += c.vz * dt;
    if (Math.hypot(ax - c.x, az - c.z) > 12) { c.x = ax; c.z = az; } else { c.x += (ax - c.x) * k; c.z += (az - c.z) * k; }
    const dh = C.voltaAng(e.h - c.h) * k; c.h += dh; c.giro += (-dh / dt - c.giro) * k; c.volante = Math.max(-1, Math.min(1, c.giro));
    c.vel = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h);
    const s = e.sinais; c.derrapando = !!(s & 1); c.turbo = s & 2 ? 1 : 0; c.fora = !!(s & 4); c.carga = s & 16 ? 2 : s & 8 ? 1 : 0;
    c.i = ((Math.round(e.progresso) % this.pista.N) + this.pista.N) % this.pista.N;
    c.lado = -(c.x - this.pista.x[c.i]) * Math.cos(this.pista.ang[c.i]) + (c.z - this.pista.z[c.i]) * Math.sin(this.pista.ang[c.i]);
    c.progresso = e.progresso + (Math.hypot(c.vx, c.vz) * idade) / this.pista.esp; c.chegou = e.chegou >= 0 ? e.chegou : null;
  }
  ordem() { return C.classificar(this.carros); }
}
