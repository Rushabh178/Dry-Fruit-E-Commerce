import httpClient from '../api/httpClient.js';

let scriptPromise = null;

export function loadRazorpayScript() {
  if (window.Razorpay) {
    return Promise.resolve(true);
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;

    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function createRazorpayOrder(payload) {
  const response = await httpClient.post('/payments/intent', payload);
  return response.data?.data;
}

export async function getTaxPreview(payload) {
  const response = await httpClient.post('/payments/tax-preview', payload);
  return response.data?.data;
}

export async function getPaymentFeeRules() {
  const response = await httpClient.get('/payments/fee-rules');
  return response.data?.data;
}

export async function verifyRazorpayPayment(payload) {
  const response = await httpClient.post('/payments/verify', payload);
  return response.data?.data;
}

export async function reportRazorpayFailure(payload) {
  await httpClient.post('/payments/failure', payload);
}
