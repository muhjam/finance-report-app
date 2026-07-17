import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  CODE_TTL_MS,
  generateAuthCode,
  MCP_DEFAULT_CLIENT_ID,
} from "@/lib/mcp-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = body.userId as string | undefined;
    const clientId = (body.clientId as string) || MCP_DEFAULT_CLIENT_ID;
    const codeChallenge = body.codeChallenge as string | undefined;
    const codeChallengeMethod = body.codeChallengeMethod as string | undefined;

    if (!userId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const code = generateAuthCode();

    await prisma.mcpOAuthToken.create({
      data: {
        userId,
        code,
        codeChallenge: codeChallenge || null,
        codeChallengeMethod: codeChallengeMethod || null,
        clientId,
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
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
