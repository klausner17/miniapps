// Pistas, fisica dos carros e adversarios. Este arquivo existe IGUAL em
// apps/pe-na-tabua/js/ e servers/pe-na-tabua/src/ (um teste confere): cada
// pessoa simula o proprio carro, e o servidor simula os do computador.
export const VOLTAS = 3;
export const MEIA = 8;        // metade da largura do asfalto
export const MURO = 14;       // distancia do centro ate a mureta
export const VMAX = 50;       // metros por segundo
export const PASSO = 1 / 120; // a fisica anda sempre neste passo
/** ritmo: forca do motor dos adversarios; elastico: quanto eles esperam ou apertam. */
export const NIVEIS = [
  { nome: "Fácil", ritmo: 0.7, elastico: 0.1 },
  { nome: "Normal", ritmo: 0.82, elastico: 0.08 },
  { nome: "Difícil", ritmo: 0.985, elastico: 0.035 },
];
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const voltaAng = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

export const PISTAS = [
  { id: "campo", nome: "Campo", pontos: [[0, 0], [0, 80], [20, 150], [80, 180], [140, 150], [130, 90], [170, 40], [220, 0], [210, -70], [140, -100], [60, -95], [8, -65]] },
  { id: "deserto", nome: "Deserto", pontos: [[0, 0], [0, 100], [-25, 170], [20, 230], [85, 210], [85, 140], [90, 70], [145, 50], [185, 110], [250, 140], [305, 95], [285, 15], [220, -45], [130, -70], [35, -65]] },
  { id: "noite", nome: "Noite", pontos: [[0, 0], [0, 110], [25, 180], [90, 190], [115, 135], [75, 80], [95, 20], [155, 20], [175, 80], [165, 160], [210, 215], [280, 195], [295, 125], [240, 75], [250, 10], [300, -50], [255, -115], [170, -85], [95, -120], [20, -85]] },
];

