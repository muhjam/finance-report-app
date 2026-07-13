import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';

export async function POST(request: Request) {
  try {
    const { email, name, password } = await request.json();

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return NextResponse.json({ error: 'Email sudah terdaftar' }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash((password || 'Password123%').trim(), 10);

    const user = await prisma.user.create({
      data: { email, name, password: hashedPassword, role: 'USER' },
    });

    const { password: _, ...userWithoutPassword } = user;
    return NextResponse.json(userWithoutPassword);
  } catch (error: any) {
    console.error('Register error:', error);
    return NextResponse.json({ error: 'Registrasi gagal', message: error.message }, { status: 500 });
  }
}
