export type Role = 'ADMIN' | 'USER';

export interface User {
  id: string;
  email: string;
  name?: string | null;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  apiKey?: string | null;
}

export type ReportType = 'INCOME' | 'EXPENSE';
export type ReportStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface ReportCategory {
  id: string;
  name: string;
  description?: string | null;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface FinancialReport {
  id: string;
  title: string;
  description?: string | null;
  type: ReportType;
  amount: number;
  date: Date;
  status: ReportStatus;
  categoryId?: string | null;
  userId: string;
  notes?: string | null;
  createdAt: Date;
  updatedAt: Date;
  category?: ReportCategory | null;
  user?: User | null;
}
