import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 30000
});

const auth = () => {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};
const base = '/admin/accounting';
const unwrap = (r) => r.data?.data;

export const errMsg = (error, fallback = 'Something went wrong.') => error?.response?.data?.message || error?.message || fallback;

const get = (path, params) => client.get(base + path, { headers: auth(), params }).then(unwrap);
const post = (path, body) => client.post(base + path, body ?? {}, { headers: auth() }).then(unwrap);
const put = (path, body) => client.put(base + path, body, { headers: auth() }).then(unwrap);
const patch = (path, body) => client.patch(base + path, body, { headers: auth() }).then(unwrap);

export const accounting = {
  overview: () => get('/overview'),
  accounts: (params) => get('/accounts', params),
  createAccount: (b) => post('/accounts', b),
  updateAccount: (id, b) => patch(`/accounts/${id}`, b),
  ledger: (code, params) => get(`/ledger/${code}`, params),
  journal: (params) => get('/journal', params),
  postEntry: (b) => post('/journal', b),
  reverseEntry: (id, reason) => post(`/journal/${id}/reverse`, { reason }),
  trialBalance: (params) => get('/reports/trial-balance', params),
  balanceSheet: (params) => get('/reports/balance-sheet', params),
  profitLoss: (params) => get('/reports/profit-loss', params),
  generalLedger: (params) => get('/reports/general-ledger', params),
  aging: () => get('/reports/payables-aging'),
  invoices: (params) => get('/invoices', params),
  settings: () => get('/settings'),
  saveSettings: (b) => put('/settings', b),
  uploadLogo: (form) => client.post(`${base}/settings/logo`, form, { headers: auth() }).then(unwrap),
  removeLogo: () => client.delete(`${base}/settings/logo`, { headers: auth() }).then(unwrap),
  health: () => get('/health'),
  sync: () => post('/sync'),
  vendors: () => get('/vendors'),
  saveVendor: (id, b) => (id ? put(`/vendors/${id}`, b) : post('/vendors', b)),
  purchaseOrders: (params) => get('/purchase-orders', params),
  createPO: (b) => post('/purchase-orders', b),
  updatePO: (id, b) => put(`/purchase-orders/${id}`, b),
  poAction: (id, action, body) => post(`/purchase-orders/${id}/${action}`, body),
  bills: (params) => get('/bills', params),
  createBill: (b) => post('/bills', b),
  payBill: (id, b) => post(`/bills/${id}/pay`, b),
  bill: (id) => get(`/bills/${id}`),
  voidBill: (id, reason) => post(`/bills/${id}/void`, { reason }),
  voidPayment: (id, paymentId, body) => post(`/bills/${id}/payments/${paymentId}/void`, body),
  recurring: () => get('/recurring-expenses'),
  saveRecurring: (id, b) => (id ? put(`/recurring-expenses/${id}`, b) : post('/recurring-expenses', b)),
  generateRecurring: (month) => post('/recurring-expenses/generate', { month }),
  recordExpense: (b) => post('/expenses', b),
  payrollSummary: () => get('/payroll/summary'),
  employees: () => get('/payroll/employees'),
  saveEmployee: (id, b) => (id ? put(`/payroll/employees/${id}`, b) : post('/payroll/employees', b)),
  payslips: (params) => get('/payroll/payslips', params),
  runPayroll: (b) => post('/payroll/run', b),
  payPayslip: (id, b) => post(`/payroll/payslips/${id}/pay`, b),
  voidPayslip: (id) => post(`/payroll/payslips/${id}/void`),
  remitDeductions: (b) => post('/payroll/remit-deductions', b),
  reconAccounts: () => get('/reconciliations/accounts'),
  reconList: (params) => get('/reconciliations', params),
  reconStart: (b) => post('/reconciliations', b),
  reconGet: (id) => get(`/reconciliations/${id}`),
  reconLayout: (id) => get(`/reconciliations/${id}/layout`),
  reconSave: (id, b) => put(`/reconciliations/${id}`, b),
  reconPost: (id) => post(`/reconciliations/${id}/post`),
  reconUnpost: (id, reason) => post(`/reconciliations/${id}/unpost`, { reason }),
  toolboxTransactions: (params) => get('/toolbox/transactions', params),
  toolboxRedate: (id, b) => post(`/toolbox/transactions/${id}/date`, b),
  toolboxDelete: (id, reason) => post(`/toolbox/transactions/${id}/delete`, { reason }),
  toolboxHistory: () => get('/toolbox/history'),
  reconDiscard: (id) => client.delete(`${base}/reconciliations/${id}`, { headers: auth() }).then(unwrap),
  documents: (params) => get('/documents', params),
  uploadDocument: (form) =>
    client.post(`${base}/documents`, form, { headers: auth() }).then(unwrap)
};

/** Downloads a report as a file (CSV or PDF). The request carries the admin token, so it is permission-checked. */
export async function downloadReport(params) {
  const response = await client.get(`${base}/reports/export`, { headers: auth(), params, responseType: 'blob' });
  const name = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')?.[1] || `report.${params.format}`;
  const url = URL.createObjectURL(response.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Opens or saves the stored bank reconciliation report (PDF). */
export async function openReconReport(id, { download = false } = {}) {
  const response = await client.get(`${base}/reconciliations/${id}/report`, { headers: auth(), params: download ? { download: 1 } : undefined, responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Opens or saves a salary slip PDF (needs the payroll permission). */
export async function openPayslip(id, { download = false } = {}) {
  const response = await client.get(`${base}/payroll/payslips/${id}/download`, { headers: auth(), params: download ? { download: 1 } : undefined, responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Opens or saves a customer invoice PDF. */
export async function openInvoice(id, { download = false } = {}) {
  const response = await client.get(`${base}/invoices/${id}/download`, { headers: auth(), params: download ? { download: 1 } : undefined, responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** The GST sales register (one row per invoice) as a CSV download. */
export async function downloadInvoiceRegister(params) {
  const response = await client.get(`${base}/invoices/export`, { headers: auth(), params, responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '')?.[1] || 'gst-sales-register.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** The company logo as a blob URL for previewing, or '' when none is set. */
export async function fetchLogoUrl() {
  try {
    const response = await client.get(`${base}/settings/logo`, { headers: auth(), responseType: 'blob' });
    return URL.createObjectURL(response.data);
  } catch {
    return '';
  }
}

/** Opens a stored document (PDF/image) in a new tab, or saves it. The file is fetched with the admin token. */
export async function openDocument(id, { download = false } = {}) {
  const response = await client.get(`${base}/documents/${id}/download`, {
    headers: auth(),
    params: download ? { download: 1 } : undefined,
    responseType: 'blob'
  });
  const url = URL.createObjectURL(response.data);
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
