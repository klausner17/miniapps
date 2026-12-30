// Regras e fisica do Pong, sem rede: da para testar sozinho.
// ATENCAO: apps/pong/index.html repete estas medidas para prever o movimento
// na tela. Mudou aqui, mude la.
export const L = 320;          // largura da quadra
export const A = 200;          // altura da quadra
export const RAQ_L = 5;        // raquete: largura, altura, distancia da borda
export const RAQ_A = 36;
export const RAQ_X = 12;
export const RAQ_V = 260;      // velocidade maxima da raquete (px/s)
export const BOLA = 5;
export const BOLA_V0 = 135;    // velocidade do saque
export const BOLA_VMAX = 300;
export const ACELERA = 9;      // a cada rebatida
export const PONTOS = 7;

export const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

/** Leva a raquete (centro y) ate o alvo, sem passar da velocidade maxima. */
export function moverRaquete(y, alvo, dt) {
  const passo = RAQ_V * dt;
  return limitar(y + limitar(alvo - y, -passo, passo), RAQ_A / 2, A - RAQ_A / 2);
}

/** Poe a bola no centro, parada. */
export function centralizar(bola) {
  bola.x = L / 2; bola.y = A / 2; bola.vx = 0; bola.vy = 0;
}

/** Saca na direcao de um lado (0 = esquerda, 1 = direita). */
export function sacar(bola, lado, sorte = Math.random()) {
  const ang = (sorte - 0.5) * (Math.PI / 3);
  bola.vx = Math.cos(ang) * BOLA_V0 * (lado === 0 ? -1 : 1);
  bola.vy = Math.sin(ang) * BOLA_V0;
}

/**
 * Anda a bola. `raquetes` = [yEsquerda, yDireita].
 * Devolve o lado que fez ponto (0 ou 1) ou -1.
 */
export function andarBola(bola, raquetes, dt) {
  const r = BOLA / 2;
  const xAntes = bola.x;
  bola.x += bola.vx * dt;
  bola.y += bola.vy * dt;

  if (bola.y < r) { bola.y = 2 * r - bola.y; bola.vy = Math.abs(bola.vy); }
  if (bola.y > A - r) { bola.y = 2 * (A - r) - bola.y; bola.vy = -Math.abs(bola.vy); }

  // So rebate quando a bola cruza a face da raquete neste passo.
  const faceE = RAQ_X + RAQ_L + r;
  const faceD = L - faceE;
  const lado = bola.vx < 0 && xAntes >= faceE && bola.x < faceE ? 0
    : bola.vx > 0 && xAntes <= faceD && bola.x > faceD ? 1 : -1;
  if (lado !== -1) {
    const desvio = bola.y - raquetes[lado];
    if (Math.abs(desvio) <= RAQ_A / 2 + r) {
      const v = Math.min(BOLA_VMAX, Math.hypot(bola.vx, bola.vy) + ACELERA);
      const ang = limitar(desvio / (RAQ_A / 2), -1, 1) * (Math.PI * 0.29);
      bola.vx = Math.cos(ang) * v * (lado === 0 ? 1 : -1);
      bola.vy = Math.sin(ang) * v;
      bola.x = lado === 0 ? faceE : faceD;
    }
  }

  if (bola.x < -BOLA) return 1;
  if (bola.x > L + BOLA) return 0;
  return -1;
}
