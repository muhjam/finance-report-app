import prisma from '@/lib/prisma';

/**
 * Resolve userId dari:
 * 1. Bearer token (OAuthToken.accessToken)
 * 2. x-api-key header (User.apiKey)
 * 3. Fallback: x-user-id header (browser client)
 */
export async function resolveUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.get('authorization');

  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    try {
      const record = await prisma.oAuthToken.findUnique({
        where: { accessToken: token },
      });
      if (record && (!record.expiresAt || record.expiresAt > new Date())) {
        return record.userId;
      }
    } catch {
      // ignore db error — treat as unauthorized
    }
  }

  const apiKey = req.headers.get('x-api-key');
  if (apiKey) {
    try {
      const user = await prisma.user.findUnique({ where: { apiKey } });
      if (user) return user.id;
    } catch {
      // ignore
    }
  }

  return req.headers.get('x-user-id');
}

/**
 * Buat 401 response sesuai spec Lazy Auth MCP:
 * WWW-Authenticate: Bearer realm=..., resource_metadata=...
 */
export function unauthorizedResponse(baseUrl: string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized',
        data: {
          login_url: `${baseUrl}/login`,
          oauth_metadata: {
            issuer: `${baseUrl}/`,
            authorization_endpoint: `${baseUrl}/oauth/authorize`,
            token_endpoint: `${baseUrl}/api/oauth/token`,
          },
        },
      },
      id: null,
    }),
    {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer realm="Koding Keliling Finance", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource"`,
      },
    }
  );
}
