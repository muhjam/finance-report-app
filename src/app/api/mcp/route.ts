import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { resolveUserId, unauthorizedResponse } from '@/lib/mcp-auth';
import { createMcpServer } from '@/lib/mcp-logic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Tools yang TIDAK butuh auth
const PUBLIC_TOOLS = new Set(['list_categories']);

// Tools yang inject userId ke params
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

export async function GET(req: Request): Promise<Response> {
  const accept = req.headers.get('accept') || '';
  const baseUrl = getBaseUrl(req);

  // Browser health check
  if (!accept.includes('text/event-stream')) {
    return new Response('Koding Keliling Finance MCP Server (Stateless) is active.', {
      status: 200,
      headers: {
        'Content-Type': 'text/plain',
        'X-Accel-Buffering': 'no',
      },
    });
  }

  // SSE handshake untuk AI host
  const server = createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
  });

  const response = await transport.handleRequest(req, server);
  return new Response(response.body, {
    status: response.status,
    headers: {
      ...Object.fromEntries(response.headers.entries()),
      'X-Accel-Buffering': 'no',
      Link: `<${baseUrl}/.well-known/oauth-protected-resource>; rel="oauth-protected-resource"`,
    },
  });
}

export async function POST(req: Request): Promise<Response> {
  const baseUrl = getBaseUrl(req);

  // Clone body untuk inspect sebelum diteruskan ke SDK
  const rawBody = await req.text();
  let jsonBody: any = null;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Lazy Auth — cek sebelum proses
  const method = jsonBody?.method as string | undefined;
  const toolName = jsonBody?.params?.name as string | undefined;

  const isToolCall = method === 'tools/call';
  const isProtected = isToolCall && toolName && PROTECTED_TOOLS.has(toolName);

  let userId: string | null = null;

  if (isProtected) {
    userId = await resolveUserId(req);
    if (!userId) {
      return unauthorizedResponse(baseUrl);
    }
    // Inject userId ke arguments supaya tools bisa pakai
    if (jsonBody.params?.arguments !== undefined) {
      jsonBody.params.arguments.userId = userId;
    } else {
      jsonBody.params = { ...jsonBody.params, arguments: { userId } };
    }
  }

  // Re-build request dengan body yang sudah di-mutate
  const mutatedReq = new Request(req.url, {
    method: req.method,
    headers: req.headers,
    body: JSON.stringify(jsonBody),
  });

  const server = createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const response = await transport.handleRequest(mutatedReq, server);
  return new Response(response.body, {
    status: response.status,
    headers: {
      ...Object.fromEntries(response.headers.entries()),
      'X-Accel-Buffering': 'no',
    },
  });
}
