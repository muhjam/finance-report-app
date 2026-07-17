import { NextRequest, NextResponse } from "next/server";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  handleToolCall,
  toolDefinitions,
  PROTECTED_TOOLS,
} from "@/lib/mcp-logic";
import { getUserIdFromToken } from "@/lib/mcp-auth";

export const runtime = "nodejs";

function getBaseUrl(req: NextRequest): string {
  const url = new URL(req.url);
  return `${url.protocol}//${url.host}`;
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const userId = await getUserIdFromToken(authHeader);
  const baseUrl = getBaseUrl(req);

  console.log("\n====== [MCP ROUTE] INTERAKSI MASUK ======");
  console.log(`Auth: ${authHeader ? "Bearer ***" : "Anonymous"}`);
  console.log(`User: ${userId || "Guest"}`);

  // Lazy Auth — HTTP 401 sebelum SDK handle tools/call yang protected
  try {
    const body = await req.clone().json();
    console.log("JSON-RPC:", JSON.stringify(body));

    if (body.method === "tools/call") {
      const toolName = body.params?.name as string;
      if (
        PROTECTED_TOOLS.includes(
          toolName as (typeof PROTECTED_TOOLS)[number]
        ) &&
        !userId
      ) {
        console.log(`Tool "${toolName}" butuh login → 401`);
        return new NextResponse(
          JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            error: {
              code: 401,
              message: "Unauthorized",
              data: {
                login_url: `${baseUrl}/oauth/authorize`,
                auth_instructions:
                  "Please authorize this application to access your Finance Koding Keliling data.",
                oauth_metadata: {
                  issuer: baseUrl,
                  authorization_endpoint: `${baseUrl}/oauth/authorize`,
                  token_endpoint: `${baseUrl}/api/oauth/token`,
                  response_types_supported: ["code"],
                  grant_types_supported: [
                    "authorization_code",
                    "refresh_token",
                  ],
                },
              },
            },
          }),
          {
            status: 401,
            headers: {
              "Content-Type": "application/json",
              "WWW-Authenticate": `Bearer realm="Finance Koding Keliling", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource"`,
            },
          }
        );
      }
    }
  } catch {
    // biarkan SDK handle parse error
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const server = new Server(
    { name: "finance-koding-keliling-mcp", version: "1.0.0" },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toolDefinitions,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      const result = await handleToolCall(
        request.params.name,
        (request.params.arguments as Record<string, unknown>) || {},
        userId || undefined
      );
      return result;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  });

  await server.connect(transport);
  const response = await transport.handleRequest(req);
  response.headers.set("X-Accel-Buffering", "no");
  return response;
}

export async function GET(req: NextRequest) {
  const accept = req.headers.get("accept") || "";

  if (!accept.includes("text/event-stream")) {
    return new NextResponse(
      "Finance Koding Keliling MCP Server (Stateless) is active.",
      {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      }
    );
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const response = await transport.handleRequest(req);
  const baseUrl = getBaseUrl(req);
  response.headers.set(
    "Link",
    `<${baseUrl}/.well-known/oauth-protected-resource>; rel="configuration"`
  );
  response.headers.set("X-Accel-Buffering", "no");
  return response;
}
