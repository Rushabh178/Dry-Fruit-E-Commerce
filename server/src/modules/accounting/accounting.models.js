import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';
import { ACCOUNT_TYPES } from './ledger.math.js';

const { Schema } = mongoose;
const model = (name, schema, { live = true } = {}) => {
  if (mongoose.models[name]) return mongoose.models[name];
  if (live) schema.plugin(realtimePlugin('accounting')); // must be attached before the model is compiled
  return mongoose.model(name, schema);
};

// ── Chart of accounts ────────────────────────────────────────────────────────
const accountSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ACCOUNT_TYPES, required: true },
    // Which side the account normally carries and which statement it belongs on. Older rows leave these empty;
    // they are then worked out from `type` (see normalOf / reportOf), so both always agree with the type.
    normalBalance: { type: String, enum: ['debit', 'credit'], default: undefined },
    reportType: { type: String, enum: ['balance_sheet', 'income_statement'], default: undefined },
    description: { type: String, default: '', trim: true, maxlength: 200 },
    isSystem: { type: Boolean, default: false }, // built-in accounts cannot be deleted or re-typed
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

// ── Journal (the general ledger is every line of every entry) ────────────────
const lineSchema = new Schema(
  {
    account: { type: String, required: true }, // account code
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    note: { type: String, default: '' }
  },
  { _id: false }
);

