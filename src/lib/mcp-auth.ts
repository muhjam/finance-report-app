import prisma from "./prisma";

/**
 * Resolve userId from Authorization Bearer token.
 * 1. mcp_oauth_tokens.accessToken (not expired)
 * 2. User.apiKey
 * 3. mcp_api_keys.key (not expired)
 */
export async function getUserIdFromToken(
  authHeader: string | null
): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.substring(7);

  const tokenRecord = await prisma.mcpOAuthToken.findUnique({
    where: { accessToken: token },
    select: { userId: true, expiresAt: true },
  });

  if (
    tokenRecord &&
    (!tokenRecord.expiresAt || tokenRecord.expiresAt > new Date())
  ) {
    return tokenRecord.userId;
  }

  const user = await prisma.user.findUnique({
    where: { apiKey: token },
    select: { id: true },
  });

  if (user) {
    return user.id;
  }

  const apiKeyRecord = await prisma.mcpApiKey.findUnique({
    where: { key: token },
    select: { userId: true, expiresAt: true },
  });

  if (
    apiKeyRecord &&
    (!apiKeyRecord.expiresAt || apiKeyRecord.expiresAt > new Date())
  ) {
    return apiKeyRecord.userId;
  }

  return null;
}
