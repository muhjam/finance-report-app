import type {
  ReportCategory,
  ReportStatus,
  ReportType,
} from "@prisma/client";
import prisma from "./prisma";

/** Semua tool dilindungi — Lazy Auth wajib login sebelum tools/call */
export const PROTECTED_TOOLS = [
  "get_finance_stats",
  "list_reports",
  "get_report",
  "create_report",
  "update_report",
  "update_report_status",
  "delete_report",
];

function textResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

async function assertAdmin(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user?.role !== "ADMIN") {
    throw new Error("Unauthorized: peran ADMIN diperlukan");
  }
  return user;
}

export async function handleToolCall(
  name: string,
  args: Record<string, unknown> = {},
  userId?: string,
  baseUrl: string = "http://localhost:3001"
) {
  console.log(`\n👨‍💻  [MCP LOGIC] Tool: "${name}"`);
  if (userId) console.log(`👤  User Context ID: ${userId}`);
  console.log(`📦  Arguments:`, JSON.stringify(args, null, 2));

  if (!userId) {
    throw new Error("Unauthorized: login diperlukan");
  }

  switch (name) {
    case "get_finance_stats": {
      const scope = (args.scope as string) || "mine";
      if (scope === "all") {
        await assertAdmin(userId);
      }

      const userFilter = scope === "all" ? {} : { userId };
      const now = new Date();
      const trendsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

      const [totalReports, typeSums, statusCounts, recentReports, categoryBreakdown, trendRows] =
        await Promise.all([
          prisma.financialReport.count({ where: userFilter }),
          prisma.financialReport.groupBy({
            by: ["type"],
            where: userFilter,
            _sum: { amount: true },
          }),
          prisma.financialReport.groupBy({
            by: ["status"],
            where: userFilter,
            _count: { status: true },
          }),
          prisma.financialReport.findMany({
            where: userFilter,
            take: 5,
            orderBy: { createdAt: "desc" },
          }),
          prisma.financialReport.groupBy({
            by: ["category"],
            where: userFilter,
            _sum: { amount: true },
            _count: { id: true },
          }),
          prisma.financialReport.findMany({
            where: { ...userFilter, date: { gte: trendsStart } },
            select: { type: true, amount: true, date: true },
          }),
        ]);

      const totalIncome =
        typeSums.find((row) => row.type === "INCOME")?._sum.amount || 0;
      const totalExpense =
        typeSums.find((row) => row.type === "EXPENSE")?._sum.amount || 0;

      const trends = [];
      for (let i = 5; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const nextMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        let income = 0;
        let expense = 0;
        for (const row of trendRows) {
          if (row.date >= date && row.date < nextMonth) {
            if (row.type === "INCOME") income += row.amount;
            else expense += row.amount;
          }
        }
        trends.push({
          month: date.toLocaleString("id-ID", { month: "short" }),
          income,
          expense,
        });
      }

      return textResult({
        scope,
        dashboardUrl: `${baseUrl}/dashboard`,
        totalReports,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
        statusCounts,
        recentReports,
        trends,
        categoryBreakdown,
      });
    }

    case "list_reports": {
      const type = args.type as ReportType | undefined;
      const status = args.status as ReportStatus | undefined;
      const category = args.category as ReportCategory | undefined;
      const search = args.search as string | undefined;
      const scope = (args.scope as string) || "mine";
      const limit = Math.min(Number(args.limit) || 20, 50);

      if (scope === "all") {
        await assertAdmin(userId);
      }

      const reports = await prisma.financialReport.findMany({
        where: {
          ...(scope === "all" ? {} : { userId }),
          ...(type ? { type } : {}),
          ...(status ? { status } : {}),
          ...(category ? { category } : {}),
          ...(search
            ? {
                OR: [
                  { title: { contains: search, mode: "insensitive" } },
                  { description: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { date: "desc" },
        take: limit,
      });

      return textResult({
        count: reports.length,
        reportsUrl: `${baseUrl}/reports`,
        reports,
      });
    }

    case "get_report": {
      const reportId = args.reportId as string;
      if (!reportId) throw new Error("reportId wajib diisi");

      const report = await prisma.financialReport.findUnique({
        where: { id: reportId },
        include: { user: { select: { id: true, name: true, email: true } } },
      });

      if (!report) throw new Error("Laporan tidak ditemukan");

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (report.userId !== userId && user?.role !== "ADMIN") {
        throw new Error("Unauthorized: akses laporan ditolak");
      }

      return textResult({
        ...report,
        reportUrl: `${baseUrl}/reports`,
      });
    }

    case "create_report": {
      const { title, description, type, amount, date, status, category, notes } =
        args;

      if (!title || !type || amount === undefined || !date) {
        throw new Error("Field wajib: title, type, amount, date");
      }

      const report = await prisma.financialReport.create({
        data: {
          title: String(title),
          description: description ? String(description) : null,
          type: type as ReportType,
          amount: parseFloat(String(amount)),
          date: new Date(String(date)),
          status: (status as ReportStatus) || "DRAFT",
          category: (category as ReportCategory) || null,
          userId,
          notes: notes ? String(notes) : null,
        },
      });

      return textResult({
        message: "Laporan berhasil dibuat",
        report,
        reportsUrl: `${baseUrl}/reports`,
      });
    }

    case "update_report": {
      const reportId = args.reportId as string;
      if (!reportId) throw new Error("reportId wajib diisi");

      const existing = await prisma.financialReport.findUnique({
        where: { id: reportId },
      });
      if (!existing) throw new Error("Laporan tidak ditemukan");

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (existing.userId !== userId && user?.role !== "ADMIN") {
        throw new Error("Unauthorized: akses laporan ditolak");
      }

      const report = await prisma.financialReport.update({
        where: { id: reportId },
        data: {
          ...(args.title !== undefined && { title: String(args.title) }),
          ...(args.description !== undefined && {
            description: args.description ? String(args.description) : null,
          }),
          ...(args.type !== undefined && { type: args.type as ReportType }),
          ...(args.amount !== undefined && {
            amount: parseFloat(String(args.amount)),
          }),
          ...(args.date !== undefined && { date: new Date(String(args.date)) }),
          ...(args.status !== undefined && {
            status: args.status as ReportStatus,
          }),
          ...(args.category !== undefined && {
            category: (args.category as ReportCategory) || null,
          }),
          ...(args.notes !== undefined && {
            notes: args.notes ? String(args.notes) : null,
          }),
        },
      });

      return textResult({ message: "Laporan berhasil diperbarui", report });
    }

    case "update_report_status": {
      const reportId = args.reportId as string;
      const status = args.status as ReportStatus;
      if (!reportId || !status) {
        throw new Error("reportId dan status wajib diisi");
      }

      await assertAdmin(userId);

      const report = await prisma.financialReport.update({
        where: { id: reportId },
        data: { status },
      });

      return textResult({
        message: `Status laporan diubah menjadi ${status}`,
        report,
      });
    }

    case "delete_report": {
      const reportId = args.reportId as string;
      if (!reportId) throw new Error("reportId wajib diisi");

      const existing = await prisma.financialReport.findUnique({
        where: { id: reportId },
      });
      if (!existing) throw new Error("Laporan tidak ditemukan");

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (existing.userId !== userId && user?.role !== "ADMIN") {
        throw new Error("Unauthorized: akses laporan ditolak");
      }

      await prisma.financialReport.delete({ where: { id: reportId } });
      return textResult({ message: "Laporan berhasil dihapus", reportId });
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export const toolDefinitions = [
  {
    name: "get_finance_stats",
    description:
      "Ambil ringkasan statistik keuangan (total income/expense, net balance, tren 6 bulan, breakdown kategori). Gunakan scope 'mine' untuk data sendiri atau 'all' untuk seluruh proyek (ADMIN).",
    inputSchema: {
      type: "object",
      properties: {
        scope: {
          type: "string",
          enum: ["mine", "all"],
          description: "Cakupan data: milik sendiri (mine) atau semua (all, ADMIN)",
        },
      },
    },
  },
  {
    name: "list_reports",
    description:
      "Daftar laporan keuangan dengan filter opsional (type, status, category, search).",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
        category: {
          type: "string",
          enum: [
            "GAJI_TUNJANGAN",
            "OPERASIONAL",
            "MARKETING",
            "INFRASTRUKTUR",
            "PAJAK",
            "INVESTASI",
            "LAIN_LAIN",
          ],
        },
        search: {
          type: "string",
          description: "Cari di judul atau deskripsi laporan",
        },
        scope: {
          type: "string",
          enum: ["mine", "all"],
          description: "mine = laporan sendiri; all = semua (ADMIN)",
        },
        limit: {
          type: "number",
          description: "Jumlah maksimal hasil (default 20, max 50)",
        },
      },
    },
  },
  {
    name: "get_report",
    description: "Ambil detail satu laporan keuangan berdasarkan reportId.",
    inputSchema: {
      type: "object",
      properties: {
        reportId: { type: "string", description: "UUID laporan keuangan" },
      },
      required: ["reportId"],
    },
  },
  {
    name: "create_report",
    description: "Buat laporan keuangan baru (pemasukan atau pengeluaran).",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        amount: { type: "number", description: "Nominal dalam Rupiah" },
        date: {
          type: "string",
          description: "Tanggal laporan ISO 8601 (mis. 2026-07-18)",
        },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
        category: {
          type: "string",
          enum: [
            "GAJI_TUNJANGAN",
            "OPERASIONAL",
            "MARKETING",
            "INFRASTRUKTUR",
            "PAJAK",
            "INVESTASI",
            "LAIN_LAIN",
          ],
        },
        notes: { type: "string" },
      },
      required: ["title", "type", "amount", "date"],
    },
  },
  {
    name: "update_report",
    description: "Perbarui field laporan keuangan yang sudah ada.",
    inputSchema: {
      type: "object",
      properties: {
        reportId: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        amount: { type: "number" },
        date: { type: "string" },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
        category: {
          type: "string",
          enum: [
            "GAJI_TUNJANGAN",
            "OPERASIONAL",
            "MARKETING",
            "INFRASTRUKTUR",
            "PAJAK",
            "INVESTASI",
            "LAIN_LAIN",
          ],
        },
        notes: { type: "string" },
      },
      required: ["reportId"],
    },
  },
  {
    name: "update_report_status",
    description:
      "Ubah status laporan (DRAFT/SUBMITTED/APPROVED/REJECTED). Hanya ADMIN.",
    inputSchema: {
      type: "object",
      properties: {
        reportId: { type: "string" },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
      },
      required: ["reportId", "status"],
    },
  },
  {
    name: "delete_report",
    description: "Hapus laporan keuangan. Pemilik laporan atau ADMIN.",
    inputSchema: {
      type: "object",
      properties: {
        reportId: { type: "string" },
      },
      required: ["reportId"],
    },
  },
];
