// Web Worker: guarda uma copia do mundo e transforma chunks em malhas com luz.
// Fica fora da thread principal para o jogo nao engasgar ao construir.
import * as M from "./mundo.js";

const { T, ALT, CH, MAR, B, BLOCOS } = M;
let mapa, FACES;
const OPACO = BLOCOS.map((_, i) => (M.opaco(i) ? 1 : 0));
const LUZ = BLOCOS.map((b) => b.luz ?? 0);
const FORMA = BLOCOS.map((b) => b.forma ?? "cubo");
const FILTRO = BLOCOS.map((_, i) => (i === B.agua ? 2 : i === B.folhas || i === B.folhas_pinho ? 1 : 0));
const MESMO = BLOCOS.map((_, i) => i === B.agua || i === B.vidro || i === B.folhas || i === B.folhas_pinho);

onmessage = ({ data }) => {
  if (data.tipo === "gerar") {
    FACES = data.faces;
    mapa = M.gerar(data.seed);
    for (let i = 0; i < data.mudancas.length; i += 2) mapa[data.mudancas[i]] = data.mudancas[i + 1];
    const copia = mapa.slice();
    postMessage({ tipo: "mundo", mapa: copia }, [copia.buffer]);
  } else if (data.tipo === "mudar") {
    for (let i = 0; i < data.lista.length; i += 2) mapa[data.lista[i]] = data.lista[i + 1];
  } else if (data.tipo === "malha") {
    const r = malhar(data.cx, data.cz);
    postMessage({ tipo: "malha", cx: data.cx, cz: data.cz, ...r }, [r.solido.p.buffer, r.solido.l.buffer, r.agua.p.buffer, r.agua.l.buffer]);
  }
};

// Regiao de calculo: o chunk e mais 15 blocos em volta (a luz anda ate 14).
const M0 = 15, W = CH + 2 * M0, H = ALT + 1, CAM = W * W;
const reg = new Uint8Array(CAM * H), ceu = new Uint8Array(CAM * H), fogo = new Uint8Array(CAM * H);
const fila = new Int32Array(CAM * H * 2);

function espalhar(luz, fim, teto) {
  for (let ini = 0; ini < fim; ini++) {
    const i = fila[ini], v = luz[i];
    if (v < 2) continue;
    const y = (i / CAM) | 0, r = i - y * CAM, z = (r / W) | 0, x = r - z * W;
    const tenta = (j) => {
      const b = reg[j];
      if (OPACO[b]) return;
      const n = v - 1 - FILTRO[b];
      if (n > luz[j] && fim < fila.length) { luz[j] = n; fila[fim++] = j; }
    };
    if (x > 0) tenta(i - 1);
    if (x < W - 1) tenta(i + 1);
    if (z > 0) tenta(i - W);
    if (z < W - 1) tenta(i + W);
    if (y > 0) tenta(i - CAM);
    if (y < teto) tenta(i + CAM);
  }
}

