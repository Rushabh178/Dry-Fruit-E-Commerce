const base = 'http://localhost:5000/api/v1';
const adminCreds = { email: 'runtime.superadmin@example.com', password: 'RuntimePass123!' };
const headers = { 'Content-Type': 'application/json' };

async function request(path, options = {}) {
  const response = await fetch(base + path, options);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: response.status, ok: response.ok, body };
}

async function main() {
  const results = {};
  const adminLogin = await request('/auth/admin/login', {
    method: 'POST', headers, body: JSON.stringify(adminCreds)
  });
  results.adminLogin = adminLogin;
  const adminToken = adminLogin.body?.data?.token;

  if (adminToken) {
    const pngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WnQeS4AAAAASUVORK5CYII='), c => c.charCodeAt(0));
    const form = new FormData();
    form.append('name', `Multipart Cloudinary Product ${Date.now()}`);
    form.append('price', '699');
    form.append('discount', '0');
    form.append('stock', '10');
    form.append('category', 'nuts');
    form.append('description', 'Multipart upload validation product.');
    form.append('rating', '0');
    form.append('reviewsCount', '0');
    form.append('featured', 'true');
    form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'runtime.png');

    const uploadResp = await fetch(base + '/products', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form
    });
    const uploadText = await uploadResp.text();
    let uploadBody;
    try { uploadBody = uploadText ? JSON.parse(uploadText) : null; } catch { uploadBody = uploadText; }
    results.multipartUpload = { status: uploadResp.status, ok: uploadResp.ok, body: uploadBody };
  }

  const productList = await request('/products');
  const product = productList.body?.data?.[0];
  results.products = productList;

  const couponList = await request('/coupons/validate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code: 'RUNTIME4793', orderValue: 598 })
  });
  results.publicCouponValidate = couponList;

  const email = `runtime.checkout.${Date.now()}@example.com`;
  const customer = await request('/auth/register', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Checkout Customer', email, password: 'CheckoutPass123!' })
  });
  results.customerRegister = customer;
  const customerToken = customer.body?.data?.token;

  if (customerToken && product?._id) {
    const validateResp = await request('/coupons/validate', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({ code: 'RUNTIME4793', orderValue: 598 })
    });
    results.customerCouponValidate = validateResp;

    const createIntent = await request('/payments/intent', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        items: [{ productId: product._id, quantity: 1 }],
        address: {
          fullName: 'Checkout Customer',
          phone: '9876543210',
          pincode: '302001',
          city: 'Jaipur',
          state: 'Rajasthan',
          street: '456 Checkout Street',
          landmark: 'Near Market',
          type: 'home'
        },
        couponCode: 'RUNTIME4793',
        deliveryFee: 99,
        amount: 478.4,
        currency: 'INR'
      })
    });
    results.createIntent = createIntent;
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
