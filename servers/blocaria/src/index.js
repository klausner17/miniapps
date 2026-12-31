import { createEndpoint, createRouter, defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { abrirBanco } from "./banco.js";
import { criarSala, novoMundo } from "./sala.js";

const porta = Number(process.env.PORT ?? 2567);
const banco = abrirBanco(process.env.BANCO ?? "blocaria.db");
banco.limpar();
setInterval(() => banco.limpar(), 864e5).unref();

const server = defineServer({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 1024 }),
  rooms: { mundo: defineRoom(criarSala(banco)).filterBy(["codigo"]) },
  routes: createRouter({
    novo: createEndpoint("/novo", { method: "POST" }, async () => ({ codigo: novoMundo(banco) })),
  }),
});
server.onShutdown(() => banco.fechar());

await server.listen(porta);
console.log(`blocaria ouvindo na porta ${porta}`);
