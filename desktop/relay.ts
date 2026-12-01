import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
async function main() {
  const remote = new Client({ name: "supervisor-desktop", version: "0.1.0" });
  await remote.connect(
    new StreamableHTTPClientTransport(
      new URL("https://supervisor-jacobcutts.vercel.app/api/mcp"),
      {
        requestInit: {
          headers: { Authorization: "Bearer " + process.env.SUPERVISOR_TOKEN },
        },
      },
    ),
  );
  const server = new Server(
    { name: "Supervisor", version: "0.1.0" },
    { capabilities: { tools: {}, resources: {} } },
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
  await server.connect(new StdioServerTransport());
}
main().catch(() => {
  console.error(
    "Supervisor could not connect. Check the pilot token and internet connection.",
  );
  process.exitCode = 1;
});
