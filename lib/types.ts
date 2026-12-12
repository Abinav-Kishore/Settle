import type { CaseStatus, DocumentCategory, InvoiceStatus } from "./utils";

export type Buyer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
};

export type Invoice = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amountPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  status: InvoiceStatus;
  overdueDays: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  buyer: Buyer;
  caseId: string | null;
  caseReference: string | null;
  documentCount: number;
};

export type Payment = {
  id: string;
  invoiceId: string;
  amountPaise: number;
  paidOn: string;
  note: string;
  createdAt: string;
};

export type DocumentRecord = {
  id: string;
  invoiceId: string | null;
  caseId: string | null;
  category: DocumentCategory;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

export type CaseRecord = {
  id: string;
  reference: string;
  status: CaseStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amountPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  overdueDays: number;
  buyer: Buyer;
  evidenceCount: number;
};

export type Activity = {
  id: string;
  kind: string;
  message: string;
  createdAt: string;
};

export type NotificationRecord = {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  readAt: string | null;
  createdAt: string;
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  businessName: string;
  createdAt: string;
};

export type DashboardData = {
  totalOutstandingPaise: number;
  overdueInvoiceCount: number;
  recoveredPaise: number;
  recoveredLast30Paise: number;
  activeCaseCount: number;
  invoiceCount: number;
  paidInvoiceCount: number;
  recentInvoices: Invoice[];
  upcoming: Invoice[];
  overdueInvoices: Invoice[];
  cases: CaseRecord[];
  trend: { month: string; label: string; invoicedPaise: number; recoveredPaise: number }[];
  unreadNotifications: number;
};
