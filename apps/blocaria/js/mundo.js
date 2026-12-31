// Blocos e geracao do mundo. Este arquivo existe IGUAL em
// apps/blocaria/js/ e servers/blocaria/src/ (um teste confere): cliente e
// servidor geram o mesmo terreno a partir da seed e so trocam o que mudou.
// Por isso a conta so usa + - * / e inteiros: seno e potencia variam entre
// navegadores e deixariam os mundos diferentes.

export const T = 256;      // largura e profundidade
export const ALT = 64;     // altura
export const MAR = 22;     // ultima camada de agua
export const CH = 16;      // lado do chunk
export const NCH = T / CH;

/* ---------- blocos ---------- */
// forma: cubo (padrao) | planta (X) | tocha. tex: [topo, lado, baixo].
// Id gravado no banco: nunca reaproveite nem mude a ordem.
export const BLOCOS = [
  { id: "ar" },
  { id: "grama", nome: "Grama", tex: ["grama_topo", "grama_lado", "terra"], dureza: 0.35 },
  { id: "terra", nome: "Terra", tex: "terra", dureza: 0.3 },
  { id: "pedra", nome: "Pedra", tex: "pedra", dureza: 0.7 },
  { id: "areia", nome: "Areia", tex: "areia", dureza: 0.3 },
  { id: "agua", tex: "agua" },
  { id: "tronco", nome: "Tronco", tex: ["tronco_topo", "tronco", "tronco_topo"], dureza: 0.5 },
  { id: "folhas", nome: "Folhas", tex: "folhas", dureza: 0.15 },
  { id: "tabuas", nome: "Tábuas", tex: "tabuas", dureza: 0.45 },
  { id: "calcamento", nome: "Calçamento", tex: "calcamento", dureza: 0.7 },
  { id: "tijolo", nome: "Tijolo", tex: "tijolo", dureza: 0.7 },
  { id: "vidro", nome: "Vidro", tex: "vidro", dureza: 0.2 },
  { id: "tocha", nome: "Tocha", tex: "tocha", forma: "tocha", dureza: 0.05, luz: 14 },
  { id: "neve", nome: "Neve", tex: ["neve", "neve_lado", "terra"], dureza: 0.3 },
  { id: "argila", nome: "Argila", tex: "argila", dureza: 0.35 },
  { id: "cascalho", nome: "Cascalho", tex: "cascalho", dureza: 0.35 },
  { id: "carvao", nome: "Carvão", tex: "carvao", dureza: 0.8 },
  { id: "cobre", nome: "Cobre", tex: "cobre", dureza: 0.9 },
  { id: "base", tex: "base" },
  { id: "cacto", nome: "Cacto", tex: ["cacto_topo", "cacto", "cacto_topo"], dureza: 0.3 },
  { id: "flor_vermelha", nome: "Papoula", tex: "flor_vermelha", forma: "planta", dureza: 0.05 },
  { id: "flor_amarela", nome: "Margarida", tex: "flor_amarela", forma: "planta", dureza: 0.05 },
  { id: "capim", nome: "Capim", tex: "capim", forma: "planta", dureza: 0.05 },
  { id: "folhas_pinho", nome: "Folhas de pinho", tex: "folhas_pinho", dureza: 0.15 },
  { id: "branco", nome: "Bloco branco", tex: "branco", dureza: 0.4 },
  { id: "vermelho", nome: "Bloco vermelho", tex: "vermelho", dureza: 0.4 },
  { id: "azul", nome: "Bloco azul", tex: "azul", dureza: 0.4 },
  { id: "amarelo", nome: "Bloco amarelo", tex: "amarelo", dureza: 0.4 },
];
export const B = Object.fromEntries(BLOCOS.map((b, i) => [b.id, i]));

/** Da para andar por dentro? */
export const solido = (b) => b !== B.ar && b !== B.agua && !BLOCOS[b].forma;
/** Bloqueia luz e esconde a face do vizinho. */
export const opaco = (b) => solido(b) && b !== B.vidro && b !== B.folhas && b !== B.folhas_pinho;
export const quebravel = (b) => BLOCOS[b]?.dureza !== undefined;
/** Precisa de chao firme embaixo. */
export const apoiado = (b) => !!BLOCOS[b].forma;
/** Pode ser trocado por outro ao construir. */
export const substituivel = (b) => b === B.ar || b === B.agua || BLOCOS[b].forma === "planta";

export const indice = (x, y, z) => x + z * T + y * T * T;
export const dentro = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < T && z < T && y < ALT;
export function ler(m, x, y, z) {
  if (dentro(x, y, z)) return m[indice(x, y, z)];
  return y < 0 ? B.base : y <= MAR ? B.agua : B.ar;
}

