import { createHash, randomBytes } from "node:crypto";
import prisma from "./prisma";

export const MCP_DEFAULT_CLIENT_ID = "mcp-default-client";
export const CODE_TTL_MS = 10 * 60 * 1000; // 10 menit
export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari

export function generateAuthCode(): string {
  return randomBytes(24).toString("hex");
}

export function generateAccessToken(): string {
  return randomBytes(32).toString("hex");
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("hex");
}

export function generateApiKey(): string {
  return "fk_" + randomBytes(16).toString("hex");
}

/** Verifikasi PKCE S256: BASE64URL(SHA256(code_verifier)) === code_challenge */
export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  const hash = createHash("sha256").update(codeVerifier).digest();
  const computed = hash
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return computed === codeChallenge;
}

/**
 * Resolve userId dari Bearer token:
 * 1. mcp_oauth_tokens.accessToken (belum expired)
 * 2. Fallback: User.apiKey
 * 3. Fallback: mcp_api_keys.key (belum expired)
 */
export async function getUserIdFromToken(
  authHeader: string | null
): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.substring(7);
  if (!token) return null;

  const oauthToken = await prisma.mcpOAuthToken.findUnique({
    where: { accessToken: token },
    select: { userId: true, expiresAt: true },
  });

  if (
    oauthToken &&
    (!oauthToken.expiresAt || oauthToken.expiresAt > new Date())
  ) {
    return oauthToken.userId;
  }

  const userByApiKey = await prisma.user.findUnique({
    where: { apiKey: token },
    select: { id: true },
  });

  if (userByApiKey) {
    return userByApiKey.id;
  }

  const mcpKey = await prisma.mcpApiKey.findUnique({
    where: { key: token },
    select: { userId: true, expiresAt: true },
  });

  if (mcpKey && (!mcpKey.expiresAt || mcpKey.expiresAt > new Date())) {
    return mcpKey.userId;
  }

  return null;
}
