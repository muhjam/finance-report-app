import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { generateApiKey } from "@/lib/mcp-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const userId = req.headers.get("x-user-id");

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { apiKey: true },
  });

  const mcpKeys = await prisma.mcpApiKey.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, key: true, label: true, createdAt: true, expiresAt: true },
  });

  return NextResponse.json({
    apiKey: user?.apiKey ?? null,
    mcpKeys,
  });
}

export async function POST(req: NextRequest) {
  const userId = req.headers.get("x-user-id");

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = generateApiKey();

  const [user, mcpKey] = await Promise.all([
    prisma.user.update({
      where: { id: userId },
      data: { apiKey },
    }),
    prisma.mcpApiKey.create({
      data: {
        userId,
        key: apiKey,
        label: "default",
      },
    }),
  ]);

  return NextResponse.json({
    apiKey: user.apiKey,
    mcpKeyId: mcpKey.id,
  });
}
