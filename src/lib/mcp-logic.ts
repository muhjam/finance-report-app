import type { Prisma, ReportStatus, ReportType } from "@prisma/client";
import prisma from "./prisma";

/** Semua tools dilindungi — Lazy Auth wajib Bearer sebelum tools/call */
export const PROTECTED_TOOLS = [
  "get_finance_stats",
  "list_reports",
  "get_report",
  "create_report",
  "update_report",
  "delete_report",
  "list_categories",
  "create_category",
] as const;

type ToolArgs = Record<string, unknown>;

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
    throw new Error("Unauthorized: role ADMIN diperlukan");
  }
  return user;
}

export async function handleToolCall(
  name: string,
  args: ToolArgs = {},
  userId?: string
) {
  console.log(`\n[MCP LOGIC] tool="${name}" userId=${userId || "anonymous"}`);
  console.log("[MCP LOGIC] args:", JSON.stringify(args));

  if (!userId) {
    throw new Error("Unauthorized: login diperlukan");
  }

  switch (name) {
    case "get_finance_stats": {
      const scope = (args.scope as string) || "mine";
      let userFilter: { userId?: string } = { userId };

      if (scope === "all") {
        await assertAdmin(userId);
        userFilter = {};
      }

      const now = new Date();
      const trendsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

      const [totalReports, typeSums, statusCounts, recentReports, trendRows] =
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
            include: { category: true },
            orderBy: { createdAt: "desc" },
          }),
          prisma.financialReport.findMany({
            where: { ...userFilter, date: { gte: trendsStart } },
            select: { type: true, amount: true, date: true },
          }),
        ]);

      const totalIncome =
        typeSums.find((r) => r.type === "INCOME")?._sum.amount || 0;
      const totalExpense =
        typeSums.find((r) => r.type === "EXPENSE")?._sum.amount || 0;

      const trends = [];
      for (let i = 5; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const nextMonth = new Date(
          now.getFullYear(),
          now.getMonth() - i + 1,
          1
        );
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
        totalReports,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
        statusCounts,
        recentReports,
        trends,
      });
    }

    case "list_reports": {
      const type = args.type as ReportType | undefined;
      const status = args.status as ReportStatus | undefined;
      const categoryId = args.categoryId as string | undefined;
      const search = args.search as string | undefined;
      const limit = Math.min(Number(args.limit) || 20, 50);
      const scope = (args.scope as string) || "mine";

      let userFilter: Prisma.FinancialReportWhereInput = { userId };
      if (scope === "all") {
        await assertAdmin(userId);
        userFilter = {};
      }

      const where: Prisma.FinancialReportWhereInput = {
        ...userFilter,
        ...(type ? { type } : {}),
        ...(status ? { status } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      };

      const reports = await prisma.financialReport.findMany({
        where,
        include: {
          category: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { date: "desc" },
        take: limit,
      });

      return textResult({ count: reports.length, reports });
    }

    case "get_report": {
      const id = args.id as string;
      if (!id) throw new Error("Parameter id wajib diisi");

      const report = await prisma.financialReport.findUnique({
        where: { id },
        include: {
          category: true,
          user: { select: { id: true, name: true, email: true } },
        },
      });

      if (!report) throw new Error("Laporan tidak ditemukan");

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (report.userId !== userId && user?.role !== "ADMIN") {
        throw new Error("Unauthorized: laporan milik user lain");
      }

      return textResult(report);
    }

    case "create_report": {
      const { title, description, type, amount, date, status, categoryId, notes } =
        args;

      if (!title || !type || amount === undefined || !date) {
        throw new Error("Field wajib: title, type, amount, date");
      }

      if (type !== "INCOME" && type !== "EXPENSE") {
        throw new Error("type harus INCOME atau EXPENSE");
      }

      const report = await prisma.financialReport.create({
        data: {
          title: String(title),
          description: description ? String(description) : null,
          type: type as ReportType,
          amount: parseFloat(String(amount)),
          date: new Date(String(date)),
          status: (status as ReportStatus) || "DRAFT",
          categoryId: categoryId ? String(categoryId) : null,
          userId,
          notes: notes ? String(notes) : null,
        },
        include: { category: true },
      });

      return textResult(report);
    }

    case "update_report": {
      const id = args.id as string;
      if (!id) throw new Error("Parameter id wajib diisi");

      const existing = await prisma.financialReport.findUnique({
        where: { id },
      });
      if (!existing) throw new Error("Laporan tidak ditemukan");

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (existing.userId !== userId && user?.role !== "ADMIN") {
        throw new Error("Unauthorized: laporan milik user lain");
      }

      const data: Prisma.FinancialReportUpdateInput = {};
      if (args.title !== undefined) data.title = String(args.title);
      if (args.description !== undefined)
        data.description = args.description ? String(args.description) : null;
      if (args.type !== undefined) data.type = args.type as ReportType;
      if (args.amount !== undefined)
        data.amount = parseFloat(String(args.amount));
      if (args.date !== undefined) data.date = new Date(String(args.date));
      if (args.status !== undefined) data.status = args.status as ReportStatus;
      if (args.notes !== undefined)
        data.notes = args.notes ? String(args.notes) : null;
      if (args.categoryId !== undefined) {
        data.category = args.categoryId
          ? { connect: { id: String(args.categoryId) } }
          : { disconnect: true };
      }

      const report = await prisma.financialReport.update({
        where: { id },
        data,
        include: { category: true },
      });

      return textResult(report);
    }

    case "delete_report": {
      const id = args.id as string;
      if (!id) throw new Error("Parameter id wajib diisi");

      const existing = await prisma.financialReport.findUnique({
        where: { id },
      });
      if (!existing) throw new Error("Laporan tidak ditemukan");

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (existing.userId !== userId && user?.role !== "ADMIN") {
        throw new Error("Unauthorized: laporan milik user lain");
      }

      await prisma.financialReport.delete({ where: { id } });
      return textResult({ message: "Laporan berhasil dihapus", id });
    }

    case "list_categories": {
      const categories = await prisma.reportCategory.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { reports: true } } },
      });
      return textResult({ count: categories.length, categories });
    }

    case "create_category": {
      await assertAdmin(userId);
      const name = args.name as string;
      if (!name) throw new Error("Parameter name wajib diisi");

      const category = await prisma.reportCategory.create({
        data: {
          name: String(name),
          description: args.description ? String(args.description) : null,
          color: args.color ? String(args.color) : "#22c55e",
        },
      });

      return textResult(category);
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export const toolDefinitions = [
  {
    name: "get_finance_stats",
    description:
      "Ambil ringkasan statistik keuangan (total laporan, income, expense, net balance, tren 6 bulan). Default scope=mine. Gunakan scope=all untuk ADMIN melihat seluruh data.",
    inputSchema: {
      type: "object",
      properties: {
        scope: {
          type: "string",
          enum: ["mine", "all"],
          description: "mine = data user login; all = semua data (ADMIN)",
        },
      },
    },
  },
  {
    name: "list_reports",
    description:
      "Daftar laporan keuangan dengan filter opsional (type, status, categoryId, search).",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
        categoryId: { type: "string" },
        search: { type: "string", description: "Cari di title/description" },
        limit: { type: "number", description: "Max hasil (default 20, max 50)" },
        scope: { type: "string", enum: ["mine", "all"] },
      },
    },
  },
  {
    name: "get_report",
    description: "Ambil detail satu laporan keuangan berdasarkan ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID laporan" },
      },
      required: ["id"],
    },
  },
  {
    name: "create_report",
    description: "Buat laporan keuangan baru (INCOME atau EXPENSE).",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        amount: { type: "number" },
        date: { type: "string", description: "ISO date, contoh 2026-07-17" },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
        categoryId: { type: "string" },
        notes: { type: "string" },
      },
      required: ["title", "type", "amount", "date"],
    },
  },
  {
    name: "update_report",
    description: "Update laporan keuangan milik user (atau ADMIN).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        amount: { type: "number" },
        date: { type: "string" },
        status: {
          type: "string",
          enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
        },
        categoryId: { type: "string" },
        notes: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "delete_report",
    description: "Hapus laporan keuangan milik user (atau ADMIN).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "list_categories",
    description: "Daftar kategori laporan keuangan.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_category",
    description: "Buat kategori laporan baru (ADMIN only).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        color: { type: "string", description: "Hex color, default #22c55e" },
      },
      required: ["name"],
    },
  },
];