// Por direcao: normal, sombra fixa, textura (0 topo 1 lado 2 baixo) e os 4 cantos (anti-horario visto de fora).
const DIRS = [
  [[1, 0, 0], 0.8, 1, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
  [[-1, 0, 0], 0.8, 1, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [[0, 1, 0], 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [[0, -1, 0], 0.55, 2, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], 0.68, 1, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [[0, 0, -1], 0.68, 1, [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
];
const PASSO = [1, CAM, W]; // x, y, z -> salto no indice da regiao
const UV = [[0, 0], [16, 0], [16, 16], [0, 16]];
const AO = [0.52, 0.7, 0.85, 1];

class Malha {
  constructor() { this.p = new Uint16Array(4096 * 4); this.l = new Uint8Array(4096 * 4); this.n = 0; }
  // posicao em 1/16 de bloco; 4o valor = camada da textura + 256 * sombra
  ponto(x, y, z, cam, sombra, u, v, c, f) {
    const i = this.n * 4;
    if (i + 4 > this.p.length) {
      const p = new Uint16Array(this.p.length * 2), l = new Uint8Array(this.l.length * 2);
      p.set(this.p); l.set(this.l); this.p = p; this.l = l;
    }
    this.p[i] = x; this.p[i + 1] = y; this.p[i + 2] = z; this.p[i + 3] = cam + 256 * Math.round(sombra * 255);
    this.l[i] = u; this.l[i + 1] = v; this.l[i + 2] = Math.round(c * 17); this.l[i + 3] = Math.round(f * 17);
    this.n++;
  }
  fechar() { return { p: this.p.slice(0, this.n * 4), l: this.l.slice(0, this.n * 4), n: this.n / 4 }; }
}

function malhar(cx, cz) {
  const ox = cx * CH - M0, oz = cz * CH - M0;
  // 1) copia a regiao e acha a altura maxima, para nao varrer ceu vazio
  let teto = MAR + 1;
  for (let y = 0; y < H; y++) for (let z = 0; z < W; z++) {
    const wz = oz + z, l = y * CAM + z * W;
    if (y < ALT && wz >= 0 && wz < T && ox >= 0 && ox + W <= T) {
      const o = ox + wz * T + y * T * T;
      for (let x = 0; x < W; x++) { const b = mapa[o + x]; reg[l + x] = b; if (b && y > teto) teto = y; }
    } else for (let x = 0; x < W; x++) { const b = M.ler(mapa, ox + x, y, wz); reg[l + x] = b; if (b && y > teto) teto = y; }
  }
  teto = Math.min(H - 1, teto + 1);
  // 2) luz do ceu: desce reta ate bater em algo, depois espalha pelos lados
  const fimLuz = (teto + 1) * CAM;
  ceu.fill(0, 0, fimLuz); fogo.fill(0, 0, fimLuz);
  for (let r = 0; r < CAM; r++) {
    let v = 15;
    for (let y = teto; y >= 0 && v > 0; y--) {
      const i = r + y * CAM, b = reg[i];
      if (OPACO[b]) break;
      v = Math.max(0, v - FILTRO[b]);
      ceu[i] = v;
    }
  }
  let n = 0;
  for (let i = 0; i < fimLuz; i++) {
    const v = ceu[i];
    if (v < 2) continue;
    const z = ((i % CAM) / W) | 0, x = (i % CAM) % W;
    if ((x > 0 && ceu[i - 1] < v - 1 && !OPACO[reg[i - 1]]) || (x < W - 1 && ceu[i + 1] < v - 1 && !OPACO[reg[i + 1]]) ||
        (z > 0 && ceu[i - W] < v - 1 && !OPACO[reg[i - W]]) || (z < W - 1 && ceu[i + W] < v - 1 && !OPACO[reg[i + W]])) fila[n++] = i;
  }
  espalhar(ceu, n, teto);
  n = 0;
  for (let i = 0; i < fimLuz; i++) if (LUZ[reg[i]]) { fogo[i] = LUZ[reg[i]]; fila[n++] = i; }
  if (n) espalhar(fogo, n, teto);

  // 3) faces
  const S = new Malha(), A = new Malha();
  const ls = [0, 0, 0, 0], lc = [0, 0, 0, 0], lf = [0, 0, 0, 0];
  for (let y = 0; y < teto; y++) for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
    const i = x + M0 + (z + M0) * W + y * CAM, b = reg[i];
    if (b === B.ar) continue;
    const X = x * 16, Y = y * 16, Z = z * 16;
    if (FORMA[b] === "planta") {
      const c = ceu[i], f = fogo[i], cam = FACES[b][0];
      for (const [x0, z0, x1, z1] of [[2, 2, 14, 14], [14, 14, 2, 2], [2, 14, 14, 2], [14, 2, 2, 14]]) {
        S.ponto(X + x0, Y, Z + z0, cam, 0.95, 0, 0, c, f); S.ponto(X + x1, Y, Z + z1, cam, 0.95, 16, 0, c, f);
        S.ponto(X + x1, Y + 16, Z + z1, cam, 0.95, 16, 16, c, f); S.ponto(X + x0, Y + 16, Z + z0, cam, 0.95, 0, 16, c, f);
      }
      continue;
    }
    if (FORMA[b] === "tocha") {
      const cam = FACES[b][0];
      for (const [nrm, , , cantos] of DIRS) {
        if (nrm[1] < 0) continue;
        cantos.forEach(([a, q, d]) => S.ponto(X + 7 + a * 2, Y + q * 10, Z + 7 + d * 2, cam, 1,
          7 + (nrm[0] ? (nrm[0] > 0 ? 1 - d : d) : a) * 2, nrm[1] ? 8 + d * 2 : q * 10, 15, 15));
      }
      continue;
    }
    const agua = b === B.agua, malha = agua ? A : S;
    const topoAgua = agua && reg[i + CAM] !== B.agua ? 14 : 16;
    for (let d = 0; d < 6; d++) {
      const [nrm, sombra, face, cantos] = DIRS[d];
      if (y === 0 && nrm[1] < 0) continue;
      const passo = nrm[0] * PASSO[0] + nrm[1] * PASSO[1] + nrm[2] * PASSO[2], f = i + passo, v = reg[f];
      if (OPACO[v] && !(agua && nrm[1] > 0)) continue;
      if (v === b && MESMO[b]) continue;
      const eixos = nrm[0] ? [1, 2] : nrm[1] ? [0, 2] : [0, 1];
      for (let k = 0; k < 4; k++) {
        const s1 = PASSO[eixos[0]] * (cantos[k][eixos[0]] ? 1 : -1), s2 = PASSO[eixos[1]] * (cantos[k][eixos[1]] ? 1 : -1);
        const o1 = f + s1 < 0 ? 1 : OPACO[reg[f + s1]], o2 = f + s2 < 0 ? 1 : OPACO[reg[f + s2]];
        const o3 = f + s1 + s2 < 0 ? 1 : OPACO[reg[f + s1 + s2]];
        ls[k] = agua ? 1 : AO[o1 && o2 ? 0 : 3 - o1 - o2 - o3];
        let c = ceu[f], g = fogo[f], q = 1;
        if (!o1) { c += ceu[f + s1]; g += fogo[f + s1]; q++; }
        if (!o2) { c += ceu[f + s2]; g += fogo[f + s2]; q++; }
        if (!o3 && !(o1 && o2)) { c += ceu[f + s1 + s2]; g += fogo[f + s1 + s2]; q++; }
        lc[k] = c / q; lf[k] = g / q;
      }
      // Escolhe a diagonal que deixa a sombra dos cantos lisa.
      const giro = ls[0] + ls[2] < ls[1] + ls[3] ? 1 : 0;
      for (let q = 0; q < 4; q++) {
        const k = (q + giro) % 4, c = cantos[k];
        malha.ponto(X + c[0] * 16, Y + (c[1] ? topoAgua : 0), Z + c[2] * 16, FACES[b][face], sombra * ls[k], UV[k][0], UV[k][1], lc[k], lf[k]);
      }
    }
  }
  return { solido: S.fechar(), agua: A.fechar() };
}