/**
 * O que muda ao trocar um bloco: lista de [indice, bloco].
 * Tirar um bloco encostado na agua deixa a agua entrar; o que estava apoiado cai.
 */
export function efeitos(m, x, y, z, b) {
  let novo = b;
  if (b === B.ar && [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]
    .some(([i, j, k]) => ler(m, x + i, y + j, z + k) === B.agua)) novo = B.agua;
  const lista = [[indice(x, y, z), novo]];
  if (y + 1 < ALT && !opaco(novo) && apoiado(ler(m, x, y + 1, z))) lista.push([indice(x, y + 1, z), B.ar]);
  return lista;
}

/* ---------- ruido ---------- */
function hash(seed, x, y, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const curva = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const faixa = (v, a, b) => { const t = (v - a) / (b - a); return curva(t < 0 ? 0 : t > 1 ? 1 : t); };

function ruido2(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), u = curva(x - xi), v = curva(z - zi);
  return mix(mix(hash(seed, xi, 0, zi), hash(seed, xi + 1, 0, zi), u),
    mix(hash(seed, xi, 0, zi + 1), hash(seed, xi + 1, 0, zi + 1), u), v);
}
function fbm(seed, x, z, oitavas) {
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oitavas; i++) { s += a * ruido2(seed + i * 1013, x, z); n += a; a /= 2; x *= 2; z *= 2; }
  return s / n;
}
/** Ruido 3D numa grade pre-sorteada: rapido o bastante para o mundo todo. */
function campo3(seed, px, py) {
  const nx = Math.ceil(T / px) + 2, ny = Math.ceil(ALT / py) + 2;
  const g = new Float32Array(nx * nx * ny);
  for (let y = 0, i = 0; y < ny; y++) for (let z = 0; z < nx; z++) for (let x = 0; x < nx; x++) g[i++] = hash(seed, x, y, z);
  return (x, y, z) => {
    x /= px; y /= py; z /= px;
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const u = curva(x - X), v = curva(y - Y), w = curva(z - Z), i = X + Z * nx + Y * nx * nx, c = nx * nx;
    return mix(
      mix(mix(g[i], g[i + 1], u), mix(g[i + nx], g[i + nx + 1], u), w),
      mix(mix(g[i + c], g[i + c + 1], u), mix(g[i + c + nx], g[i + c + nx + 1], u), w), v);
  };
}

