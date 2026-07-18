import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const userId = req.headers.get("x-user-id");

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [user, mcpKeys] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { apiKey: true },
    }),
    prisma.mcpApiKey.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        key: true,
        label: true,
        createdAt: true,
        expiresAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    apiKey: user?.apiKey ?? null,
    mcpApiKeys: mcpKeys,
  });
}

export async function POST(req: NextRequest) {
  const userId = req.headers.get("x-user-id");

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let label = "default";
  try {
    const body = await req.json();
    if (body?.label) label = String(body.label);
  } catch {
    // no body
  }

  const apiKey = "fk_" + randomBytes(16).toString("hex");

  const [user, mcpKey] = await Promise.all([
    prisma.user.update({
      where: { id: userId },
      data: { apiKey },
    }),
    prisma.mcpApiKey.create({
      data: {
        userId,
        key: apiKey,
        label,
      },
    }),
  ]);

  return NextResponse.json({
    apiKey: user.apiKey,
    mcpApiKey: {
      id: mcpKey.id,
      key: mcpKey.key,
      label: mcpKey.label,
      createdAt: mcpKey.createdAt,
    },
  });
}
