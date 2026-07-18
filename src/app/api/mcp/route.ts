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
import { env } from "@/lib/env";

// Runtime Node.js — Prisma tidak support Edge

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const userId = await getUserIdFromToken(authHeader);

  console.log("\n====== 🌐 [MCP ROUTE] INTERAKSI MASUK ======");
  console.log(`⏱️ Waktu      : ${new Date().toISOString()}`);
  console.log(
    `🔑 Auth Header: ${authHeader ? "Bearer ***" : "Tidak ada token (Anonymous)"}`
  );
  console.log(`👤 User ID    : ${userId || "Guest / Belum Login"}`);

  // Lazy Auth — HTTP 401 sebelum SDK handle (memicu OAuth ChatGPT)
  try {
    const body = await req.clone().json();
    console.log(`📥 JSON-RPC Req:`, JSON.stringify(body, null, 2));

    if (body.method === "tools/call") {
      const toolName = body.params?.name as string;
      console.log(`🤖 AI mencoba memanggil tool: "${toolName}"`);

      if (PROTECTED_TOOLS.includes(toolName) && !userId) {
        console.log(
          `⚠️  Tool "${toolName}" Butuh Login! Mengirim respons 401 ke AI Host...`
        );
        const url = new URL(req.url);
        const baseUrl = `${url.protocol}//${url.host}`;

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
    // Ignore parse errors, let SDK handle it
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const server = new Server(
    { name: "finance-koding-keliling-mcp", version: "1.0.0" },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    console.log("📋 AI meminta daftar menu tools (ListToolsRequestSchema)");
    return { tools: toolDefinitions };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      const toolName = request.params.name;
      console.log(`⚙️  [MCP SDK] Menjalankan handler untuk tool: "${toolName}"`);

      const appUrl = env.NEXT_PUBLIC_APP_URL;
      const baseUrl = appUrl.replace(/\/$/, "");

      const result = await handleToolCall(
        toolName,
        (request.params.arguments as Record<string, unknown>) || {},
        userId || undefined,
        baseUrl
      );
      console.log(`✅ [MCP SDK] Tool "${toolName}" selesai dieksekusi.`);
      return result;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.log(`❌ [MCP SDK] Gagal menjalankan tool: ${message}`);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  });

  await server.connect(transport);

  const response = await transport.handleRequest(req);
  response.headers.set("X-Accel-Buffering", "no");

  console.log("====== 📤 [MCP ROUTE] RESPON DIKIRIM KE AI ======\n");
  return response;
}

export async function GET(req: NextRequest) {
  const accept = req.headers.get("accept") || "";

  console.log("\n====== 🔌 [MCP] HANDSHAKE KONEKSI (GET) ======");
  console.log(`⏱️ Waktu      : ${new Date().toISOString()}`);
  console.log(`🏷️ Accept     : ${accept}`);

  if (!accept.includes("text/event-stream")) {
    console.log(
      "ℹ️ Request via browser (Bukan meminta event-stream), mengirim text/plain"
    );
    return new NextResponse(
      "Finance Koding Keliling MCP Server (Stateless) is active.",
      {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      }
    );
  }

  console.log("📡 Streamable HTTP connection initiated by AI Host...");

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const response = await transport.handleRequest(req);

  const url = new URL(req.url);
  const baseUrl = `${url.protocol}//${url.host}`;

  response.headers.set(
    "Link",
    `<${baseUrl}/.well-known/oauth-protected-resource>; rel="configuration"`
  );
  response.headers.set("X-Accel-Buffering", "no");

  console.log("====== 📡 [MCP] KONEKSI AKTIF ======\n");
  return response;
}
