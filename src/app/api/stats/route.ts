import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    // Resolve userId if provided
    const userId = req.headers.get('x-user-id') || undefined;
    const userFilter = userId ? { userId } : {};

    const totalReports = await prisma.financialReport.count({ where: userFilter });

    const incomeResult = await prisma.financialReport.aggregate({
      where: { ...userFilter, type: 'INCOME' },
      _sum: { amount: true },
    });
    const totalIncome = incomeResult._sum.amount || 0;

    const expenseResult = await prisma.financialReport.aggregate({
      where: { ...userFilter, type: 'EXPENSE' },
      _sum: { amount: true },
    });
    const totalExpense = expenseResult._sum.amount || 0;

    const netBalance = totalIncome - totalExpense;

    // Reports per status
    const statusCounts = await prisma.financialReport.groupBy({
      by: ['status'],
      where: userFilter,
      _count: { status: true },
    });

    // Recent reports
    const recentReports = await prisma.financialReport.findMany({
      where: userFilter,
      take: 5,
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    });

    // Monthly trends for the last 6 months
    const now = new Date();
    const trends = [];
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const nextMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

      const income = await prisma.financialReport.aggregate({
        where: { ...userFilter, type: 'INCOME', date: { gte: date, lt: nextMonth } },
        _sum: { amount: true },
      });
      const expense = await prisma.financialReport.aggregate({
        where: { ...userFilter, type: 'EXPENSE', date: { gte: date, lt: nextMonth } },
        _sum: { amount: true },
      });

      trends.push({
        month: date.toLocaleString('id-ID', { month: 'short' }),
        income: income._sum.amount || 0,
        expense: expense._sum.amount || 0,
      });
    }

    // Category breakdown
    const categoryBreakdown = await prisma.financialReport.groupBy({
      by: ['categoryId'],
      where: userFilter,
      _sum: { amount: true },
      _count: { id: true },
    });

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
