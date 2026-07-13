import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import prisma from '@/lib/prisma';

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'Koding Keliling Finance MCP',
    version: '1.0.0',
  });

  // ─── PUBLIC TOOLS ──────────────────────────────────────────────────────────

  // List all categories
  server.tool(
    'list_categories',
    'Tampilkan semua kategori laporan keuangan',
    {},
    async () => {
      const categories = await prisma.reportCategory.findMany({
        orderBy: { name: 'asc' },
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(categories, null, 2),
          },
        ],
      };
    }
  );

  // ─── PROTECTED TOOLS (butuh userId) ───────────────────────────────────────

  // Get my financial reports
  server.tool(
    'get_my_reports',
    'Tampilkan laporan keuangan milik user yang sedang login. Bisa filter by type (INCOME/EXPENSE), status (DRAFT/SUBMITTED/APPROVED/REJECTED), atau search keyword.',
    {
      type: z.enum(['INCOME', 'EXPENSE']).optional().describe('Filter tipe: INCOME atau EXPENSE'),
      status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).optional().describe('Filter status laporan'),
      search: z.string().optional().describe('Kata kunci pencarian judul atau deskripsi'),
      userId: z.string().describe('ID user (wajib, dari context auth)'),
    },
    async ({ type, status, search, userId }) => {
      const reports = await prisma.financialReport.findMany({
        where: {
          userId,
          ...(type ? { type } : {}),
          ...(status ? { status } : {}),
          ...(search
            ? {
                OR: [
                  { title: { contains: search, mode: 'insensitive' } },
                  { description: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: { category: true },
        orderBy: { date: 'desc' },
        take: 20,
      });
      return {
        content: [
          {
            type: 'text',
            text:
              reports.length === 0
                ? 'Tidak ada laporan keuangan ditemukan.'
                : JSON.stringify(reports, null, 2),
          },
        ],
      };
    }
  );

  // Create a financial report
  server.tool(
    'create_report',
    'Buat laporan keuangan baru (pemasukan atau pengeluaran).',
    {
      title: z.string().describe('Judul laporan, contoh: Gaji Juli 2026'),
      type: z.enum(['INCOME', 'EXPENSE']).describe('Tipe: INCOME (pemasukan) atau EXPENSE (pengeluaran)'),
      amount: z.number().positive().describe('Jumlah dalam Rupiah, contoh: 5000000'),
      date: z.string().describe('Tanggal laporan format YYYY-MM-DD, contoh: 2026-07-13'),
      status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).optional().describe('Status laporan, default: DRAFT'),
      description: z.string().optional().describe('Deskripsi singkat laporan'),
      notes: z.string().optional().describe('Catatan tambahan'),
      categoryId: z.string().optional().describe('ID kategori (opsional)'),
      userId: z.string().describe('ID user (wajib, dari context auth)'),
    },
    async ({ title, type, amount, date, status, description, notes, categoryId, userId }) => {
      const report = await prisma.financialReport.create({
        data: {
          title,
          type,
          amount,
          date: new Date(date),
          status: status || 'DRAFT',
          description: description || null,
          notes: notes || null,
          categoryId: categoryId || null,
          userId,
        },
        include: { category: true },
      });
      return {
        content: [
          {
            type: 'text',
            text: `✅ Laporan berhasil dibuat!\n\n${JSON.stringify(report, null, 2)}`,
          },
        ],
      };
    }
  );

  // Update a financial report
  server.tool(
    'update_report',
    'Update laporan keuangan yang sudah ada berdasarkan ID.',
    {
      id: z.string().describe('ID laporan yang akan diupdate'),
      title: z.string().optional().describe('Judul baru'),
      type: z.enum(['INCOME', 'EXPENSE']).optional().describe('Tipe baru'),
      amount: z.number().positive().optional().describe('Jumlah baru dalam Rupiah'),
      date: z.string().optional().describe('Tanggal baru format YYYY-MM-DD'),
      status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).optional().describe('Status baru'),
      description: z.string().optional().describe('Deskripsi baru'),
      notes: z.string().optional().describe('Catatan baru'),
      categoryId: z.string().optional().describe('ID kategori baru'),
      userId: z.string().describe('ID user (wajib, dari context auth)'),
    },
    async ({ id, title, type, amount, date, status, description, notes, categoryId, userId }) => {
      // Verify ownership
      const existing = await prisma.financialReport.findUnique({ where: { id } });
      if (!existing) {
        return { content: [{ type: 'text', text: `❌ Laporan dengan ID "${id}" tidak ditemukan.` }] };
      }
      if (existing.userId !== userId) {
        return { content: [{ type: 'text', text: '❌ Anda tidak memiliki akses untuk mengupdate laporan ini.' }] };
      }

      const updated = await prisma.financialReport.update({
        where: { id },
        data: {
          ...(title !== undefined && { title }),
          ...(type !== undefined && { type }),
          ...(amount !== undefined && { amount }),
          ...(date !== undefined && { date: new Date(date) }),
          ...(status !== undefined && { status }),
          ...(description !== undefined && { description }),
          ...(notes !== undefined && { notes }),
          ...(categoryId !== undefined && { categoryId: categoryId || null }),
        },
        include: { category: true },
      });
      return {
        content: [
          {
            type: 'text',
            text: `✅ Laporan berhasil diupdate!\n\n${JSON.stringify(updated, null, 2)}`,
          },
        ],
      };
    }
  );

  // Delete a financial report
  server.tool(
    'delete_report',
    'Hapus laporan keuangan berdasarkan ID.',
    {
      id: z.string().describe('ID laporan yang akan dihapus'),
      userId: z.string().describe('ID user (wajib, dari context auth)'),
    },
    async ({ id, userId }) => {
      const existing = await prisma.financialReport.findUnique({ where: { id } });
      if (!existing) {
        return { content: [{ type: 'text', text: `❌ Laporan dengan ID "${id}" tidak ditemukan.` }] };
      }
      if (existing.userId !== userId) {
        return { content: [{ type: 'text', text: '❌ Anda tidak memiliki akses untuk menghapus laporan ini.' }] };
      }

      await prisma.financialReport.delete({ where: { id } });
      return {
        content: [
          {
            type: 'text',
            text: `✅ Laporan "${existing.title}" (ID: ${id}) berhasil dihapus.`,
          },
        ],
      };
    }
  );

  // Get financial summary / stats
  server.tool(
    'get_financial_summary',
    'Tampilkan ringkasan keuangan: total pemasukan, pengeluaran, saldo bersih, dan tren 6 bulan terakhir.',
    {
      userId: z.string().describe('ID user (wajib, dari context auth)'),
    },
    async ({ userId }) => {
      const [totalReports, incomeResult, expenseResult, recentReports] = await Promise.all([
        prisma.financialReport.count({ where: { userId } }),
        prisma.financialReport.aggregate({ where: { userId, type: 'INCOME' }, _sum: { amount: true } }),
        prisma.financialReport.aggregate({ where: { userId, type: 'EXPENSE' }, _sum: { amount: true } }),
        prisma.financialReport.findMany({
          where: { userId },
          take: 5,
          include: { category: true },
          orderBy: { date: 'desc' },
        }),
      ]);

      const totalIncome = incomeResult._sum.amount || 0;
      const totalExpense = expenseResult._sum.amount || 0;
      const netBalance = totalIncome - totalExpense;

      const now = new Date();
      const trends = [];
      for (let i = 5; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const [inc, exp] = await Promise.all([
          prisma.financialReport.aggregate({ where: { userId, type: 'INCOME', date: { gte: start, lt: end } }, _sum: { amount: true } }),
          prisma.financialReport.aggregate({ where: { userId, type: 'EXPENSE', date: { gte: start, lt: end } }, _sum: { amount: true } }),
        ]);
        trends.push({
          month: start.toLocaleString('id-ID', { month: 'long', year: 'numeric' }),
          income: inc._sum.amount || 0,
          expense: exp._sum.amount || 0,
        });
      }

      const summary = {
        totalReports,
        totalIncome,
        totalExpense,
        netBalance,
        trends,
        recentReports: recentReports.map((r) => ({
          id: r.id,
          title: r.title,
          type: r.type,
          amount: r.amount,
          date: r.date,
          status: r.status,
          category: r.category?.name || null,
        })),
      };

      return {
        content: [
          {
            type: 'text',
            text: `📊 Ringkasan Keuangan\n\n` +
              `💰 Total Pemasukan : Rp ${totalIncome.toLocaleString('id-ID')}\n` +
              `💸 Total Pengeluaran: Rp ${totalExpense.toLocaleString('id-ID')}\n` +
              `🏦 Saldo Bersih    : Rp ${netBalance.toLocaleString('id-ID')}\n` +
              `📄 Total Laporan   : ${totalReports}\n\n` +
              `Detail:\n${JSON.stringify(summary, null, 2)}`,
          },
        ],
      };
    }
  );

  // Create category
  server.tool(
    'create_category',
    'Buat kategori laporan keuangan baru.',
    {
      name: z.string().describe('Nama kategori, contoh: Operasional'),
      description: z.string().optional().describe('Deskripsi kategori'),
      color: z.string().optional().describe('Warna hex, contoh: #16a34a'),
      userId: z.string().describe('ID user (wajib, dari context auth)'),
    },
    async ({ name, description, color }) => {
      try {
        const category = await prisma.reportCategory.create({
          data: { name, description: description || null, color: color || '#22c55e' },
        });
        return {
          content: [{ type: 'text', text: `✅ Kategori "${name}" berhasil dibuat!\n\n${JSON.stringify(category, null, 2)}` }],
        };
      } catch (e: any) {
        if (e.code === 'P2002') {
          return { content: [{ type: 'text', text: `❌ Kategori dengan nama "${name}" sudah ada.` }] };
        }
        throw e;
      }
    }
  );

  return server;
}
