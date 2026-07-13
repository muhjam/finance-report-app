import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { resolveUserId, unauthorizedResponse } from '@/lib/mcp-auth';
import { createMcpServer } from '@/lib/mcp-logic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Tools yang membutuhkan autentikasi
const PROTECTED_TOOLS = new Set([
  'get_my_reports',
  'create_report',
  'update_report',
  'delete_report',
  'get_financial_summary',
  'create_category',
]);

function getBaseUrl(req: Request): string {
  const url = new URL(req.url);
  return `${url.protocol}//${url.host}`;
}

async function handleMcpRequest(req: Request): Promise<Response> {
  const baseUrl = getBaseUrl(req);
  const method = req.method.toUpperCase();

  // ── GET: health check or SSE handshake ──────────────────────────────────
  if (method === 'GET') {
    const accept = req.headers.get('accept') || '';
    if (!accept.includes('text/event-stream')) {
      return new Response('Koding Keliling Finance MCP Server (Stateless) is active.', {
        headers: { 'Content-Type': 'text/plain', 'X-Accel-Buffering': 'no' },
      });
    }
    const server = createMcpServer(null);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    const response = await transport.handleRequest(req);
    const headers = new Headers(response.headers);
    headers.set('X-Accel-Buffering', 'no');
    headers.set('Link', `<${baseUrl}/.well-known/oauth-protected-resource>; rel="oauth-protected-resource"`);
    return new Response(response.body, { status: response.status, headers });
  }

  // ── POST: JSON-RPC ───────────────────────────────────────────────────────
  if (method === 'POST') {
    let jsonBody: any;
    try {
      const raw = await req.text();
      jsonBody = JSON.parse(raw);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Lazy Auth — resolve userId sebelum teruskan ke SDK
    const rpcMethod = jsonBody?.method as string | undefined;
    const toolName = jsonBody?.params?.name as string | undefined;
    const isProtected = rpcMethod === 'tools/call' && toolName && PROTECTED_TOOLS.has(toolName);

    let userId: string | null = null;
    if (isProtected) {
      userId = await resolveUserId(req);
      if (!userId) return unauthorizedResponse(baseUrl);
    }

    // userId di-inject via closure ke McpServer — tidak perlu di arguments
    const server = createMcpServer(userId);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);

    const response = await transport.handleRequest(req, { parsedBody: jsonBody });
    const headers = new Headers(response.headers);
    headers.set('X-Accel-Buffering', 'no');
    return new Response(response.body, { status: response.status, headers });
  }

  return new Response('Method Not Allowed', { status: 405 });
}

export async function GET(req: Request): Promise<Response> {
  return handleMcpRequest(req);
}

export async function POST(req: Request): Promise<Response> {
  return handleMcpRequest(req);
}
