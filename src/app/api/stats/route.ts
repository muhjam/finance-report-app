import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') || undefined;
    const userFilter = userId ? { userId } : {};

    const now = new Date();
    const trendsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [
      totalReports,
      typeSums,
      statusCounts,
      recentReports,
      categoryBreakdown,
      trendRows,
    ] = await Promise.all([
      prisma.financialReport.count({ where: userFilter }),
      prisma.financialReport.groupBy({
        by: ['type'],
        where: userFilter,
        _sum: { amount: true },
      }),
      prisma.financialReport.groupBy({
        by: ['status'],
        where: userFilter,
        _count: { status: true },
      }),
      prisma.financialReport.findMany({
        where: userFilter,
        take: 5,
        include: { category: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.financialReport.groupBy({
        by: ['categoryId'],
        where: userFilter,
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.financialReport.findMany({
        where: {
          ...userFilter,
          date: { gte: trendsStart },
        },
        select: { type: true, amount: true, date: true },
      }),
    ]);

    const totalIncome =
      typeSums.find((row) => row.type === 'INCOME')?._sum.amount || 0;
    const totalExpense =
      typeSums.find((row) => row.type === 'EXPENSE')?._sum.amount || 0;
    const netBalance = totalIncome - totalExpense;

    const trends = [];
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const nextMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

      let income = 0;
      let expense = 0;
      for (const row of trendRows) {
        if (row.date >= date && row.date < nextMonth) {
          if (row.type === 'INCOME') income += row.amount;
          else expense += row.amount;
        }
      }

      trends.push({
        month: date.toLocaleString('id-ID', { month: 'short' }),
        income,
        expense,
      });
    }

    return NextResponse.json({
      totalReports,
      totalIncome,
      totalExpense,
      netBalance,
      statusCounts,
      recentReports,
      trends,
      categoryBreakdown,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Gagal mengambil statistik' }, { status: 500 });
  }
}
