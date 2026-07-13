import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import prisma from '@/lib/prisma';

/**
 * userId di-inject via closure — TIDAK pernah muncul sebagai parameter tool.
 * ChatGPT tidak perlu tahu userId; server resolve dari Bearer token.
 */
export function createMcpServer(userId?: string | null): McpServer {
  const server = new McpServer({
    name: 'Koding Keliling Finance MCP',
    version: '1.0.0',
  });

  function requireAuth(): string {
    if (!userId) throw new Error('UNAUTHORIZED');
    return userId;
  }

  // ── PUBLIC ─────────────────────────────────────────────────────────────────

  server.tool('list_categories', 'Tampilkan semua kategori laporan keuangan.', {}, async () => {
    const cats = await prisma.reportCategory.findMany({ orderBy: { name: 'asc' } });
    if (!cats.length) return { content: [{ type: 'text', text: 'Belum ada kategori.' }] };
    const list = cats.map(c => `• ${c.name} (id: ${c.id})`).join('\n');
    return { content: [{ type: 'text', text: `Kategori tersedia:\n${list}` }] };
  });

  // ── PROTECTED ──────────────────────────────────────────────────────────────

  server.tool('get_my_reports', 'Tampilkan laporan keuangan milik saya. Bisa filter by type, status, atau kata kunci.',
    {
      type: z.enum(['INCOME', 'EXPENSE']).optional().describe('Filter: INCOME atau EXPENSE'),
      status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).optional().describe('Filter status'),
      search: z.string().optional().describe('Kata kunci pencarian'),
    },
    async ({ type, status, search }) => {
      const uid = requireAuth();
      const reports = await prisma.financialReport.findMany({
        where: {
          userId: uid,
          ...(type ? { type } : {}),
          ...(status ? { status } : {}),
          ...(search ? { OR: [{ title: { contains: search, mode: 'insensitive' } }, { description: { contains: search, mode: 'insensitive' } }] } : {}),
        },
        include: { category: true },
        orderBy: { date: 'desc' },
        take: 20,
      });
      if (!reports.length) return { content: [{ type: 'text', text: 'Tidak ada laporan ditemukan.' }] };
      const lines = reports.map(r =>
        `• [${r.type}] ${r.title} — Rp ${r.amount.toLocaleString('id-ID')} | ${new Date(r.date).toLocaleDateString('id-ID')} | ${r.status}${r.category ? ` | ${r.category.name}` : ''} (id: ${r.id})`
      ).join('\n');
      return { content: [{ type: 'text', text: `Laporan Anda (${reports.length}):\n\n${lines}` }] };
    }
  );

  server.tool('create_report', 'Buat laporan keuangan baru.',
    {
      title: z.string().describe('Judul laporan'),
      type: z.enum(['INCOME', 'EXPENSE']).describe('INCOME = pemasukan, EXPENSE = pengeluaran'),
      amount: z.number().positive().describe('Jumlah dalam Rupiah'),
      date: z.string().describe('Tanggal format YYYY-MM-DD'),
      status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).optional().describe('Default: DRAFT'),
      description: z.string().optional().describe('Deskripsi singkat'),
      notes: z.string().optional().describe('Catatan tambahan'),
      categoryId: z.string().optional().describe('ID kategori — gunakan list_categories untuk melihat pilihan'),
    },
    async ({ title, type, amount, date, status, description, notes, categoryId }) => {
      const uid = requireAuth();
      const report = await prisma.financialReport.create({
        data: { title, type, amount, date: new Date(date), status: status || 'DRAFT', description: description || null, notes: notes || null, categoryId: categoryId || null, userId: uid },
        include: { category: true },
      });
      return {
        content: [{ type: 'text', text: `✅ Laporan dibuat!\nJudul: ${report.title}\nTipe: ${report.type}\nJumlah: Rp ${report.amount.toLocaleString('id-ID')}\nTanggal: ${new Date(report.date).toLocaleDateString('id-ID')}\nStatus: ${report.status}\nKategori: ${report.category?.name || '-'}\nID: ${report.id}` }],
      };
    }
  );

  server.tool('update_report', 'Update laporan keuangan berdasarkan ID.',
    {
      id: z.string().describe('ID laporan'),
      title: z.string().optional(),
      type: z.enum(['INCOME', 'EXPENSE']).optional(),
      amount: z.number().positive().optional().describe('Jumlah baru dalam Rupiah'),
      date: z.string().optional().describe('Tanggal baru YYYY-MM-DD'),
      status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).optional(),
      description: z.string().optional(),
      notes: z.string().optional(),
      categoryId: z.string().optional(),
    },
    async ({ id, title, type, amount, date, status, description, notes, categoryId }) => {
      const uid = requireAuth();
      const existing = await prisma.financialReport.findUnique({ where: { id } });
      if (!existing) return { content: [{ type: 'text', text: `❌ Laporan "${id}" tidak ditemukan.` }] };
      if (existing.userId !== uid) return { content: [{ type: 'text', text: '❌ Tidak punya akses ke laporan ini.' }] };
      const updated = await prisma.financialReport.update({
        where: { id },
        data: {
          ...(title !== undefined && { title }), ...(type !== undefined && { type }),
          ...(amount !== undefined && { amount }), ...(date !== undefined && { date: new Date(date) }),
          ...(status !== undefined && { status }), ...(description !== undefined && { description }),
          ...(notes !== undefined && { notes }), ...(categoryId !== undefined && { categoryId: categoryId || null }),
        },
        include: { category: true },
      });
      return { content: [{ type: 'text', text: `✅ Laporan diupdate!\nJudul: ${updated.title}\nTipe: ${updated.type}\nJumlah: Rp ${updated.amount.toLocaleString('id-ID')}\nStatus: ${updated.status}\nID: ${updated.id}` }] };
    }
  );

  server.tool('delete_report', 'Hapus laporan keuangan berdasarkan ID.',
    { id: z.string().describe('ID laporan yang akan dihapus') },
    async ({ id }) => {
      const uid = requireAuth();
      const existing = await prisma.financialReport.findUnique({ where: { id } });
      if (!existing) return { content: [{ type: 'text', text: `❌ Laporan "${id}" tidak ditemukan.` }] };
      if (existing.userId !== uid) return { content: [{ type: 'text', text: '❌ Tidak punya akses.' }] };
      await prisma.financialReport.delete({ where: { id } });
      return { content: [{ type: 'text', text: `✅ Laporan "${existing.title}" berhasil dihapus.` }] };
    }
  );

  server.tool('get_financial_summary', 'Tampilkan ringkasan keuangan saya: total pemasukan, pengeluaran, saldo bersih, dan tren 6 bulan.', {}, async () => {
    const uid = requireAuth();
    const [total, incR, expR, recent] = await Promise.all([
      prisma.financialReport.count({ where: { userId: uid } }),
      prisma.financialReport.aggregate({ where: { userId: uid, type: 'INCOME' }, _sum: { amount: true } }),
      prisma.financialReport.aggregate({ where: { userId: uid, type: 'EXPENSE' }, _sum: { amount: true } }),
      prisma.financialReport.findMany({ where: { userId: uid }, take: 5, include: { category: true }, orderBy: { date: 'desc' } }),
    ]);
    const income = incR._sum.amount || 0;
    const expense = expR._sum.amount || 0;
    const now = new Date();
    const trends = [];
    for (let i = 5; i >= 0; i--) {
      const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const [inc, exp] = await Promise.all([
        prisma.financialReport.aggregate({ where: { userId: uid, type: 'INCOME', date: { gte: s, lt: e } }, _sum: { amount: true } }),
        prisma.financialReport.aggregate({ where: { userId: uid, type: 'EXPENSE', date: { gte: s, lt: e } }, _sum: { amount: true } }),
      ]);
      trends.push(`  ${s.toLocaleString('id-ID', { month: 'short', year: 'numeric' })}: +Rp ${(inc._sum.amount||0).toLocaleString('id-ID')} / -Rp ${(exp._sum.amount||0).toLocaleString('id-ID')}`);
    }
    const recentLines = recent.map(r => `  • [${r.type}] ${r.title} — Rp ${r.amount.toLocaleString('id-ID')} (${new Date(r.date).toLocaleDateString('id-ID')})`).join('\n');
    return {
      content: [{ type: 'text', text:
        `📊 Ringkasan Keuangan\n\n💰 Pemasukan : Rp ${income.toLocaleString('id-ID')}\n💸 Pengeluaran: Rp ${expense.toLocaleString('id-ID')}\n🏦 Saldo Bersih: Rp ${(income-expense).toLocaleString('id-ID')}\n📄 Total Laporan: ${total}\n\n📈 Tren 6 Bulan:\n${trends.join('\n')}\n\n🕐 Terkini:\n${recentLines||'  (belum ada)'}`
      }],
    };
  });

  server.tool('create_category', 'Buat kategori laporan keuangan baru.',
    {
      name: z.string().describe('Nama kategori'),
      description: z.string().optional().describe('Deskripsi kategori'),
      color: z.string().optional().describe('Warna hex, contoh: #16a34a'),
    },
    async ({ name, description, color }) => {
      requireAuth();
      try {
        const cat = await prisma.reportCategory.create({ data: { name, description: description || null, color: color || '#22c55e' } });
        return { content: [{ type: 'text', text: `✅ Kategori "${name}" dibuat! (id: ${cat.id})` }] };
      } catch (e: any) {
        if (e.code === 'P2002') return { content: [{ type: 'text', text: `❌ Kategori "${name}" sudah ada.` }] };
        throw e;
      }
    }
  );

  return server;
}