const journalEntrySchema = new Schema(
  {
    entryNo: { type: Number, required: true, unique: true },
    date: { type: Date, required: true, index: true },
    memo: { type: String, required: true, trim: true },
    lines: { type: [lineSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    // Where it came from. Auto-posted entries carry a unique sourceKey so they can never be posted twice.
    sourceType: {
      type: String,
      enum: ['manual', 'sale', 'refund', 'bill', 'bill_payment', 'reversal', 'opening', 'payroll', 'salary_payment', 'statutory_payment', 'bank_recon', 'gateway_transfer'],
      default: 'manual'
    },
    sourceKey: { type: String, default: undefined },
    sourceRef: { type: String, default: '' },
    // Which set of books the entry belongs to. 'auto' (and old entries): the accrual book always, the cash book only
    // when money moves. 'both': in full in each book. 'accrual' / 'cash': that book only.
    books: { type: String, enum: ['auto', 'both', 'accrual', 'cash'], default: 'auto' },
    // A mistake is normally fixed by posting a reversal. The toolbox can also change the date or delete an entry;
    // a deleted entry stays in the collection but is left out of every report (queries ask for deletedAt: null).
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reversalOf: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    reversedBy: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);
journalEntrySchema.index({ sourceKey: 1 }, { unique: true, sparse: true });
journalEntrySchema.index({ 'lines.account': 1, date: 1 });

// ── Purchasing ───────────────────────────────────────────────────────────────
const vendorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    contact: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    gstin: { type: String, default: '', trim: true, uppercase: true },
    address: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const poItemSchema = new Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, default: 'kg', trim: true },
    unitCost: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const purchaseOrderSchema = new Schema(
  {
    poNumber: { type: String, required: true, unique: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
    orderDate: { type: Date, required: true },
    expectedDate: { type: Date, default: null },
    items: { type: [poItemSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '', trim: true },
    status: { type: String, enum: ['draft', 'approved', 'received', 'billed', 'cancelled'], default: 'draft' },
    receivedAt: { type: Date, default: null },
    billId: { type: Schema.Types.ObjectId, ref: 'Bill', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

const billLineSchema = new Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unitCost: { type: Number, required: true, min: 0 },
    account: { type: String, required: true } // where the cost goes: Inventory, Operating expenses…
  },
  { _id: false }
);

const billPaymentSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: Date, required: true },
    method: { type: String, enum: ['cheque', 'bank', 'upi', 'card', 'cash'], required: true }, // everything but cash leaves the bank account
    payee: { type: String, default: '', trim: true, maxlength: 120 }, // who it was paid to
    postMonth: { type: String, default: '' }, // YYYY-MM it is booked in; `date` is the cheque / payment date
    // A voided payment stays on the bill as history; its journal entry is reversed.
    voidedAt: { type: Date, default: null },
    voidDate: { type: Date, default: null },
    voidReason: { type: String, default: '', trim: true, maxlength: 200 },
    voidedByName: { type: String, default: '' },
    reference: { type: String, default: '', trim: true },
    entryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    documentId: { type: Schema.Types.ObjectId, ref: 'FinanceDocument' },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

const billSchema = new Schema(
  {
    billNumber: { type: String, required: true, unique: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
    poId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    vendorInvoiceNo: { type: String, default: '', trim: true },
    billDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    lines: { type: [billLineSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    paid: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['open', 'partial', 'paid', 'void'], default: 'open' },
    payments: { type: [billPaymentSchema], default: [] },
    entryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    notes: { type: String, default: '', trim: true },
    // Set on bills generated from a recurring expense (rent, hosting…) so one month can never be billed twice.
    recurringKey: { type: String, default: undefined },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);
billSchema.index({ status: 1, dueDate: 1 });
billSchema.index({ recurringKey: 1 }, { unique: true, sparse: true });

// ── Documents: every PO, voucher and uploaded receipt lives in one folder ────
const financeDocumentSchema = new Schema(
  {
    kind: { type: String, enum: ['purchase_order', 'bill', 'customer_invoice', 'payment_voucher', 'vendor_invoice', 'receipt', 'logo', 'payslip', 'other'], default: 'other' },
    title: { type: String, required: true, trim: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, default: 0 },
    storage: { type: String, enum: ['local', 's3'], required: true },
    storageKey: { type: String, required: true },
    generated: { type: Boolean, default: false },
    linkedType: { type: String, enum: ['', 'purchase_order', 'bill', 'journal', 'vendor', 'order', 'payslip'], default: '' },
    linkedId: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);
financeDocumentSchema.index({ linkedType: 1, linkedId: 1 });

// ── Company details printed at the top of reports and PDFs (one record) ──────
const financeSettingsSchema = new Schema(
  {
    key: { type: String, default: 'main', unique: true },
    companyName: { type: String, default: 'NutriGold', trim: true, maxlength: 80 },
    address: { type: String, default: '', trim: true, maxlength: 200 },
    gstin: { type: String, default: '', trim: true, maxlength: 20 },
    phone: { type: String, default: '', trim: true, maxlength: 30 },
    email: { type: String, default: '', trim: true, maxlength: 80 },
    logoDocId: { type: Schema.Types.ObjectId, ref: 'FinanceDocument', default: null },
    // Legal and tax details (shown on invoices; edited only by people with accounting.settings)
    legalName: { type: String, default: '', trim: true, maxlength: 120 },
    pan: { type: String, default: '', trim: true, uppercase: true, maxlength: 10 },
    state: { type: String, default: '', trim: true, maxlength: 40 }, // the seller's state decides CGST+SGST vs IGST
    defaultGstRate: { type: Number, default: 5, min: 0, max: 40 },
    fssaiNumber: { type: String, default: '', trim: true, maxlength: 14 },
    fssaiExpiry: { type: Date, default: null },
    licences: {
      type: [{ name: { type: String, trim: true, maxlength: 80 }, number: { type: String, trim: true, maxlength: 60 }, validTill: { type: Date, default: null } }],
      default: []
    },
    invoicePrefix: { type: String, default: 'NG', trim: true, uppercase: true, maxlength: 6 },
    invoiceTerms: { type: String, default: '', trim: true, maxlength: 600 }
  },
  { timestamps: true }
);

// ── Customer tax invoices (one per paid order; the numbers run in an unbroken series per financial year) ──
const invoiceLineSchema = new Schema(
  {
    name: String,
    hsn: { type: String, default: '' },
    quantity: Number,
    unitPrice: Number,
    gstRate: Number,
    taxable: Number,
    cgst: Number,
    sgst: Number,
    igst: Number,
    total: Number
  },
  { _id: false }
);
const partySchema = new Schema(
  { name: String, legalName: String, gstin: String, pan: String, fssai: String, address: String, state: String, phone: String, email: String },
  { _id: false }
);
const invoiceSchema = new Schema(
  {
    invoiceNo: { type: String, default: undefined },
    fy: { type: String, default: '' },
    seq: { type: Number, default: 0 },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    issuedAt: { type: Date, default: null },
    claim: { type: String, default: '' }, // compare-and-swap token so only one process numbers an invoice
    taxInvoice: { type: Boolean, default: true }, // false when the seller has no GSTIN
    interState: { type: Boolean, default: false },
    placeOfSupply: { type: String, default: '' },
    seller: { type: partySchema, default: () => ({}) },
    buyer: { type: partySchema, default: () => ({}) },
    items: { type: [invoiceLineSchema], default: [] },
    // How the total was arrived at, printed on the invoice
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    deliveryFee: { type: Number, default: 0 },
    couponCode: { type: String, default: '' },
    taxable: { type: Number, default: 0 },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    terms: { type: String, default: '' },
    documentId: { type: Schema.Types.ObjectId, ref: 'FinanceDocument', default: null }
  },
  { timestamps: true }
);
invoiceSchema.index({ orderId: 1 }, { unique: true });
invoiceSchema.index({ invoiceNo: 1 }, { unique: true, sparse: true });
invoiceSchema.index({ issuedAt: -1 });

// ── Staff and payroll ────────────────────────────────────────────────────────
const employeeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    designation: { type: String, default: '', trim: true, maxlength: 60 },
    phone: { type: String, default: '', trim: true, maxlength: 30 },
    email: { type: String, default: '', trim: true, maxlength: 80 },
    joinedOn: { type: Date, default: null },
    monthlySalary: { type: Number, required: true, min: 0 }, // gross, before deductions
    monthlyDeduction: { type: Number, default: 0, min: 0 }, // PF / ESI / TDS etc. held back from each month's pay
    payNote: { type: String, default: '', trim: true, maxlength: 120 }, // how they are paid (bank / UPI) — never a full account number
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const payslipSchema = new Schema(
  {
    month: { type: String, required: true }, // YYYY-MM
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    // Copied at the time so an old payslip never changes when someone is renamed or their pay is revised.
    employeeName: { type: String, required: true },
    designation: { type: String, default: '' },
    gross: { type: Number, required: true, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    net: { type: Number, required: true, min: 0 },
    note: { type: String, default: '', trim: true, maxlength: 200 },
    status: { type: String, enum: ['unpaid', 'paid', 'void'], default: 'unpaid' },
    // `employee:month` while the payslip is live; cleared on void. Unique, so a month is never paid twice.
    slot: { type: String, default: undefined },
    entryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    payEntryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    paidAt: { type: Date, default: null },
    payMethod: { type: String, enum: ['', 'bank', 'cash'], default: '' },
    payReference: { type: String, default: '', trim: true, maxlength: 80 },
    documentId: { type: Schema.Types.ObjectId, ref: 'FinanceDocument', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);
payslipSchema.index({ slot: 1 }, { unique: true, sparse: true });
payslipSchema.index({ month: 1 });

// ── Bills that repeat every month (rent, hosting, internet…) ─────────────────
const recurringExpenseSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
    account: { type: String, required: true }, // the expense account the cost goes to
    amount: { type: Number, required: true, min: 0.01 },
    dayOfMonth: { type: Number, default: 1, min: 1, max: 28 }, // due day
    startMonth: { type: String, default: '' }, // YYYY-MM; nothing is generated before it
    notes: { type: String, default: '', trim: true, maxlength: 200 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

// ── Bank reconciliation (Yardi-style: match the ledger's bank account to the bank statement) ──
const reconItemSchema = new Schema(
  {
    memo: { type: String, required: true, trim: true, maxlength: 200 },
    amount: { type: Number, required: true }, // signed
    offsetAccount: { type: String, default: '' }, // book items only: where the other side of the entry goes
    date: { type: Date, default: null },
    entryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null }
  },
  { _id: true }
);
const bankReconciliationSchema = new Schema(
  {
    number: { type: String, required: true, unique: true }, // REC-0001
    account: { type: String, required: true, index: true }, // the ledger account being reconciled (e.g. 1010)
    accountName: { type: String, default: '' },
    bankAccountNumber: { type: String, default: '', trim: true, maxlength: 40 },
    closingDate: { type: Date, required: true },
    statementBalance: { type: Number, default: 0 },
    status: { type: String, enum: ['draft', 'posting', 'posted'], default: 'draft' },
    // The account code while a draft is open: unique, so an account has only one reconciliation in progress.
    openSlot: { type: String, default: undefined },
    cleared: { type: [String], default: [] }, // journal lines ticked as appearing on the statement: "<entryId>:<line>"
    bankItems: { type: [reconItemSchema], default: [] }, // errors on the bank's side; change the statement balance only
    bookItems: { type: [reconItemSchema], default: [] }, // bank fees, interest…; posted to the journal when the reconciliation is posted
    notes: { type: String, default: '', trim: true, maxlength: 300 },
    // Frozen when posted, so the stored report never changes afterwards.
    snapshot: { type: Schema.Types.Mixed, default: null },
    postedAt: { type: Date, default: null },
    postedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);
bankReconciliationSchema.index({ openSlot: 1 }, { unique: true, sparse: true });

// ── Change history: who changed a date, deleted a transaction or unposted a reconciliation, and why ──
const financeAuditSchema = new Schema(
  {
    action: { type: String, enum: ['date_changed', 'deleted', 'unposted', 'voided'], required: true },
    ref: { type: String, required: true }, // "#12" or "REC-0001"
    description: { type: String, default: '' },
    reason: { type: String, required: true, trim: true, maxlength: 200 },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, default: '' }
  },
  { timestamps: true }
);
financeAuditSchema.index({ createdAt: -1 });

// ── Counters for human-friendly numbers (PO-0001, BILL-0001, journal #) ──────
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

export const Account = model('Account', accountSchema);
export const JournalEntry = model('JournalEntry', journalEntrySchema);
export const Vendor = model('Vendor', vendorSchema);
export const PurchaseOrder = model('PurchaseOrder', purchaseOrderSchema);
export const Bill = model('Bill', billSchema);
export const FinanceDocument = model('FinanceDocument', financeDocumentSchema);
export const FinanceSettings = model('FinanceSettings', financeSettingsSchema);
export const Invoice = model('Invoice', invoiceSchema);
export const Employee = model('Employee', employeeSchema);
export const Payslip = model('Payslip', payslipSchema);
export const RecurringExpense = model('RecurringExpense', recurringExpenseSchema);
export const BankReconciliation = model('BankReconciliation', bankReconciliationSchema);
export const FinanceAudit = model('FinanceAudit', financeAuditSchema);
export const Counter = model('Counter', counterSchema, { live: false });
