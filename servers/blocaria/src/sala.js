import { Room, ServerError } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import * as M from "./mundo.js";

const Jogador = schema({
  nome: t.string(),
  cor: t.uint8().default(0),
  x: t.float32(), y: t.float32(), z: t.float32(),
  giro: t.float32().default(0),   // para os lados
  olhar: t.float32().default(0),  // para cima e para baixo
}, "Jogador");
const Estado = schema({ jogadores: t.map(Jogador) }, "Estado");

export const DIA = 1200;               // segundos de um dia inteiro
const PASSO_MAX = 9;                   // blocos por segundo, com folga sobre a corrida (6.4)
const EDICOES_MAX = 400_000;           // por mundo
const ABERTOS_MAX = 40;                // cada mundo aberto usa ~4 MB
const NOVOS_POR_HORA = 200;
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const sortear = (n) => Array.from({ length: n }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");

const abertos = new Set();
let novos = [];

/** Cria o mundo no banco e devolve o codigo. */
export function novoMundo(banco) {
  const agora = Date.now();
  novos = novos.filter((x) => agora - x < 36e5);
  if (novos.length >= NOVOS_POR_HORA) throw new ServerError(4290, "Muitos mundos novos agora. Tente mais tarde.");
  novos.push(agora);
  let codigo;
  do codigo = sortear(6); while (banco.mundo(codigo));
  banco.criarMundo(codigo, Math.floor(Math.random() * 2 ** 31));
  return codigo;
}

export const criarSala = (banco) => class SalaMundo extends Room {
  maxClients = 16;
  patchRate = 1000 / 15;
  maxMessagesPerSecond = 60;

  messages = {
    pronto: (client) => this.enviarMundo(client),
    andar: (client, p) => this.andar(client, p),
    bloco: (client, p) => this.trocar(client, p),
  };

  onCreate({ codigo } = {}) {
    const reg = typeof codigo === "string" && banco.mundo(codigo);
    if (!reg) throw new ServerError(4040, "Mundo não encontrado.");
    // Dois donos do mesmo mundo gravariam um por cima do outro.
    if (abertos.has(codigo)) throw new ServerError(4090, "Mundo reabrindo.");
    if (abertos.size >= ABERTOS_MAX) throw new ServerError(4290, "Servidor cheio. Tente mais tarde.");
    this.seed = reg.seed;
    this.mapa = M.gerar(reg.seed);
    this.mudancas = banco.mudancas(codigo);
    for (const [i, b] of this.mudancas) this.mapa[i] = b;
    this.pendentes = new Map();
    this.gente = new Map(); // sessionId -> dados que os outros nao veem
    this.codigo = codigo;
    abertos.add(codigo);
    this.state = new Estado();
    this.clock.setInterval(() => this.salvar(), 2000);
  }

  onJoin(client, { codigo, id, nome, cor } = {}) {
    // Sem codigo o Colyseus poria a pessoa em qualquer mundo aberto.
    if (codigo !== this.codigo) throw new ServerError(4040, "Mundo não encontrado.");
    if (typeof id !== "string" || !/^[\w-]{16,40}$/.test(id)) throw new ServerError(4000, "Jogador inválido.");
    const antes = banco.jogador(this.codigo, id);
    let [x, y, z, giro] = antes ? [antes.x, antes.y, antes.z, antes.giro] : [...this.nascer(), 0];
    // Alguem pode ter construido em cima de onde a pessoa saiu.
    while (y < M.ALT && M.bate(this.mapa, x, y, z, 0.02)) y = Math.floor(y) + 1;
    const j = new Jogador();
    const limpo = typeof nome === "string" ? nome.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 16) : "";
    Object.assign(j, { nome: limpo || "Visitante", cor: Number.isInteger(cor) ? Math.abs(cor) % 6 : 0, x, y, z, giro });
    this.gente.set(client.sessionId, { id, folego: PASSO_MAX, visto: Date.now(), edicoes: 20, editou: Date.now() });
    this.state.jogadores.set(client.sessionId, j);
  }

  /** Perto do ponto inicial, mas sem nascer em cima de outra pessoa. */
  nascer() {
    const [x, y, z] = M.inicio(this.mapa), gente = [...this.state.jogadores.values()];
    for (let i = 0; i < 40; i++) {
      const X = Math.floor(x) + Math.floor(Math.random() * 9) - 4 + 0.5, Z = Math.floor(z) + Math.floor(Math.random() * 9) - 4 + 0.5;
      for (let Y = y + 3; Y > y - 4; Y--) {
        if (M.bate(this.mapa, X, Y, Z, 0.01)) break;
        if (!M.solido(M.ler(this.mapa, Math.floor(X), Y - 1, Math.floor(Z)))) continue;
        if (Y > M.MAR && gente.every((o) => Math.hypot(o.x - X, o.z - Z) > 1.5)) return [X, Y, Z];
        break;
      }
    }
    return [x, y, z];
  }

  onLeave(client) {
    this.salvar();
    this.state.jogadores.delete(client.sessionId);
    this.gente.delete(client.sessionId);
  }

  onDispose() {
    if (!this.codigo) return;
    try { this.salvar(); } finally { abertos.delete(this.codigo); }
  }

  onBeforeShutdown() {
    this.salvar();
    this.broadcast("reinicio");
    this.clock.setTimeout(() => this.disconnect(), 500);
  }

  salvar() {
    if (!this.gente.size && !this.pendentes.size) return;
    const jogadores = [...this.state.jogadores].flatMap(([s, j]) => {
      const g = this.gente.get(s);
      return g ? [{ id: g.id, x: j.x, y: j.y, z: j.z, giro: j.giro }] : [];
    });
    banco.salvar(this.codigo, this.pendentes, jogadores);
    this.pendentes.clear();
  }

  /** Seed + tudo o que ja mudou, em pedacos de 5 bytes por bloco. */
  enviarMundo(client) {
    const j = this.state.jogadores.get(client.sessionId), g = this.gente.get(client.sessionId);
    if (!j || g.recebeu) return;
    g.recebeu = true;
    client.send("mundo", { seed: this.seed, x: j.x, y: j.y, z: j.z, giro: j.giro, hora: (Date.now() / 1000) % DIA, dia: DIA });
    const itens = [...this.mudancas], porVez = 10_000;
    for (let a = 0; a < itens.length; a += porVez) {
      const parte = itens.slice(a, a + porVez), v = new DataView(new ArrayBuffer(parte.length * 5));
      parte.forEach(([i, b], n) => { v.setUint32(n * 5, i, true); v.setUint8(n * 5 + 4, b); });
      client.send("mudancas", new Uint8Array(v.buffer));
    }
    client.send("fim");
  }

  /**
   * O cliente anda sozinho e conta onde esta. Aqui so se barra o absurdo:
   * rapido demais, dentro de parede ou fora do mundo.
   */
  andar(client, p) {
    const j = this.state.jogadores.get(client.sessionId), g = this.gente.get(client.sessionId);
    if (!j || !Array.isArray(p) || p.length !== 5 || !p.every(Number.isFinite)) return;
    const [x, y, z, giro, olhar] = p, agora = Date.now();
    g.folego = Math.min(PASSO_MAX * 1.5, g.folego + ((agora - g.visto) / 1000) * PASSO_MAX);
    g.visto = agora;
    const d = Math.hypot(x - j.x, z - j.z);
    const n = Math.ceil(Math.hypot(d, y - j.y));
    let ok = d <= g.folego && y - j.y < 6 && x > 0 && z > 0 && x < M.T && z < M.T && y > 0 && y < M.ALT + 8;
    for (let i = 1; ok && i <= n; i++) {
      const k = i / n, em = (a, b) => Math.floor(a + (b - a) * k);
      if (M.solido(M.ler(this.mapa, em(j.x, x), em(j.y + 0.4, y + 0.4), em(j.z, z)))) ok = false;
    }
    if (!ok) return client.send("volta", [j.x, j.y, j.z]);
    g.folego -= d;
    Object.assign(j, { x, y, z, giro, olhar: Math.max(-1.6, Math.min(1.6, olhar)) });
  }

  trocar(client, p) {
    const j = this.state.jogadores.get(client.sessionId), g = this.gente.get(client.sessionId);
    if (!j || !Array.isArray(p) || p.length !== 4 || !p.every(Number.isInteger)) return;
    const [x, y, z, b] = p;
    if (!M.dentro(x, y, z)) return;
    const agora = Date.now();
    g.edicoes = Math.min(20, g.edicoes + ((agora - g.editou) / 1000) * 12);
    g.editou = agora;
    if (g.edicoes < 1 || !this.podeTrocar(j, x, y, z, b)) {
      // Desfaz o que o cliente ja tinha mostrado.
      const certo = [M.indice(x, y, z), M.ler(this.mapa, x, y, z)];
      if (y + 1 < M.ALT) certo.push(M.indice(x, y + 1, z), M.ler(this.mapa, x, y + 1, z));
      return client.send("b", certo);
    }
    g.edicoes--;
    const lista = M.efeitos(this.mapa, x, y, z, b);
    for (const [i, novo] of lista) {
      this.mapa[i] = novo;
      this.mudancas.set(i, novo);
      this.pendentes.set(i, novo);
    }
    this.broadcast("b", lista.flat());
  }

  podeTrocar(j, x, y, z, b) {
    if (this.mudancas.size >= EDICOES_MAX) return false;
    if (Math.hypot(x + 0.5 - j.x, y + 0.5 - (j.y + M.OLHO), z + 0.5 - j.z) > M.ALCANCE + 1.5) return false;
    const atual = M.ler(this.mapa, x, y, z);
    if (b === M.B.ar) return M.quebravel(atual);
    if (!M.quebravel(b) || !M.substituivel(atual) || atual === b) return false;
    if (M.apoiado(b) && !M.opaco(M.ler(this.mapa, x, y - 1, z))) return false;
    if (![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
      .some(([i, k, n]) => M.solido(M.ler(this.mapa, x + i, y + k, z + n)))) return false;
    return !M.solido(b) || ![...this.state.jogadores.values()].some((o) => M.encosta(x, y, z, o));
  }
};
