import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

function getUserFromRequest(req: NextRequest): string | null {
  return req.headers.get('x-user-id');
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const report = await prisma.financialReport.findUnique({
      where: { id },
      include: { category: true, user: { select: { id: true, name: true, email: true } } },
    });

    if (!report) {
      return NextResponse.json({ error: 'Laporan tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json(report);
  } catch {
    return NextResponse.json({ error: 'Gagal mengambil laporan' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const userId = getUserFromRequest(req) || body.userId || null;
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { title, description, type, amount, date, status, categoryId, notes } = body;

    const report = await prisma.financialReport.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(type !== undefined && { type }),
        ...(amount !== undefined && { amount: parseFloat(amount) }),
        ...(date !== undefined && { date: new Date(date) }),
        ...(status !== undefined && { status }),
        ...(categoryId !== undefined && { categoryId: categoryId || null }),
        ...(notes !== undefined && { notes }),
      },
      include: { category: true },
    });

    return NextResponse.json(report);
  } catch {
    return NextResponse.json({ error: 'Gagal mengupdate laporan' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    let userId = getUserFromRequest(req);
    if (!userId) {
      try {
        const body = await req.json();
        userId = body.userId || null;
      } catch { /* no body */ }
    }
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await prisma.financialReport.delete({ where: { id } });
    return NextResponse.json({ message: 'Laporan berhasil dihapus' });
  } catch {
    return NextResponse.json({ error: 'Gagal menghapus laporan' }, { status: 500 });
  }
}
