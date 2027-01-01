import { defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { SalaCorrida } from "./sala.js";

const porta = Number(process.env.PORT ?? 2567);

const server = defineServer({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 1024 }),
  rooms: { corrida: defineRoom(SalaCorrida) },
});

await server.listen(porta);
console.log(`pe-na-tabua ouvindo na porta ${porta}`);
