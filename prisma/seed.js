import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding finance-app...');

  // Default categories
  const categories = [
    { name: 'Gaji & Tunjangan', color: '#16a34a' },
    { name: 'Operasional', color: '#2563eb' },
    { name: 'Marketing', color: '#7c3aed' },
    { name: 'Infrastruktur', color: '#0891b2' },
    { name: 'Pajak', color: '#dc2626' },
    { name: 'Investasi', color: '#d97706' },
    { name: 'Lain-lain', color: '#6b7280' },
  ];

  for (const cat of categories) {
    await prisma.reportCategory.upsert({
      where: { name: cat.name },
      update: {},
      create: cat,
    });
    console.log(`  ✓ Kategori: ${cat.name}`);
  }

  // Default admin user
  const hashedPassword = await bcrypt.hash('Password123%', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@kodingkeliling.com' },
    update: {
      password: hashedPassword,
      name: 'Admin Koding Keliling',
      role: 'ADMIN',
    },
    create: {
      email: 'admin@kodingkeliling.com',
      name: 'Admin Koding Keliling',
      password: hashedPassword,
      role: 'ADMIN',
    },
  });
  console.log(`  ✓ Admin: ${admin.email}`);

  console.log('✅ Seeding selesai!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
