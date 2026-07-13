import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { randomBytes } from "node:crypto";

export async function GET(req: NextRequest) {
  const userId = req.headers.get("x-user-id");
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { apiKey: true },
  });

  return NextResponse.json({ apiKey: user?.apiKey });
}

export async function POST(req: NextRequest) {
  const userId = req.headers.get("x-user-id");
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const apiKey = "kk_" + randomBytes(16).toString('hex');

  const user = await prisma.user.update({
    where: { id: userId },
    data: { apiKey },
  });

  return NextResponse.json({ apiKey: user.apiKey });
}
