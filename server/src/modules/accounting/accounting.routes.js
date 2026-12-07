import { Router } from 'express';
import multer from 'multer';
import { requirePermission } from '../../middlewares/auth.middleware.js';
import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import accountingService, { getSettings } from './accounting.service.js';
import expensesService from './expenses.service.js';
import invoiceService from './invoices.service.js';
import payrollService from './payroll.service.js';
import reconcileService from './reconcile.service.js';
import toolboxService from './toolbox.service.js';
import User from '../users/users.model.js';

/**
 * Mounted at /admin/accounting (after protect + staffOnly).
 *   accounting.view       – read the ledger, journal, bills, purchase orders and documents
 *   accounting.reports    – run, print and export the financial reports (cash or accrual basis)
 *   accounting.settings   – business & legal details: GSTIN, FSSAI and other licences, GST rate, logo, invoice wording
 *   accounting.purchases  – vendors, purchase orders, bills, payments, uploading receipts
 *   accounting.journal    – manual journal entries, reversals, chart of accounts, re-posting
 *   accounting.payroll    – staff, salaries, payslips, paying deductions over (salary figures are private to this permission)
 *   accounting.reconcile   – bank reconciliation: start, change, post, discard (accounting.journal also allows this)
 *   accounting.unpost      – reopen a posted bank reconciliation
 *   accounting.redate      – toolbox: change the date of a transaction
 *   accounting.delete      – toolbox: delete a transaction
 *   accounting.audit       – read the change history (who changed, deleted or unposted what)
 * Running costs (rent, utilities, hosting) use accounting.view to read and accounting.purchases to record.
 * The chart of accounts can be managed with accounting.settings or accounting.journal.
 */
const accountingRoutes = Router();

const view = requirePermission('accounting.view');
const reports = requirePermission('accounting.reports');
const settings = requirePermission('accounting.settings');
const purchases = requirePermission('accounting.purchases');
const journal = requirePermission('accounting.journal');
const payroll = requirePermission('accounting.payroll');
const reconcileSee = requirePermission('accounting.reconcile', 'accounting.unpost', 'accounting.journal', 'accounting.reports');
const reconcileDo = requirePermission('accounting.reconcile', 'accounting.journal');
const unpost = requirePermission('accounting.unpost');
const redate = requirePermission('accounting.redate');
const remove = requirePermission('accounting.delete');
const toolboxSee = requirePermission('accounting.redate', 'accounting.delete');
const audit = requirePermission('accounting.audit');
const chart = requirePermission('accounting.settings', 'accounting.journal');
const seeAccounts = requirePermission('accounting.view', 'accounting.settings', 'accounting.journal', 'accounting.reconcile');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 }
}).single('file');

const send = (res, message, data, status = 200) => res.status(status).json(createApiResponse({ message, data }));
const uid = (req) => req.user?.userId || null;
// The change history records people by name.
const actor = async (req) => {
  const user = uid(req) ? await User.findById(uid(req)).select('name').lean() : null;
  return { id: uid(req), name: user?.name || req.user?.role };
};
// Report screens print the company name as their heading.
const titled = async (data) => ({ ...data, company: (await getSettings()).companyName });

