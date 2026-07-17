import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  generateAccessToken,
  generateRefreshToken,
  MCP_DEFAULT_CLIENT_ID,
  TOKEN_TTL_MS,
  verifyPkceS256,
} from "@/lib/mcp-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, string> = {};
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      body = Object.fromEntries(
        [...formData.entries()].map(([k, v]) => [k, String(v)])
      );
    } else {
      try {
        body = await req.json();
      } catch {
        // empty body
      }
    }

    let clientId = body.client_id || MCP_DEFAULT_CLIENT_ID;

    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Basic ")) {
      try {
        const decoded = Buffer.from(authHeader.substring(6), "base64").toString(
          "utf-8"
        );
        const [id] = decoded.split(":");
        if (id) clientId = id;
      } catch {
        console.error("Failed to decode Basic Auth header");
      }
    }

    const grantType = body.grant_type;

    if (
      grantType !== "authorization_code" &&
      grantType !== "refresh_token"
    ) {
      return NextResponse.json(
        { error: "unsupported_grant_type" },
        { status: 400 }
      );
    }

    if (grantType === "authorization_code") {
      const code = body.code;
      const codeVerifier = body.code_verifier;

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
        if (!codeVerifier) {
          return NextResponse.json(
            {
              error: "invalid_request",
              error_description: "code_verifier is required",
            },
            { status: 400 }
          );
        }
        const method = tokenRecord.codeChallengeMethod || "S256";
        if (method === "S256") {
          if (!verifyPkceS256(codeVerifier, tokenRecord.codeChallenge)) {
            return NextResponse.json(
              {
                error: "invalid_grant",
                error_description: "PKCE verification failed",
              },
              { status: 400 }
            );
          }
        } else if (method === "plain") {
          if (codeVerifier !== tokenRecord.codeChallenge) {
            return NextResponse.json(
              {
                error: "invalid_grant",
                error_description: "PKCE verification failed",
              },
              { status: 400 }
            );
          }
        }
      }

      const accessToken = generateAccessToken();
      const refreshToken = generateRefreshToken();

      await prisma.mcpOAuthToken.update({
        where: { id: tokenRecord.id },
        data: {
          code: null,
          accessToken,
          refreshToken,
          clientId: clientId || tokenRecord.clientId,
          expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
        },
      });

      return NextResponse.json({
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: "Bearer",
        expires_in: Math.floor(TOKEN_TTL_MS / 1000),
      });
    }

    // refresh_token grant — rotate both tokens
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

    const newAccessToken = generateAccessToken();
    const newRefreshToken = generateRefreshToken();

    await prisma.mcpOAuthToken.update({
      where: { id: tokenRecord.id },
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      },
    });

    return NextResponse.json({
      access_token: newAccessToken,
      refresh_token: newRefreshToken,
      token_type: "Bearer",
      expires_in: Math.floor(TOKEN_TTL_MS / 1000),
    });
  } catch (error) {
    console.error("OAuth Token Error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
