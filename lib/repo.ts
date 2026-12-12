import { db, newId, nowIso } from "./db";
import { sendEmail, type EmailKind } from "./email";
import { daysPastDue, daysUntil, invoiceStatus, type CaseStatus, type DocumentCategory } from "./utils";
import type {
  Activity,
  Buyer,
  CaseRecord,
  DocumentRecord,
  Invoice,
  NotificationRecord,
  Payment,
} from "./types";

/* ────────────────────────── Types ────────────────────────── */

export type {
  Activity,
  Buyer,
  CaseRecord,
  DocumentRecord,
  Invoice,
  NotificationRecord,
  Payment,
} from "./types";

/* ────────────────────────── SQL helpers ────────────────────────── */

const INVOICE_SELECT = `
  SELECT i.*, b.id AS buyer_id, b.name AS buyer_name, b.email AS buyer_email,
         b.phone AS buyer_phone, b.address AS buyer_address,
         COALESCE((SELECT SUM(p.amount_paise) FROM payments p WHERE p.invoice_id = i.id), 0) AS paid_paise,
         (SELECT COUNT(*) FROM documents d WHERE d.invoice_id = i.id) AS document_count,
         c.id AS case_id, c.reference AS case_reference
  FROM invoices i
  JOIN buyers b ON b.id = i.buyer_id
  LEFT JOIN cases c ON c.invoice_id = i.id
`;

const CASE_SELECT = `
  SELECT c.*, i.invoice_number, i.invoice_date, i.due_date, i.amount_paise,
         b.id AS buyer_id, b.name AS buyer_name, b.email AS buyer_email,
         b.phone AS buyer_phone, b.address AS buyer_address,
         COALESCE((SELECT SUM(p.amount_paise) FROM payments p WHERE p.invoice_id = i.id), 0) AS paid_paise,
         (SELECT COUNT(*) FROM documents d WHERE d.case_id = c.id) AS evidence_count
  FROM cases c
  JOIN invoices i ON i.id = c.invoice_id
  JOIN buyers b ON b.id = i.buyer_id
`;

function mapInvoice(row: Record<string, unknown>): Invoice {
  const amount = Number(row.amount_paise);
  const paid = Number(row.paid_paise);
  return {
    id: row.id as string,
    invoiceNumber: row.invoice_number as string,
    invoiceDate: row.invoice_date as string,
    dueDate: row.due_date as string,
    amountPaise: amount,
    paidPaise: paid,
    outstandingPaise: Math.max(0, amount - paid),
    status: invoiceStatus(amount, paid, row.due_date as string),
    overdueDays: daysPastDue(row.due_date as string),
    notes: row.notes as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    buyer: {
      id: row.buyer_id as string,
      name: row.buyer_name as string,
      email: row.buyer_email as string,
      phone: row.buyer_phone as string,
      address: row.buyer_address as string,
    },
    caseId: (row.case_id as string | null) ?? null,
    caseReference: (row.case_reference as string | null) ?? null,
    documentCount: Number(row.document_count ?? 0),
  };
}

function mapCase(row: Record<string, unknown>): CaseRecord {
  const amount = Number(row.amount_paise);
  const paid = Number(row.paid_paise);
  return {
    id: row.id as string,
    reference: row.reference as string,
    status: row.status as CaseStatus,
    notes: row.notes as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    closedAt: (row.closed_at as string | null) ?? null,
    invoiceId: row.invoice_id as string,
    invoiceNumber: row.invoice_number as string,
    invoiceDate: row.invoice_date as string,
    dueDate: row.due_date as string,
    amountPaise: amount,
    paidPaise: paid,
    outstandingPaise: Math.max(0, amount - paid),
    overdueDays: daysPastDue(row.due_date as string),
    buyer: {
      id: row.buyer_id as string,
      name: row.buyer_name as string,
      email: row.buyer_email as string,
      phone: row.buyer_phone as string,
      address: row.buyer_address as string,
    },
    evidenceCount: Number(row.evidence_count ?? 0),
  };
}

