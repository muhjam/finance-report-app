import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = body.userId as string | undefined;
    const clientId = (body.clientId as string) || "mcp-default-client";
    const { codeChallenge, codeChallengeMethod } = body;

    if (!userId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const code = randomBytes(24).toString("hex");

    await prisma.mcpOAuthToken.create({
      data: {
        userId,
        code,
        codeChallenge: codeChallenge || null,
        codeChallengeMethod: codeChallengeMethod || null,
        clientId,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    return NextResponse.json({ code });
  } catch (error) {
    console.error("OAuth Authorize Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