// ── reading ──
accountingRoutes.get('/overview', view, asyncHandler(async (_req, res) => send(res, 'Overview fetched.', await accountingService.overview())));
accountingRoutes.get('/accounts', seeAccounts, asyncHandler(async (req, res) => send(res, 'Accounts fetched.', await accountingService.listAccounts(req.query))));
accountingRoutes.get('/ledger/:code', view, asyncHandler(async (req, res) => {
  await invoiceService.syncInvoices(); // so sale rows can show their invoice number
  send(res, 'Ledger fetched.', await accountingService.accountLedger(req.params.code, req.query));
}));
accountingRoutes.get('/journal', view, asyncHandler(async (req, res) => send(res, 'Journal fetched.', await accountingService.listJournal(req.query))));
accountingRoutes.get('/reports/trial-balance', reports, asyncHandler(async (req, res) => send(res, 'Trial balance fetched.', await titled(await accountingService.trialBalance(req.query)))));
accountingRoutes.get('/reports/balance-sheet', reports, asyncHandler(async (req, res) => send(res, 'Balance sheet fetched.', await titled(await accountingService.balanceSheet(req.query)))));
accountingRoutes.get('/reports/profit-loss', reports, asyncHandler(async (req, res) => send(res, 'Profit and loss fetched.', await titled(await accountingService.profitAndLoss(req.query)))));
accountingRoutes.get('/reports/general-ledger', reports, asyncHandler(async (req, res) => {
  await invoiceService.syncInvoices(); // so sale rows can show their invoice number
  send(res, 'General ledger fetched.', await titled(await accountingService.generalLedgerReport(req.query)));
}));
accountingRoutes.get('/reports/payables-aging', requirePermission('accounting.view', 'accounting.reports'), asyncHandler(async (_req, res) => send(res, 'Payables ageing fetched.', await accountingService.payablesAging())));
accountingRoutes.get(
  '/reports/export',
  reports,
  asyncHandler(async (req, res) => {
    if (req.query.report === 'ledger') await invoiceService.syncInvoices();
    const { buffer, mimeType, fileName } = await accountingService.exportReport(req.query);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.status(200).send(buffer);
  })
);
// Business & legal details (GSTIN, FSSAI, licences, logo) are for accounting.settings only.
accountingRoutes.get('/invoices', view, asyncHandler(async (req, res) => send(res, 'Invoices fetched.', await invoiceService.listInvoices(req.query))));
accountingRoutes.get(
  '/invoices/export',
  reports,
  asyncHandler(async (req, res) => {
    const csv = Buffer.from(await invoiceService.exportInvoicesCsv(req.query), 'utf8');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="gst-sales-register-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.status(200).send(csv);
  })
);
accountingRoutes.get(
  '/invoices/:id/download',
  view,
  asyncHandler(async (req, res) => {
    const file = await invoiceService.invoiceFileById(req.params.id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', file.buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${file.fileName}"`);
    return res.status(200).send(file.buffer);
  })
);
accountingRoutes.get('/settings', settings, asyncHandler(async (_req, res) => send(res, 'Settings fetched.', await accountingService.getSettings())));
accountingRoutes.get(
  '/settings/logo',
  settings,
  asyncHandler(async (_req, res) => {
    const found = await accountingService.getLogo();
    if (!found) return res.status(404).json(createApiResponse({ message: 'No logo uploaded.' }));
    res.setHeader('Content-Type', found.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).send(found.buffer);
  })
);
accountingRoutes.get('/health', view, asyncHandler(async (_req, res) => send(res, 'Health check complete.', await accountingService.health())));
accountingRoutes.get('/vendors', view, asyncHandler(async (_req, res) => send(res, 'Vendors fetched.', await accountingService.listVendors())));
accountingRoutes.get('/purchase-orders', view, asyncHandler(async (req, res) => send(res, 'Purchase orders fetched.', await accountingService.listPurchaseOrders(req.query))));
accountingRoutes.get('/bills', view, asyncHandler(async (req, res) => send(res, 'Bills fetched.', await accountingService.listBills(req.query))));
accountingRoutes.get('/bills/:id', view, asyncHandler(async (req, res) => send(res, 'Bill fetched.', await accountingService.getBill(req.params.id))));
accountingRoutes.get('/documents', view, asyncHandler(async (req, res) => send(res, 'Documents fetched.', await accountingService.listDocuments(req.query))));

accountingRoutes.get(
  '/documents/:id/download',
  view,
  asyncHandler(async (req, res) => {
    const { doc, buffer } = await accountingService.openDocument(req.params.id);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Disposition', `${disposition}; filename="${doc.fileName.replace(/"/g, '')}"`);
    return res.status(200).send(buffer);
  })
);

// ── purchasing ──
accountingRoutes.post('/vendors', purchases, asyncHandler(async (req, res) => send(res, 'Vendor saved.', await accountingService.saveVendor(null, req.body), 201)));
accountingRoutes.put('/vendors/:id', purchases, asyncHandler(async (req, res) => send(res, 'Vendor saved.', await accountingService.saveVendor(req.params.id, req.body))));
accountingRoutes.post('/purchase-orders', purchases, asyncHandler(async (req, res) => send(res, 'Purchase order created.', await accountingService.createPurchaseOrder(req.body, uid(req)), 201)));
accountingRoutes.put('/purchase-orders/:id', purchases, asyncHandler(async (req, res) => send(res, 'Purchase order updated.', await accountingService.updatePurchaseOrder(req.params.id, req.body))));
accountingRoutes.post('/purchase-orders/:id/approve', purchases, asyncHandler(async (req, res) => send(res, 'Purchase order approved.', await accountingService.approvePurchaseOrder(req.params.id, uid(req)))));
accountingRoutes.post('/purchase-orders/:id/receive', purchases, asyncHandler(async (req, res) => send(res, 'Marked as received.', await accountingService.receivePurchaseOrder(req.params.id))));
accountingRoutes.post('/purchase-orders/:id/cancel', purchases, asyncHandler(async (req, res) => send(res, 'Purchase order cancelled.', await accountingService.cancelPurchaseOrder(req.params.id))));
accountingRoutes.post('/purchase-orders/:id/bill', purchases, asyncHandler(async (req, res) => send(res, 'Bill created.', await accountingService.billPurchaseOrder(req.params.id, req.body, uid(req)), 201)));
accountingRoutes.post('/bills', purchases, asyncHandler(async (req, res) => send(res, 'Bill created.', await accountingService.createBill(req.body, uid(req)), 201)));
accountingRoutes.post('/bills/:id/pay', purchases, asyncHandler(async (req, res) => send(res, 'Payment recorded.', await accountingService.payBill(req.params.id, req.body, uid(req)))));
accountingRoutes.post('/bills/:id/void', requirePermission('accounting.void', 'accounting.purchases'), asyncHandler(async (req, res) => send(res, 'Bill voided.', await accountingService.voidBill(req.params.id, uid(req), req.body, await actor(req)))));
accountingRoutes.post('/bills/:id/payments/:paymentId/void', requirePermission('accounting.void'), asyncHandler(async (req, res) => send(res, 'Payment voided.', await accountingService.voidPayment(req.params.id, req.params.paymentId, req.body, await actor(req)))));
accountingRoutes.post(
  '/documents',
  purchases,
  (req, res, next) =>
    upload(req, res, (error) => {
      if (!error) return next();
      const message = error.code === 'LIMIT_FILE_SIZE' ? 'The file is too large (8 MB maximum).' : error.message;
      return next(Object.assign(new Error(message), { statusCode: 400 }));
    }),
  asyncHandler(async (req, res) => send(res, 'Document stored.', await accountingService.uploadDocument(req.file, req.body, uid(req)), 201))
);

// ── running costs ──
accountingRoutes.get('/recurring-expenses', view, asyncHandler(async (_req, res) => send(res, 'Recurring expenses fetched.', await expensesService.listRecurring())));
accountingRoutes.post('/recurring-expenses', purchases, asyncHandler(async (req, res) => send(res, 'Recurring expense saved.', await expensesService.saveRecurring(null, req.body), 201)));
accountingRoutes.put('/recurring-expenses/:id', purchases, asyncHandler(async (req, res) => send(res, 'Recurring expense saved.', await expensesService.saveRecurring(req.params.id, req.body))));
accountingRoutes.post('/recurring-expenses/generate', purchases, asyncHandler(async (req, res) => send(res, 'Bills generated.', await expensesService.generateRecurring(req.body, uid(req)))));
accountingRoutes.post('/expenses', purchases, asyncHandler(async (req, res) => send(res, 'Expense recorded.', await expensesService.recordExpense(req.body, uid(req)), 201)));

// ── payroll ──
accountingRoutes.get('/payroll/summary', payroll, asyncHandler(async (_req, res) => send(res, 'Payroll summary fetched.', await payrollService.payrollSummary())));
accountingRoutes.get('/payroll/employees', payroll, asyncHandler(async (_req, res) => send(res, 'Employees fetched.', await payrollService.listEmployees())));
accountingRoutes.post('/payroll/employees', payroll, asyncHandler(async (req, res) => send(res, 'Employee saved.', await payrollService.saveEmployee(null, req.body), 201)));
accountingRoutes.put('/payroll/employees/:id', payroll, asyncHandler(async (req, res) => send(res, 'Employee saved.', await payrollService.saveEmployee(req.params.id, req.body))));
accountingRoutes.get('/payroll/payslips', payroll, asyncHandler(async (req, res) => send(res, 'Payslips fetched.', await payrollService.listPayslips(req.query))));
accountingRoutes.post('/payroll/run', payroll, asyncHandler(async (req, res) => send(res, 'Payroll run.', await payrollService.runPayroll(req.body, uid(req)), 201)));
accountingRoutes.post('/payroll/payslips/:id/pay', payroll, asyncHandler(async (req, res) => send(res, 'Salary paid.', await payrollService.payPayslip(req.params.id, req.body, uid(req)))));
accountingRoutes.post('/payroll/payslips/:id/void', payroll, asyncHandler(async (req, res) => send(res, 'Payslip cancelled.', await payrollService.voidPayslip(req.params.id, uid(req)))));
accountingRoutes.post('/payroll/remit-deductions', payroll, asyncHandler(async (req, res) => send(res, 'Deductions paid over.', await payrollService.remitDeductions(req.body, uid(req)))));
accountingRoutes.get(
  '/payroll/payslips/:id/download',
  payroll,
  asyncHandler(async (req, res) => {
    const { buffer, fileName } = await payrollService.payslipFile(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${fileName}"`);
    return res.status(200).send(buffer);
  })
);

// ── bank reconciliation (changing one needs accounting.journal; reading and printing also accounting.reports) ──
accountingRoutes.get('/reconciliations/accounts', reconcileSee, asyncHandler(async (_req, res) => send(res, 'Bank accounts fetched.', await reconcileService.overview())));
accountingRoutes.get('/reconciliations', reconcileSee, asyncHandler(async (req, res) => send(res, 'Reconciliations fetched.', await reconcileService.listReconciliations(req.query))));
accountingRoutes.post('/reconciliations', reconcileDo, asyncHandler(async (req, res) => send(res, 'Reconciliation started.', await reconcileService.start(req.body, uid(req)), 201)));
accountingRoutes.get('/reconciliations/:id', reconcileSee, asyncHandler(async (req, res) => {
  await invoiceService.syncInvoices(); // so deposits can show their invoice number
  send(res, 'Reconciliation fetched.', await reconcileService.getReconciliation(req.params.id));
}));
accountingRoutes.get('/reconciliations/:id/layout', reconcileSee, asyncHandler(async (req, res) => {
  await invoiceService.syncInvoices();
  send(res, 'Report fetched.', await reconcileService.reportLayout(req.params.id));
}));
accountingRoutes.put('/reconciliations/:id', reconcileDo, asyncHandler(async (req, res) => send(res, 'Reconciliation saved.', await reconcileService.save(req.params.id, req.body))));
accountingRoutes.delete('/reconciliations/:id', reconcileDo, asyncHandler(async (req, res) => send(res, 'Reconciliation discarded.', await reconcileService.discard(req.params.id))));
accountingRoutes.post('/reconciliations/:id/post', reconcileDo, asyncHandler(async (req, res) => {
  const user = uid(req) ? await User.findById(uid(req)).select('name').lean() : null;
  send(res, 'Reconciliation posted.', await reconcileService.post(req.params.id, uid(req), user?.name));
}));
accountingRoutes.get(
  '/reconciliations/:id/report',
  reconcileSee,
  asyncHandler(async (req, res) => {
    const { buffer, fileName } = await reconcileService.reportFile(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${fileName}"`);
    return res.status(200).send(buffer);
  })
);

// ── toolbox: corrections that change history, each with its own permission and a written reason ──
accountingRoutes.get('/toolbox/transactions', toolboxSee, asyncHandler(async (req, res) => send(res, 'Transactions fetched.', await toolboxService.listTransactions(req.query))));
accountingRoutes.post('/toolbox/transactions/:id/date', redate, asyncHandler(async (req, res) => send(res, 'Date changed.', await toolboxService.changeDate(req.params.id, req.body, await actor(req)))));
accountingRoutes.post('/toolbox/transactions/:id/delete', remove, asyncHandler(async (req, res) => send(res, 'Transaction deleted.', await toolboxService.deleteTransaction(req.params.id, req.body, await actor(req)))));
accountingRoutes.post('/reconciliations/:id/unpost', unpost, asyncHandler(async (req, res) => send(res, 'Reconciliation unposted.', await toolboxService.unpost(req.params.id, req.body, await actor(req)))));
accountingRoutes.get('/toolbox/history', audit, asyncHandler(async (_req, res) => send(res, 'History fetched.', await toolboxService.history())));

// ── bookkeeping ──
accountingRoutes.put('/settings', settings, asyncHandler(async (req, res) => send(res, 'Company details saved.', await accountingService.saveSettings(req.body))));
accountingRoutes.post(
  '/settings/logo',
  settings,
  (req, res, next) =>
    upload(req, res, (error) => {
      if (!error) return next();
      return next(Object.assign(new Error(error.code === 'LIMIT_FILE_SIZE' ? 'The logo must be under 1 MB.' : error.message), { statusCode: 400 }));
    }),
  asyncHandler(async (req, res) => send(res, 'Logo saved.', await accountingService.uploadLogo(req.file, uid(req))))
);
accountingRoutes.delete('/settings/logo', settings, asyncHandler(async (_req, res) => send(res, 'Logo removed.', await accountingService.removeLogo())));
accountingRoutes.post('/journal', journal, asyncHandler(async (req, res) => send(res, 'Entry posted.', await accountingService.postManual(req.body, uid(req)), 201)));
accountingRoutes.post('/journal/:id/reverse', journal, asyncHandler(async (req, res) => send(res, 'Entry reversed.', await accountingService.reverse(req.params.id, req.body, uid(req)))));
accountingRoutes.post('/accounts', chart, asyncHandler(async (req, res) => send(res, 'Account created.', await accountingService.createAccount(req.body), 201)));
accountingRoutes.patch('/accounts/:id', chart, asyncHandler(async (req, res) => send(res, 'Account updated.', await accountingService.updateAccount(req.params.id, req.body))));
accountingRoutes.post('/sync', journal, asyncHandler(async (_req, res) => send(res, 'Ledger re-checked.', await accountingService.runSync())));

export default accountingRoutes;