function mapDocument(row: Record<string, unknown>): DocumentRecord {
  return {
    id: row.id as string,
    invoiceId: (row.invoice_id as string | null) ?? null,
    caseId: (row.case_id as string | null) ?? null,
    category: row.category as DocumentCategory,
    title: row.title as string,
    filename: row.filename as string,
    mimeType: row.mime_type as string,
    sizeBytes: Number(row.size_bytes),
    createdAt: row.created_at as string,
  };
}

function mapPayment(row: Record<string, unknown>): Payment {
  return {
    id: row.id as string,
    invoiceId: row.invoice_id as string,
    amountPaise: Number(row.amount_paise),
    paidOn: row.paid_on as string,
    note: row.note as string,
    createdAt: row.created_at as string,
  };
}

/* ────────────────────────── Invoices ────────────────────────── */

export function listInvoices(
  userId: string,
  filters: { query?: string; status?: string } = {}
): Invoice[] {
  const rows = db.prepare(`${INVOICE_SELECT} WHERE i.user_id = ? ORDER BY i.due_date ASC`).all(userId) as Record<
    string,
    unknown
  >[];
  const invoices = rows.map(mapInvoice);
  const q = (filters.query ?? "").trim().toLowerCase();
  return invoices.filter((inv) => {
    if (filters.status && filters.status !== "all" && inv.status !== filters.status) return false;
    if (!q) return true;
    return `${inv.invoiceNumber} ${inv.buyer.name} ${inv.buyer.email} ${inv.notes}`
      .toLowerCase()
      .includes(q);
  });
}

export function getInvoice(userId: string, id: string): Invoice | null {
  const row = db
    .prepare(`${INVOICE_SELECT} WHERE i.user_id = ? AND i.id = ?`)
    .get(userId, id) as Record<string, unknown> | undefined;
  return row ? mapInvoice(row) : null;
}