/** Curva fechada passando pelos pontos, em amostras a ~2 m umas das outras. */
export function montarPista(def) {
  const p = def.pontos, n = p.length, fino = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => p[(i + k + n) % n]);
    for (let j = 0; j < 60; j++) {
      const t = j / 60, t2 = t * t, t3 = t2 * t;
      fino.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3)));
    }
  }
  const ac = [0];
  for (let i = 0; i < fino.length; i++) { const a = fino[i], b = fino[(i + 1) % fino.length]; ac.push(ac[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = ac[fino.length], N = Math.round(total / 2), x = new Float32Array(N), z = new Float32Array(N), ang = new Float32Array(N), curva = new Float32Array(N);
  for (let i = 0, k = 0; i < N; i++) {
    const s = (i / N) * total; while (ac[k + 1] < s) k++;
    const t = (s - ac[k]) / (ac[k + 1] - ac[k]), a = fino[k], b = fino[(k + 1) % fino.length];
    x[i] = a[0] + (b[0] - a[0]) * t; z[i] = a[1] + (b[1] - a[1]) * t;
  }
  for (let i = 0; i < N; i++) ang[i] = Math.atan2(x[(i + 1) % N] - x[(i - 1 + N) % N], z[(i + 1) % N] - z[(i - 1 + N) % N]);
  const esp = total / N;
  for (let i = 0; i < N; i++) curva[i] = voltaAng(ang[(i + 4) % N] - ang[(i - 4 + N) % N]) / (8 * esp);
  return { ...def, N, total, esp, x, z, ang, curva };
}

/** Posicao a partir do indice da pista e da distancia para a direita. */
export function ponto(p, i, lado) {
  i = ((Math.round(i) % p.N) + p.N) % p.N;
  return [p.x[i] - Math.cos(p.ang[i]) * lado, p.z[i] + Math.sin(p.ang[i]) * lado, p.ang[i]];
}

export function criarCarro(p, vaga, dados = {}) {
  const atras = 5 + vaga * 3.5, i = -atras, [x, z, h] = ponto(p, i, vaga % 2 ? 3.5 : -3.5);
  return {
    x, z, h, vx: 0, vz: 0, volante: 0, giro: 0, i: ((Math.round(i) % p.N) + p.N) % p.N, progresso: i, lado: 0,
    carga: 0, turbo: 0, derrapando: false, fora: false, batida: 0, parado: 0,
    volta: 0, inicioVolta: 0, voltas: [], chegou: null, motor: 1, ...dados,
  };
}

/** Recoloca no meio da pista, parado e virado para a frente. */
export function recolocar(p, c) {
  const [x, z, h] = ponto(p, c.i, 0);
  Object.assign(c, { x, z, h, vx: 0, vz: 0, volante: 0, carga: 0, turbo: 0, parado: 0, derrapando: false });
}

/** Onde o carro esta na pista. Procura so perto de onde estava: assim nao da para cortar caminho. */
export function localizar(p, c, janela = 5) {
  let melhor = Infinity, k = c.i, avanco = 0;
  for (let d = -janela; d <= janela; d++) { const j = (c.i + d + p.N) % p.N, q = (c.x - p.x[j]) ** 2 + (c.z - p.z[j]) ** 2; if (q < melhor) { melhor = q; k = j; avanco = d; } }
  c.i = k; c.progresso += avanco;
  c.lado = -(c.x - p.x[k]) * Math.cos(p.ang[k]) + (c.z - p.z[k]) * Math.sin(p.ang[k]);
}

/** Fecha a volta se o carro cruzou a linha. Devolve true quando fechou. */
export function contarVolta(c, N, t) {
  const feitas = Math.floor(c.progresso / N);
  if (feitas <= c.volta || c.chegou !== null) return false;
  c.voltas.push(t - c.inicioVolta); c.inicioVolta = t; c.volta = feitas;
  if (feitas >= VOLTAS) c.chegou = t;
  return true;
}

/** cmd = { gas 0..1, freio 0..1, volante -1 (esq) .. 1 (dir), drift } */
export function andar(p, c, cmd, dt) {
  const sx = Math.sin(c.h), cz = Math.cos(c.h);
  let vf = c.vx * sx + c.vz * cz, vl = -c.vx * cz + c.vz * sx; // para a frente e para a direita
  c.volante += limitar(cmd.volante - c.volante, -dt * 7, dt * 7);

  const quer = cmd.drift && vf > 15 && !c.fora;
  if (quer && !c.derrapando && Math.abs(c.volante) > 0.25) c.derrapando = true;
  if (c.derrapando) {
    if (quer) c.carga += dt * (0.5 + Math.abs(c.volante) * 0.5);
    else { // soltou: a derrapagem vira turbo
      if (c.carga > 0.6) c.turbo = Math.max(c.turbo, c.carga > 1.5 ? 1.5 : 0.75);
      c.carga = 0; c.derrapando = false;
    }
  }
  c.turbo = Math.max(0, c.turbo - dt);

  const max = VMAX * c.motor * (c.fora ? 0.6 : 1) * (c.turbo ? 1.24 : 1);
  if (cmd.gas > 0 && vf < max) vf += cmd.gas * (c.turbo ? 42 : 21) * (1 - Math.max(0, vf) / max * 0.86) * dt;
  if (vf > max) vf -= (vf - max) * (c.fora ? 2.6 : 1.1) * dt;
  if (cmd.freio > 0) vf = vf > 0.5 ? Math.max(0, vf - 42 * cmd.freio * dt) : Math.max(-10, vf - 12 * cmd.freio * dt);
  else if (!cmd.gas) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);

  const rapido = Math.min(1, Math.abs(vf) / VMAX);
  const alvo = c.volante * (c.derrapando ? 2.25 : 1.75) * Math.min(1, Math.abs(vf) / 9) * (1 - 0.3 * rapido) * Math.sign(vf || 1);
  c.giro += (alvo - c.giro) * Math.min(1, dt * 12);
  const antes = Math.hypot(vf, vl);
  vl *= Math.exp(-(c.derrapando ? 2.6 : c.fora ? 5 : 9) * dt);
  // O pneu agarra para o lado mas devolve quase tudo para a frente.
  if (vf > 5) vf += (antes - Math.hypot(vf, vl)) * (c.derrapando ? 0.8 : 0.7);
  c.vx = sx * vf - cz * vl; c.vz = cz * vf + sx * vl;
  c.h -= c.giro * dt;
  // Ajuda leve: sem mexer no volante, o bico vai se alinhando com a pista.
  if (!c.bot && !c.derrapando && vf > 8) {
    const torto = voltaAng(p.ang[(c.i + 5) % p.N] - c.h);
    if (Math.abs(torto) < 0.9) c.h += torto * (1 - Math.min(1, Math.abs(cmd.volante))) * 1.5 * dt;
  }
  c.x += c.vx * dt; c.z += c.vz * dt;

  localizar(p, c);
  const k = c.i, a = p.ang[k], dirx = -Math.cos(a), dirz = Math.sin(a);
  c.fora = Math.abs(c.lado) > MEIA + 1.2;
  c.batida = Math.max(0, c.batida - dt);
  const lim = MURO - 1.2;
  if (Math.abs(c.lado) > lim) {
    const s = Math.sign(c.lado), sobra = Math.abs(c.lado) - lim, v = (c.vx * dirx + c.vz * dirz) * s;
    c.x -= dirx * s * sobra; c.z -= dirz * s * sobra;
    if (v > 0) {
      c.vx -= dirx * s * v * 1.35; c.vz -= dirz * s * v * 1.35;
      const perde = 1 - Math.min(0.3, v * 0.018); c.vx *= perde; c.vz *= perde;
      if (v > 5) { c.batida = 0.3; c.carga = 0; c.derrapando = false; }
      // alinha o bico com a pista para nao ficar esfregando na mureta
      const torto = voltaAng(a - c.h); if (Math.abs(torto) < 1.7) c.h += torto * Math.min(1, v * 0.025);
    }
  }
  c.vel = vf;
}

/**
 * Resolve a batida do carro a com o b, mexendo so em a. Cada um cuida do seu:
 * quem dirige, no proprio aparelho; os do computador, no servidor.
 */
export function empurrar(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d >= 2.9 || d < 1e-4) return;
  const nx = dx / d, nz = dz / d, m = Math.min(0.4, (2.9 - d) * 0.5), v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  a.x -= nx * m; a.z -= nz * m;
  if (v > 0) { a.vx -= nx * v * 0.65; a.vz -= nz * v * 0.65; if (v > 4) a.batida = 0.3; }
}

