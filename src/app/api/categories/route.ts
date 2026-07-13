import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
  try {
    const categories = await prisma.reportCategory.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { reports: true } } },
    });
    return NextResponse.json(categories);
  } catch (error) {
    return NextResponse.json({ error: 'Gagal mengambil kategori' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, description, color } = body;

    if (!name) {
      return NextResponse.json({ error: 'Nama kategori wajib diisi' }, { status: 400 });
    }

    const category = await prisma.reportCategory.create({
      data: { name, description, color: color || '#22c55e' },
    });

    return NextResponse.json(category, { status: 201 });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return NextResponse.json({ error: 'Nama kategori sudah ada' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Gagal membuat kategori' }, { status: 500 });
  }
}