function ensureBuyer(
  userId: string,
  input: { name: string; email?: string; phone?: string; address?: string }
): string {
  const existing = db
    .prepare("SELECT * FROM buyers WHERE user_id = ? AND name = ?")
    .get(userId, input.name) as Record<string, unknown> | undefined;
  if (existing) {
    db.prepare(
      `UPDATE buyers SET email = ?, phone = ?, address = ? WHERE id = ?`
    ).run(
      input.email || (existing.email as string),
      input.phone || (existing.phone as string),
      input.address || (existing.address as string),
      existing.id as string
    );
    return existing.id as string;
  }
  const id = newId();
  db.prepare(
    `INSERT INTO buyers (id, user_id, name, email, phone, address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, input.name, input.email ?? "", input.phone ?? "", input.address ?? "", nowIso());
  return id;
}

export function invoiceNumberExists(userId: string, invoiceNumber: string, exceptId?: string): boolean {
  const row = db
    .prepare("SELECT id FROM invoices WHERE user_id = ? AND LOWER(invoice_number) = LOWER(?)")
    .get(userId, invoiceNumber) as { id: string } | undefined;
  return !!row && row.id !== exceptId;
}

export function createInvoice(
  userId: string,
  input: {
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    amountPaise: number;
    notes?: string;
    buyer: { name: string; email?: string; phone?: string; address?: string };
    payment?: { amountPaise: number; paidOn: string; note?: string } | null;
  }
): Invoice {
  const buyerId = ensureBuyer(userId, input.buyer);
  const id = newId();
  const now = nowIso();
  db.prepare(
    `INSERT INTO invoices (id, user_id, buyer_id, invoice_number, invoice_date, due_date,
       amount_paise, currency, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?)`
  ).run(
    id,
    userId,
    buyerId,
    input.invoiceNumber,
    input.invoiceDate,
    input.dueDate,
    input.amountPaise,
    input.notes ?? "",
    now,
    now
  );
  if (input.payment && input.payment.amountPaise > 0) {
    addPayment(userId, id, input.payment);
  }
  return getInvoice(userId, id)!;
}

export function updateInvoice(
  userId: string,
  id: string,
  input: {
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    amountPaise: number;
    notes: string;
    buyer: { name: string; email?: string; phone?: string; address?: string };
  }
): Invoice | null {
  const current = getInvoice(userId, id);
  if (!current) return null;
  const buyerId = ensureBuyer(userId, input.buyer);
  db.prepare(
    `UPDATE invoices SET buyer_id = ?, invoice_number = ?, invoice_date = ?, due_date = ?,
       amount_paise = ?, notes = ?, updated_at = ? WHERE id = ? AND user_id = ?`
  ).run(
    buyerId,
    input.invoiceNumber,
    input.invoiceDate,
    input.dueDate,
    input.amountPaise,
    input.notes,
    nowIso(),
    id,
    userId
  );
  return getInvoice(userId, id);
}

export function deleteInvoice(userId: string, id: string): boolean {
  const result = db.prepare("DELETE FROM invoices WHERE id = ? AND user_id = ?").run(id, userId);
  return Number(result.changes) > 0;
}

export function listPayments(userId: string, invoiceId: string): Payment[] {
  return (
    db
      .prepare("SELECT * FROM payments WHERE user_id = ? AND invoice_id = ? ORDER BY paid_on DESC")
      .all(userId, invoiceId) as Record<string, unknown>[]
  ).map(mapPayment);
}

export function addPayment(
  userId: string,
  invoiceId: string,
  input: { amountPaise: number; paidOn: string; note?: string }
): Payment {
  const invoice = getInvoice(userId, invoiceId);
  if (!invoice) throw new Error("Invoice not found");
  if (input.amountPaise > invoice.outstandingPaise) {
    throw new Error("Payment is more than the outstanding balance.");
  }
  const id = newId();
  db.prepare(
    `INSERT INTO payments (id, invoice_id, user_id, amount_paise, paid_on, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, invoiceId, userId, input.amountPaise, input.paidOn, input.note ?? "", nowIso());

  const after = getInvoice(userId, invoiceId)!;
  const openCase = after.caseId ? getCase(userId, after.caseId) : null;
  if (openCase && openCase.status !== "closed" && openCase.status !== "payment_received" && after.outstandingPaise === 0) {
    setCaseStatus(userId, openCase.id, "payment_received", "Payment recorded in Settle; balance is now zero.");
  }
  return mapPayment(db.prepare("SELECT * FROM payments WHERE id = ?").get(id) as Record<string, unknown>);
}

export function deletePayment(userId: string, invoiceId: string, paymentId: string): boolean {
  const result = db
    .prepare("DELETE FROM payments WHERE id = ? AND invoice_id = ? AND user_id = ?")
    .run(paymentId, invoiceId, userId);
  return Number(result.changes) > 0;
}

/* ────────────────────────── Documents ────────────────────────── */

export function listDocuments(
  userId: string,
  filters: { invoiceId?: string; caseId?: string; category?: string; query?: string } = {}
): DocumentRecord[] {
  const clauses = ["d.user_id = ?"];
  const params: (string | number)[] = [userId];
  if (filters.invoiceId) {
    clauses.push("d.invoice_id = ?");
    params.push(filters.invoiceId);
  }
  if (filters.caseId) {
    clauses.push("d.case_id = ?");
    params.push(filters.caseId);
  }
  if (filters.category && filters.category !== "all") {
    clauses.push("d.category = ?");
    params.push(filters.category);
  }
  const rows = db
    .prepare(
      `SELECT d.* FROM documents d WHERE ${clauses.join(" AND ")} ORDER BY d.created_at DESC`
    )
    .all(...params) as Record<string, unknown>[];
  const q = (filters.query ?? "").trim().toLowerCase();
  return rows
    .map(mapDocument)
    .filter((d) => !q || `${d.title} ${d.filename} ${d.category}`.toLowerCase().includes(q));
}

export function getDocument(userId: string, id: string): (DocumentRecord & { storageKey: string }) | null {
  const row = db
    .prepare("SELECT * FROM documents WHERE id = ? AND user_id = ?")
    .get(id, userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { ...mapDocument(row), storageKey: row.storage_key as string };
}

export function createDocument(
  userId: string,
  input: {
    invoiceId?: string | null;
    caseId?: string | null;
    category: string;
    title: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    silent?: boolean;
  }
): DocumentRecord {
  const id = newId();
  let caseId = input.caseId ?? null;
  let invoiceId = input.invoiceId ?? null;
  if (caseId) {
    const c = getCase(userId, caseId);
    if (!c) throw new Error("Recovery case not found.");
    invoiceId = invoiceId ?? c.invoiceId;
  }
  if (invoiceId) {
    const inv = getInvoice(userId, invoiceId);
    if (!inv) throw new Error("Invoice not found.");
    if (caseId && inv.caseId !== caseId) throw new Error("Document case does not match the invoice.");
  }
  db.prepare(
    `INSERT INTO documents (id, user_id, invoice_id, case_id, category, title, filename,
       mime_type, size_bytes, storage_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    invoiceId,
    caseId,
    input.category,
    input.title,
    input.filename,
    input.mimeType,
    input.sizeBytes,
    input.storageKey,
    nowIso()
  );
  if (caseId && !input.silent) {
    addActivity(userId, caseId, "evidence", `Evidence added: ${input.title} (${input.category.replace(/_/g, " ")}).`);
  }
  return mapDocument(db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown>);
}

export function updateDocument(
  userId: string,
  id: string,
  input: { title?: string; category?: string }
): DocumentRecord | null {
  const doc = getDocument(userId, id);
  if (!doc) return null;
  db.prepare("UPDATE documents SET title = ?, category = ? WHERE id = ? AND user_id = ?").run(
    input.title ?? doc.title,
    input.category ?? doc.category,
    id,
    userId
  );
  return mapDocument(db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown>);
}

export function deleteDocument(
  userId: string,
  id: string,
  opts: { silent?: boolean } = {}
): (DocumentRecord & { storageKey: string }) | null {
  const doc = getDocument(userId, id);
  if (!doc) return null;
  db.prepare("DELETE FROM documents WHERE id = ? AND user_id = ?").run(id, userId);
  if (doc.caseId && !opts.silent) {
    addActivity(userId, doc.caseId, "evidence", `Evidence removed: ${doc.title}.`);
  }
  return doc;
}

/* ────────────────────────── Cases ────────────────────────── */

export function listCases(
  userId: string,
  filters: { status?: string; query?: string } = {}
): CaseRecord[] {
  const rows = db
    .prepare(`${CASE_SELECT} WHERE c.user_id = ? ORDER BY c.updated_at DESC`)
    .all(userId) as Record<string, unknown>[];
  const q = (filters.query ?? "").trim().toLowerCase();
  return rows.map(mapCase).filter((c) => {
    if (filters.status && filters.status !== "all" && c.status !== filters.status) return false;
    if (!q) return true;
    return `${c.reference} ${c.invoiceNumber} ${c.buyer.name}`.toLowerCase().includes(q);
  });
}

export function getCase(userId: string, id: string): CaseRecord | null {
  const row = db
    .prepare(`${CASE_SELECT} WHERE c.user_id = ? AND c.id = ?`)
    .get(userId, id) as Record<string, unknown> | undefined;
  return row ? mapCase(row) : null;
}

function nextReference(): string {
  const row = db.prepare("SELECT COUNT(*) AS n FROM cases").get() as { n: number };
  let n = Number(row.n) + 1001;
  while (db.prepare("SELECT id FROM cases WHERE reference = ?").get(`CS-${n}`)) n += 1;
  return `CS-${n}`;
}

export function createCase(userId: string, invoiceId: string, notes: string): CaseRecord {
  const invoice = getInvoice(userId, invoiceId);
  if (!invoice) throw new Error("Invoice not found.");
  if (invoice.caseId) throw new Error("A recovery case already exists for this invoice.");
  if (invoice.outstandingPaise === 0) throw new Error("This invoice is fully paid; there is nothing to recover.");
  const id = newId();
  const now = nowIso();
  const status: CaseStatus = invoice.dueDate < new Date().toISOString().slice(0, 10) ? "overdue" : "outstanding";
  db.prepare(
    `INSERT INTO cases (id, user_id, invoice_id, reference, status, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, invoiceId, nextReference(), status, notes, now, now);
  addActivity(
    userId,
    id,
    "created",
    `Recovery case opened for invoice ${invoice.invoiceNumber} (${invoice.buyer.name}).`
  );
  notify(userId, {
    kind: "case",
    title: `Recovery case opened · ${invoice.invoiceNumber}`,
    body: `${invoice.buyer.name} · outstanding balance is recorded in the case.`,
    link: `/app/cases/${id}`,
    dedupeKey: `case-created-${id}`,
  });
  return getCase(userId, id)!;
}

export function setCaseStatus(
  userId: string,
  id: string,
  status: CaseStatus,
  note: string
): CaseRecord | null {
  const current = getCase(userId, id);
  if (!current) return null;
  if (current.status === status) return current;
  const now = nowIso();
  db.prepare(
    "UPDATE cases SET status = ?, updated_at = ?, closed_at = ? WHERE id = ? AND user_id = ?"
  ).run(status, now, status === "closed" ? now : null, id, userId);
  addActivity(userId, id, "status", `Status changed from ${current.status.replace(/_/g, " ")} to ${status.replace(/_/g, " ")}.`);
  if (note.trim()) addActivity(userId, id, "note", note.trim());
  notify(userId, {
    kind: "case",
    title: `Case ${current.reference} updated`,
    body: `New status: ${status.replace(/_/g, " ")}.`,
    link: `/app/cases/${id}`,
    dedupeKey: `case-${id}-${status}-${now}`,
  });
  return getCase(userId, id);
}

export function updateCaseNotes(userId: string, id: string, notes: string): CaseRecord | null {
  const current = getCase(userId, id);
  if (!current) return null;
  db.prepare("UPDATE cases SET notes = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
    notes,
    nowIso(),
    id,
    userId
  );
  return getCase(userId, id);
}

export function addActivity(userId: string, caseId: string, kind: string, message: string): void {
  db.prepare(
    `INSERT INTO case_activity (id, case_id, user_id, kind, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(newId(), caseId, userId, kind, message, nowIso());
}

export function addCaseNote(userId: string, caseId: string, message: string): void {
  addActivity(userId, caseId, "note", message);
  db.prepare("UPDATE cases SET updated_at = ? WHERE id = ? AND user_id = ?").run(
    nowIso(),
    caseId,
    userId
  );
}

export function listActivity(userId: string, caseId: string): Activity[] {
  return (
    db
      .prepare(
        "SELECT * FROM case_activity WHERE case_id = ? AND user_id = ? ORDER BY created_at ASC"
      )
      .all(caseId, userId) as Record<string, unknown>[]
  ).map((row) => ({
    id: row.id as string,
    kind: row.kind as string,
    message: row.message as string,
    createdAt: row.created_at as string,
  }));
}

/* ────────────────────────── Notifications ────────────────────────── */

export function notify(
  userId: string,
  data: { kind: string; title: string; body: string; link: string; dedupeKey: string }
): void {
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO notifications (id, user_id, kind, title, body, link, dedupe_key, read_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    )
    .run(newId(), userId, data.kind, data.title, data.body, data.link, data.dedupeKey, nowIso());

  // Email only for a newly stored notification, so retries do not duplicate it.
  if (Number(result.changes) > 0) {
    const user = db.prepare("SELECT email FROM users WHERE id = ?").get(userId) as
      | { email: string }
      | undefined;
    if (user?.email) {
      const base = process.env.NEXT_PUBLIC_APP_URL || "";
      const kind = (["deadline", "overdue", "case", "followup", "package"].includes(data.kind)
        ? data.kind
        : "case") as EmailKind;
      void sendEmail({
        to: user.email,
        subject: data.title,
        text: `${data.body}\n\nOpen in Settle: ${base}${data.link}`,
        kind,
      }).catch((error) => console.error("[email] send failed", error));
    }
  }
}

/**
 * Generate deadline / overdue notifications from current invoice and case data.
 * Idempotent: dedupe keys stop duplicate rows when this runs on every page load.
 */
export function syncNotifications(userId: string): void {
  const invoices = listInvoices(userId);
  for (const inv of invoices) {
    if (inv.status === "paid") continue;
    const until = daysUntil(inv.dueDate);
    if (until < 0) {
      notify(userId, {
        kind: "overdue",
        title: `Invoice ${inv.invoiceNumber} is overdue`,
        body: `${inv.buyer.name} · ${inv.overdueDays} days past due.`,
        link: `/app/invoices/${inv.id}`,
        dedupeKey: `invoice-overdue-${inv.id}`,
      });
    } else if (until <= 7) {
      notify(userId, {
        kind: "deadline",
        title: `Invoice ${inv.invoiceNumber} is due soon`,
        body: `${inv.buyer.name} · due in ${until === 0 ? "today" : `${until} day${until === 1 ? "" : "s"}`}.`,
        link: `/app/invoices/${inv.id}`,
        dedupeKey: `invoice-deadline-${inv.id}-${inv.dueDate}`,
      });
    }
  }

  for (const c of listCases(userId)) {
    if (c.status === "outstanding" && c.overdueDays > 0) {
      notify(userId, {
        kind: "followup",
        title: `Follow up on case ${c.reference}`,
        body: `${c.buyer.name} · ${c.overdueDays} days past due. Prepare the next step.`,
        link: `/app/cases/${c.id}`,
        dedupeKey: `case-followup-${c.id}-${c.status}`,
      });
    }
  }
}

export function listNotifications(userId: string, limit = 30): NotificationRecord[] {
  return (
    db
      .prepare(
        "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?"
      )
      .all(userId, limit) as Record<string, unknown>[]
  ).map((row) => ({
    id: row.id as string,
    kind: row.kind as string,
    title: row.title as string,
    body: row.body as string,
    link: row.link as string,
    readAt: (row.read_at as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export function markNotificationRead(userId: string, id: string): void {
  db.prepare("UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?").run(
    nowIso(),
    id,
    userId
  );
}

export function markAllNotificationsRead(userId: string): void {
  db.prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL").run(
    nowIso(),
    userId
  );
}

/* ────────────────────────── Dashboard ────────────────────────── */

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

export function getDashboard(userId: string): DashboardData {
  syncNotifications(userId);
  const invoices = listInvoices(userId);
  const cases = listCases(userId);

  const open = invoices.filter((i) => i.outstandingPaise > 0);
  const overdue = open.filter((i) => i.overdueDays > 0);

  const allPayments = db
    .prepare("SELECT amount_paise, paid_on FROM payments WHERE user_id = ?")
    .all(userId) as { amount_paise: number; paid_on: string }[];
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const recoveredPaise = allPayments.reduce((s, p) => s + Number(p.amount_paise), 0);
  const recoveredLast30Paise = allPayments
    .filter((p) => p.paid_on >= cutoff)
    .reduce((s, p) => s + Number(p.amount_paise), 0);

  const upcoming = open
    .filter((i) => daysUntil(i.dueDate) >= 0 && daysUntil(i.dueDate) <= 30)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);

  // Six-month invoiced vs recovered trend from stored records.
  const months: { key: string; label: string }[] = [];
  const base = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-IN", { month: "short" }),
    });
  }
  const trend = months.map((m) => ({
    month: m.key,
    label: m.label,
    invoicedPaise: invoices
      .filter((i) => i.invoiceDate.startsWith(m.key))
      .reduce((s, i) => s + i.amountPaise, 0),
    recoveredPaise: allPayments
      .filter((p) => p.paid_on.startsWith(m.key))
      .reduce((s, p) => s + Number(p.amount_paise), 0),
  }));

  const unread = db
    .prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL")
    .get(userId) as { n: number };

  return {
    totalOutstandingPaise: open.reduce((s, i) => s + i.outstandingPaise, 0),
    overdueInvoiceCount: overdue.length,
    recoveredPaise,
    recoveredLast30Paise,
    activeCaseCount: cases.filter((c) => c.status !== "closed").length,
    invoiceCount: invoices.length,
    paidInvoiceCount: invoices.filter((i) => i.status === "paid").length,
    recentInvoices: [...invoices]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5),
    upcoming,
    overdueInvoices: overdue.sort((a, b) => b.overdueDays - a.overdueDays).slice(0, 6),
    cases: cases.slice(0, 5),
    trend,
    unreadNotifications: Number(unread.n),
  };
}
