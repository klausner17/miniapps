import { defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { SalaPong } from "./sala.js";

const porta = Number(process.env.PORT ?? 2567);

const server = defineServer({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 1024 }),
  rooms: { pong: defineRoom(SalaPong) },
});

await server.listen(porta);
console.log(`pong ouvindo na porta ${porta}`);