/** Piloto automatico: mira num ponto a frente e freia antes da curva. */
export function pilotar(p, c, carros, t) {
  const v = Math.hypot(c.vx, c.vz), frente = 6 + v * 0.26;
  let fecha = 0;
  for (let d = 0; d < 34; d += 2) fecha = Math.max(fecha, Math.abs(p.curva[(c.i + d) % p.N]) * (1 - d / 60));
  const q = (c.i + Math.round(frente)) % p.N;
  // Corta por dentro da curva, cada um com a sua mania.
  let lado = limitar(p.curva[q] * -150, -4.5, 4.5) + c.mania * 2.4 + Math.sin(t * 0.5 + c.mania * 9) * 0.8;
  for (const o of carros) if (o !== c) {
    const na = o.progresso - c.progresso;
    if (na > 0 && na < 8 && Math.abs(o.lado - c.lado) < 2.8) lado += o.lado > c.lado ? -3.4 : 3.4;
  }
  const [x, z] = ponto(p, q, limitar(lado, -6, 6));
  const erro = voltaAng(Math.atan2(x - c.x, z - c.z) - c.h);
  const pode = Math.min(99, (1.32 * c.mao) / Math.max(fecha, 1e-3));
  return { gas: v < pode ? 1 : 0, freio: v > pode + 5 ? 0.7 : 0, volante: limitar(-erro * 2.6, -1, 1), drift: false };
}

/** Um passo de um carro do computador. ref = progresso das pessoas, para o elastico. */
export function andarBot(p, c, carros, t, nivel, ref, dt) {
  const k = pilotar(p, c, carros, t);
  c.motor = c.motor0 * (1 - limitar((c.progresso - ref) / 60, -1, 1) * nivel.elastico);
  if (c.chegou !== null && Math.hypot(c.vx, c.vz) > 24) k.gas = 0;
  andar(p, c, k, dt);
  for (const o of carros) if (o !== c && !o.sumido) empurrar(c, o);
  c.parado = Math.hypot(c.vx, c.vz) < 2 ? c.parado + dt : 0;
  if (c.parado > 2.5) recolocar(p, c);
}
export function criarBot(p, vaga, i, nivel) {
  const motor0 = nivel.ritmo - i * 0.02;
  return criarCarro(p, vaga, { bot: true, mania: ((i * 37) % 10) / 5 - 0.9, mao: 1 - i * 0.022, motor: motor0, motor0 });
}
export const classificar = (carros) => [...carros].sort((a, b) => (a.chegou ?? Infinity) - (b.chegou ?? Infinity) || b.progresso - a.progresso);
