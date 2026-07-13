import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { randomBytes } from "node:crypto";

export async function POST(req: NextRequest) {
  try {
    let body: any = {};
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      body = Object.fromEntries(formData.entries());
    } else {
      try {
        body = await req.json();
      } catch (e) {
        // empty body
      }
    }

    let clientId = body.client_id || "mcp-default-client";
    let clientSecret = body.client_secret;

    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Basic ")) {
      try {
        const decoded = Buffer.from(authHeader.substring(6), "base64").toString("utf-8");
        const [id, secret] = decoded.split(":");
        clientId = id;
        clientSecret = secret;
      } catch (e) {
        console.error("Failed to decode Basic Auth header");
      }
    }

    const { grant_type, code, code_verifier } = body;

    if (grant_type !== "authorization_code" && grant_type !== "refresh_token") {
      return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400 });
    }

    if (grant_type === "authorization_code") {
      if (!code) {
        return NextResponse.json({ error: "invalid_request", error_description: "Code is required" }, { status: 400 });
      }

      const tokenRecord = await prisma.oAuthToken.findUnique({
        where: { code },
        include: { user: true },
      });

      if (!tokenRecord || (tokenRecord.expiresAt && tokenRecord.expiresAt < new Date())) {
        return NextResponse.json({ error: "invalid_grant", error_description: "Invalid or expired code" }, { status: 400 });
      }

      const accessToken = randomBytes(32).toString('hex');
      const refreshToken = randomBytes(32).toString('hex');

      await prisma.oAuthToken.update({
        where: { id: tokenRecord.id },
        data: {
          code: null,
          accessToken,
          refreshToken,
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
        return NextResponse.json({ error: "invalid_request", error_description: "Refresh token is required" }, { status: 400 });
      }

      const tokenRecord = await prisma.oAuthToken.findUnique({ where: { refreshToken } });

      if (!tokenRecord) {
        return NextResponse.json({ error: "invalid_grant", error_description: "Invalid refresh token" }, { status: 400 });
      }

      const newAccessToken = randomBytes(32).toString('hex');
      const newRefreshToken = randomBytes(32).toString('hex');

      await prisma.oAuthToken.update({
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
