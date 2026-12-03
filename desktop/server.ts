import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema, ListResourcesRequestSchema, ReadResourceRequestSchema } from "@modelcontextprotocol/sdk/types.js";

export function createRelay(remote: Client) {
  const server = new Server(
    { name: "Supervisor", version: "0.1.0" },
    { capabilities: { tools: {}, resources: {} }, instructions: remote.getInstructions() },
  );
  server.setRequestHandler(ListToolsRequestSchema, () => remote.listTools());
  server.setRequestHandler(ListResourcesRequestSchema, () =>
    remote.listResources(),
  );
  server.setRequestHandler(ReadResourceRequestSchema, (r) =>
    remote.readResource(r.params),
  );
  server.setRequestHandler(CallToolRequestSchema, (r) =>
    remote.callTool(r.params),
  );
  return server;
}
