const base = 'http://localhost:5000/api/v1';
const adminCreds = { email: 'runtime.superadmin@example.com', password: 'RuntimePass123!' };
const cloudinaryUrl = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';
const headers = { 'Content-Type': 'application/json' };

async function request(path, options = {}) {
  const response = await fetch(base + path, options);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return {
    status: response.status,
    ok: response.ok,
    body,
    headers: Object.fromEntries(response.headers.entries())
  };
}

async function main() {
  const results = {};

  try {
    results.health = await fetch('http://localhost:5000/health').then((response) => response.json());
  } catch (error) {
    results.health = { error: error.message };
  }

  const adminLogin = await request('/auth/admin/login', {
    method: 'POST',
    headers,
    body: JSON.stringify(adminCreds)
  });
  results.adminLogin = adminLogin;
  const adminToken = adminLogin.body?.data?.token;

  let coupon = null;
  let createdProduct = null;

  if (adminToken) {
    const couponResp = await request('/admin/coupons', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        code: `RUNTIME${Date.now().toString().slice(-4)}`,
        discountType: 'percentage',
        value: 20,
        minOrderValue: 100,
        usageLimit: 50,
        expiryDate: new Date(Date.now() + 7 * 86400000).toISOString()
      })
    });
    results.createCoupon = couponResp;
    coupon = couponResp.body?.data || null;

    const productResp = await request('/products', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: `Runtime Validation Product ${Date.now()}`,
        price: 499,
        discount: 0,
        stock: 25,
        image: cloudinaryUrl,
        imagePublicId: 'demo/sample',
        category: 'nuts',
        description: 'Runtime-created validation product.',
        rating: 0,
        reviewsCount: 0,
        featured: true
      })
    });
    results.createProduct = productResp;
    createdProduct = productResp.body?.data || null;
  }

  results.storefrontProducts = await request('/products');

  const email = `runtime.customer.${Date.now()}@example.com`;
  const customerRegister = await request('/auth/register', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Runtime Customer', email, password: 'CustomerPass123!' })
  });
  results.customerRegister = customerRegister;
  const customerToken = customerRegister.body?.data?.token;

  if (customerToken && createdProduct?._id) {
    results.couponValidate = await request('/coupons/validate', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        code: coupon?.code,
        orderValue: 598
      })
    });

    results.createIntent = await request('/payments/intent', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        items: [{ productId: createdProduct._id, quantity: 1 }],
        address: {
          fullName: 'Runtime Customer',
          phone: '9876543210',
          pincode: '302001',
          city: 'Jaipur',
          state: 'Rajasthan',
          street: '123 Runtime Street',
          landmark: 'Near Validation Park',
          type: 'home'
        },
        couponCode: coupon?.code,
        deliveryFee: 99,
        amount: 479.2,
        currency: 'INR'
      })
    });

    results.createDirectOrder = await request('/orders', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        items: [{ productId: createdProduct._id, quantity: 1, unitPrice: 499 }],
        total: 499,
        shippingAddress: {
          fullName: 'Runtime Customer',
          phone: '9876543210',
          pincode: '302001',
          city: 'Jaipur',
          state: 'Rajasthan',
          street: '123 Runtime Street',
          landmark: 'Near Validation Park',
          type: 'home'
        },
        currency: 'INR'
      })
    });

    const orderId = results.createDirectOrder.body?.data?._id;
    if (orderId && adminToken) {
      results.profileOrders = await request('/orders/me', {
        headers: { Authorization: `Bearer ${customerToken}` }
      });
      results.invoice = await request(`/orders/${orderId}/invoice`, {
        headers: { Authorization: `Bearer ${customerToken}` }
      });
      results.adminUpdateStatus = await request(`/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { ...headers, Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ orderStatus: 'Confirmed' })
      });
    }
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