/* ---------- geracao ---------- */
export function gerar(seed) {
  seed |= 0;
  const m = new Uint8Array(T * T * ALT);
  const c1 = campo3(seed + 71, 14, 9), c2 = campo3(seed + 72, 14, 9);
  const topo = new Uint8Array(T * T), bioma = new Uint8Array(T * T); // 0 campo 1 floresta 2 deserto 3 neve

  for (let z = 0; z < T; z++) for (let x = 0; x < T; x++) {
    const dx = (x - T / 2) / (T / 2), dz = (z - T / 2) / (T / 2);
    const ilha = faixa(1.12 - (dx * dx + dz * dz) * 1.2 + (fbm(seed, x / 44, z / 44, 4) - 0.5) * 1.1, 0.05, 0.95);
    const colina = fbm(seed + 11, x / 34, z / 34, 4);
    const serra = faixa(fbm(seed + 23, x / 70, z / 70, 3), 0.52, 0.78);
    let h = 11 + ilha * (11.5 + colina * 9) + ilha * serra * (10 + colina * 26);
    h = Math.max(4, Math.min(ALT - 10, Math.floor(h)));
    const calor = fbm(seed + 31, x / 80, z / 80, 3) - Math.max(0, h - 36) * 0.02;
    const umido = fbm(seed + 41, x / 60, z / 60, 3);
    const bi = calor < 0.4 ? 3 : calor > 0.57 && umido < 0.52 ? 2 : umido > 0.5 ? 1 : 0;
    const k = x + z * T;
    topo[k] = h; bioma[k] = bi;

    const praia = h <= MAR + 1;
    const fundo = ruido2(seed + 51, x / 9, z / 9);
    for (let y = 0; y <= h; y++) {
      let b = B.pedra;
      if (y === 0) b = B.base;
      else if (praia && y > h - 3) b = h < MAR - 2 && fundo > 0.72 ? B.argila : h < MAR - 3 && fundo < 0.25 ? B.cascalho : B.areia;
      else if (bi === 2 && y > h - 4) b = B.areia;
      else if (h > 43 && bi !== 3) b = B.pedra;
      else if (y === h) b = bi === 3 ? B.neve : B.grama;
      else if (y > h - 4) b = B.terra;
      if (b === B.pedra) {
        const r = hash(seed + 61, x >> 1, y >> 1, z >> 1), q = hash(seed + 62, x, y, z);
        if (r < 0.014 && q < 0.7) b = B.carvao;
        else if (r > 0.988 && y < 30 && q < 0.7) b = B.cobre;
      }
      // Cavernas: tuneis onde dois ruidos passam perto do meio. Longe do mar.
      if (y > 1 && (h > MAR + 2 || y < h - 5)) {
        const a = c1(x, y, z) - 0.5, d = c2(x, y, z) - 0.5;
        if (a * a + d * d < 0.0042) b = B.ar;
      }
      m[k + y * T * T] = b;
    }
    for (let y = h + 1; y <= MAR; y++) m[k + y * T * T] = B.agua;
  }

  // Vegetacao: uma candidata a arvore por quadrado de 5x5, para nao grudar.
  const por = (x, y, z, b) => { if (dentro(x, y, z) && m[indice(x, y, z)] === B.ar) m[indice(x, y, z)] = b; };
  for (let gz = 1; gz < T / 5 - 1; gz++) for (let gx = 1; gx < T / 5 - 1; gx++) {
    const x = gx * 5 + Math.floor(hash(seed + 81, gx, 0, gz) * 4), z = gz * 5 + Math.floor(hash(seed + 82, gx, 0, gz) * 4);
    const k = x + z * T, y = topo[k], chao = m[k + y * T * T], bi = bioma[k], r = hash(seed + 83, gx, 0, gz);
    const tam = Math.floor(hash(seed + 84, gx, 0, gz) * 3);
    if (chao === B.areia && bi === 2 && y > MAR + 1 && r < 0.12) {
      for (let i = 1; i <= 2 + tam; i++) por(x, y + i, z, B.cacto);
    } else if (chao === B.neve && r < 0.3) {
      const a = 6 + tam;
      for (let i = 1; i <= a; i++) por(x, y + i, z, B.tronco);
      for (let i = 2; i <= a + 1; i++) {
        const l = i > a ? 0 : i === a ? 1 : (a - i) % 2 ? 2 : 1;
        for (let j = -l; j <= l; j++) for (let n = -l; n <= l; n++) if (Math.abs(j) + Math.abs(n) <= l + (l > 1 ? 1 : 0)) por(x + j, y + i, z + n, B.folhas_pinho);
      }
    } else if (chao === B.grama && r < (bi === 1 ? 0.6 : 0.07)) {
      const a = 4 + tam;
      for (let i = 1; i <= a; i++) por(x, y + i, z, B.tronco);
      for (let i = a - 2; i <= a + 1; i++) {
        const l = i > a - 1 ? 1 : 2;
        for (let j = -l; j <= l; j++) for (let n = -l; n <= l; n++) {
          if (Math.abs(j) === l && Math.abs(n) === l && (i > a || hash(seed + 85, x + j, y + i, z + n) < 0.6)) continue;
          por(x + j, y + i, z + n, B.folhas);
        }
      }
    }
  }
  for (let z = 0; z < T; z++) for (let x = 0; x < T; x++) {
    const k = x + z * T, y = topo[k];
    if (m[k + y * T * T] !== B.grama) continue;
    const r = hash(seed + 91, x, 0, z), mancha = ruido2(seed + 92, x / 12, z / 12);
    if (r < 0.1) por(x, y + 1, z, B.capim);
    else if (mancha > 0.62 && r > 0.93) por(x, y + 1, z, r > 0.965 ? B.flor_vermelha : B.flor_amarela);
  }
  return m;
}

/** Ponto seco mais perto do centro, em cima do chao. */
export function inicio(m) {
  for (let r = 0; r < T / 2; r++) for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
    if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
    const X = T / 2 + x, Z = T / 2 + z;
    let y = ALT - 3;
    while (y > MAR && m[indice(X, y, Z)] === B.ar) y--;
    const b = m[indice(X, y, Z)];
    if (y > MAR && (b === B.grama || b === B.areia || b === B.neve)) return [X + 0.5, y + 1, Z + 0.5];
  }
  return [T / 2 + 0.5, ALT - 4, T / 2 + 0.5];
}

/* ---------- corpo do jogador ---------- */
export const RAIO = 0.3, CORPO = 1.75, OLHO = 1.6, ALCANCE = 6;

/** O corpo com os pes em (x, y, z) bate em algum bloco? */
export function bate(m, x, y, z, folga = 0) {
  const r = RAIO - folga;
  for (let j = Math.floor(y + folga); j <= Math.floor(y + CORPO - folga); j++)
    for (let k = Math.floor(z - r); k <= Math.floor(z + r); k++)
      for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++)
        if (solido(ler(m, i, j, k))) return true;
  return false;
}
/** O bloco (x, y, z) ocupa o lugar do corpo que esta em p? */
export const encosta = (x, y, z, p) =>
  x < p.x + RAIO && x + 1 > p.x - RAIO && z < p.z + RAIO && z + 1 > p.z - RAIO && y < p.y + CORPO && y + 1 > p.y + 0.001;
