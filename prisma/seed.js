import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding finance-app...');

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
  console.log('  ✓ Kategori: enum ReportCategory (GAJI_TUNJANGAN, OPERASIONAL, MARKETING, INFRASTRUKTUR, PAJAK, INVESTASI, LAIN_LAIN)');

  console.log('✅ Seeding selesai!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
