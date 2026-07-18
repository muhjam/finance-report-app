import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";

function verifyPkce(
  codeVerifier: string,
  codeChallenge: string,
  method: string | null
): boolean {
  if (!method || method === "plain") {
    return codeVerifier === codeChallenge;
  }
  if (method === "S256") {
    const hash = createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");
    return hash === codeChallenge;
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, string> = {};
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      body = Object.fromEntries(
        Array.from(formData.entries()).map(([k, v]) => [k, String(v)])
      );
    } else {
      try {
        body = await req.json();
      } catch {
        // Fallback for empty or invalid JSON
      }
    }

    let clientId = body.client_id;
    if (!clientId) {
      clientId = "mcp-default-client";
    }

    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Basic ")) {
      try {
        const decoded = Buffer.from(authHeader.substring(6), "base64").toString(
          "utf-8"
        );
        const [id] = decoded.split(":");
        clientId = id;
      } catch {
        console.error("Failed to decode Basic Auth header");
      }
    }

    const { grant_type, code, code_verifier } = body;

    if (
      grant_type !== "authorization_code" &&
      grant_type !== "refresh_token"
    ) {
      return NextResponse.json(
        { error: "unsupported_grant_type" },
        { status: 400 }
      );
    }

    if (grant_type === "authorization_code") {
      if (!code) {
        return NextResponse.json(
          {
            error: "invalid_request",
            error_description: "Code is required",
          },
          { status: 400 }
        );
      }

      const tokenRecord = await prisma.mcpOAuthToken.findUnique({
        where: { code },
        include: { user: true },
      });

      if (
        !tokenRecord ||
        (tokenRecord.expiresAt && tokenRecord.expiresAt < new Date())
      ) {
        return NextResponse.json(
          {
            error: "invalid_grant",
            error_description: "Invalid or expired code",
          },
          { status: 400 }
        );
      }

      if (tokenRecord.codeChallenge) {
        if (!code_verifier) {
          return NextResponse.json(
            {
              error: "invalid_request",
              error_description: "code_verifier is required",
            },
            { status: 400 }
          );
        }
        const valid = verifyPkce(
          code_verifier,
          tokenRecord.codeChallenge,
          tokenRecord.codeChallengeMethod
        );
        if (!valid) {
          return NextResponse.json(
            {
              error: "invalid_grant",
              error_description: "PKCE verification failed",
            },
            { status: 400 }
          );
        }
      }

      const accessToken = randomBytes(32).toString("hex");
      const refreshToken = randomBytes(32).toString("hex");

      await prisma.mcpOAuthToken.update({
        where: { id: tokenRecord.id },
        data: {
          code: null,
          accessToken,
          refreshToken,
          clientId: clientId || tokenRecord.clientId,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      return NextResponse.json({
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: "Bearer",
        expires_in: 30 * 24 * 60 * 60,
      });
    }

    if (grant_type === "refresh_token") {
      const refreshToken = body.refresh_token;
      if (!refreshToken) {
        return NextResponse.json(
          {
            error: "invalid_request",
            error_description: "Refresh token is required",
          },
          { status: 400 }
        );
      }

      const tokenRecord = await prisma.mcpOAuthToken.findUnique({
        where: { refreshToken },
      });

      if (!tokenRecord) {
        return NextResponse.json(
          {
            error: "invalid_grant",
            error_description: "Invalid refresh token",
          },
          { status: 400 }
        );
      }

      const newAccessToken = randomBytes(32).toString("hex");
      const newRefreshToken = randomBytes(32).toString("hex");

      await prisma.mcpOAuthToken.update({
        where: { id: tokenRecord.id },
        data: {
          accessToken: newAccessToken,
          refreshToken: newRefreshToken,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      return NextResponse.json({
        access_token: newAccessToken,
        refresh_token: newRefreshToken,
        token_type: "Bearer",
        expires_in: 30 * 24 * 60 * 60,
      });
    }

    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  } catch (error) {
    console.error("OAuth Token Error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
