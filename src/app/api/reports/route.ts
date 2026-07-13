import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// Helper: resolve userId from Bearer token or x-user-id header
async function getUserFromRequest(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const record = await prisma.oAuthToken.findUnique({ where: { accessToken: token } });
    if (record && (!record.expiresAt || record.expiresAt > new Date())) {
      return record.userId;
    }
  }
  const apiKey = req.headers.get('x-api-key');
  if (apiKey) {
    const user = await prisma.user.findUnique({ where: { apiKey } });
    if (user) return user.id;
  }
  const userId = req.headers.get('x-user-id');
  return userId;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const status = searchParams.get('status');
    const categoryId = searchParams.get('categoryId');
    const search = searchParams.get('search');

    const userId = await getUserFromRequest(req);

    const reports = await prisma.financialReport.findMany({
      where: {
        ...(userId ? { userId } : {}),
        ...(type ? { type: type as any } : {}),
        ...(status ? { status: status as any } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { category: true, user: { select: { id: true, name: true, email: true } } },
      orderBy: { date: 'desc' },
    });

    return NextResponse.json(reports);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Gagal mengambil data laporan' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    // userId bisa dari header (MCP/API) atau dari body (browser client)
    const userId = (await getUserFromRequest(req)) || body.userId || null;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { title, description, type, amount, date, status, categoryId, notes } = body;

    if (!title || !type || !amount || !date) {
      return NextResponse.json({ error: 'Field wajib tidak lengkap' }, { status: 400 });
    }

    const report = await prisma.financialReport.create({
      data: {
        title,
        description,
        type,
        amount: parseFloat(amount),
        date: new Date(date),
        status: status || 'DRAFT',
        categoryId: categoryId || null,
        userId,
        notes,
      },
      include: { category: true },
    });

    return NextResponse.json(report, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Gagal membuat laporan' }, { status: 500 });
  }
}
