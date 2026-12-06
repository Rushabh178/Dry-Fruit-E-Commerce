/**
 * Demo data seed — adds sample products (with web image URLs) and customer reviews
 * so you can test the storefront and the admin Reviews page.
 *
 * Idempotent: products are matched by name; existing ones are left untouched.
 * Usage:  cd server && npm run seed:demo
 *
 * Remove demo data later from Admin → Products (delete the products; reviews go with them).
 */

import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import Order from '../modules/orders/orders.model.js';
import Product from '../modules/products/products.model.js';
import User from '../modules/users/users.model.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo accounts/data when NODE_ENV=production.');
  process.exit(1);
}

const URI = process.env.MONGODB_URI || '';
const DEMO_PASSWORD = 'Demo@12345678';
const DEMO_USERS = [
  { name: 'Demo Inventory Manager', email: 'inventory@nutrigold.test', role: 'inventory_manager' },
  { name: 'Demo Delivery Person', email: 'delivery@nutrigold.test', role: 'delivery' },
  { name: 'Demo Customer', email: 'customer@nutrigold.test', role: 'user' }
];
if (!URI) {
  console.error('MONGODB_URI is not set in server/.env.');
  process.exit(1);
}

const WIKI = 'https://upload.wikimedia.org/wikipedia/commons/thumb';
const UNSPLASH = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;

const PRODUCTS = [
  {
    name: 'California Almonds',
    category: 'Nuts',
    price: 899,
    discount: 10,
    stock: 80,
    featured: true,
    image: UNSPLASH('1608797178974-15b35a64ede9'),
    description: 'Crunchy, naturally sweet California almonds. Rich in vitamin E and perfect for daily snacking.',
    variants: [
      { weight: '250g', price: 249, stock: 40 },
      { weight: '500g', price: 449, stock: 30 },
      { weight: '1kg', price: 849, stock: 20 }
    ]
  },
  {
    name: 'Roasted Pistachios',
    category: 'Nuts',
    price: 1299,
    discount: 5,
    stock: 60,
    featured: true,
    image: `${WIKI}/b/b5/Pistachio_vera.jpg/960px-Pistachio_vera.jpg`,
    description: 'Lightly salted, shell-on pistachios with a bold roasted flavour.',
    variants: [
      { weight: '250g', price: 399, stock: 30 },
      { weight: '500g', price: 749, stock: 30 }
    ]
  },
  {
    name: 'Premium Walnut Kernels',
    category: 'Nuts',
    price: 999,
    discount: 0,
    stock: 70,
    featured: true,
    image: `${WIKI}/b/b2/Walnuts_-_whole_and_open_with_halved_kernel.jpg/960px-Walnuts_-_whole_and_open_with_halved_kernel.jpg`,
    description: 'Light-halves walnut kernels, a great source of omega-3. Fresh and never bitter.',
    variants: [
      { weight: '250g', price: 349, stock: 35 },
      { weight: '500g', price: 649, stock: 35 }
    ]
  },
  {
    name: 'Golden Raisins',
    category: 'Dried Fruits',
    price: 349,
    discount: 0,
    stock: 120,
    featured: false,
    image: `${WIKI}/7/7d/Raisins_01.jpg/960px-Raisins_01.jpg`,
    description: 'Plump, juicy seedless raisins. Ideal for kheer, baking and trail mixes.',
    variants: []
  },
  {
    name: 'Dried Apricots',
    category: 'Dried Fruits',
    price: 599,
    discount: 15,
    stock: 50,
    featured: true,
    image: `${WIKI}/a/a9/Ab_food_04.jpg/960px-Ab_food_04.jpg`,
    description: 'Soft, tangy sun-dried apricots with no added sugar.',
    variants: []
  },
  {
    name: 'Whole Hazelnuts',
    category: 'Nuts',
    price: 1099,
    discount: 0,
    stock: 40,
    featured: false,
    image: `${WIKI}/5/54/Hazelnuts_%28Corylus_avellana%29_-_whole_with_kernels_%28cropped2%29.jpg/960px-Hazelnuts_%28Corylus_avellana%29_-_whole_with_kernels_%28cropped2%29.jpg`,
    description: 'Naturally sweet hazelnuts with a buttery crunch.',
    variants: []
  },
  {
    name: 'Exotic Dried Berry Mix',
    category: 'Dried Fruits',
    price: 799,
    discount: 10,
    stock: 45,
    featured: true,
    image: UNSPLASH('1596591606975-97ee5cef3a1e'),
    description: 'A vibrant mix of cranberries, blueberries and raspberries. Tart, sweet and antioxidant-rich.',
    variants: []
  },
  {
    name: 'Date & Cocoa Truffle Gift Box',
    category: 'Gift Boxes',
    price: 1499,
    discount: 0,
    stock: 30,
    featured: true,
    image: UNSPLASH('1549007994-cb92caebd54b'),
    description: 'Hand-rolled date and cocoa truffles in an elegant gift box. Perfect for festive gifting.',
    variants: []
  }
];

// [productName, userName, rating, comment, extra]
const REVIEWS = [
  ['California Almonds', 'Aria Mehta', 5, 'Exceptional freshness and crunch. Packaging felt premium and the almonds were not stale at all.'],
  ['California Almonds', 'Rohan Verma', 4, 'Good quality almonds, delivered quickly. Will order the 1kg pack next time.'],
  ['Roasted Pistachios', 'Kabir Rao', 5, 'Perfectly roasted and lightly salted. My whole family finished the pack in two days!'],
  ['Roasted Pistachios', 'Sneha Iyer', 5, 'Best pistachios I have bought online. Almost every shell was open.'],
  ['Premium Walnut Kernels', 'Zara Khan', 5, 'Fresh, light-coloured halves with zero bitterness. A staple in my kitchen now.'],
  ['Premium Walnut Kernels', 'Vikram Singh', 4, 'Very good quality. Slightly pricey but worth it.'],
  ['Golden Raisins', 'Meera Nair', 5, 'Plump and juicy. Made the best kheer with these.'],
  ['Dried Apricots', 'Arjun Patel', 4, 'Soft and tangy, exactly as described. Love that there is no added sugar.'],
  ['Dried Apricots', 'Pooja Sharma', 5, 'My kids love these as an evening snack. Great quality.'],
  ['Whole Hazelnuts', 'Dev Malhotra', 4, 'Crunchy and sweet. Perfect for homemade spreads.'],
  ['Exotic Dried Berry Mix', 'Ananya Gupta', 5, 'Beautiful colours and flavour. I add it to my morning oats every day.'],
  ['Exotic Dried Berry Mix', 'Karan Joshi', 5, 'Tart and sweet in the right balance. Highly recommended.'],
  ['Date & Cocoa Truffle Gift Box', 'Riya Kapoor', 5, 'Gifted this for Diwali and everyone loved it. Elegant box and delicious truffles.'],
  ['Date & Cocoa Truffle Gift Box', 'Nikhil Bansal', 5, 'Our clients loved the luxury gift boxes. Clean, elegant and consistently high quality.'],
  // Hidden on purpose — lets you test the admin "Show" action; it won't appear on the site.
  ['Golden Raisins', 'Spam Account', 1, 'Buy cheap watches at my website!!!', { status: 'hidden' }]
];

function recalc(product) {
  const visible = product.reviews.filter((r) => r.status !== 'hidden');
  const total = visible.reduce((sum, r) => sum + r.rating, 0);
  product.reviewsCount = visible.length;
  product.rating = visible.length ? Number((total / visible.length).toFixed(2)) : 0;
}

async function run() {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 15000 });
  console.log('Connected to MongoDB.');

  let created = 0;
  for (const data of PRODUCTS) {
    const exists = await Product.findOne({ name: data.name });
    if (exists) {
      console.log(`  skip (exists): ${data.name}`);
      continue;
    }
    const reviews = REVIEWS.filter(([name]) => name === data.name).map(
      ([, userName, rating, comment, extra = {}]) => ({
        userId: new mongoose.Types.ObjectId(),
        userName,
        rating,
        comment,
        status: 'approved',
        ...extra
      })
    );
    const product = new Product({ ...data, reviews });
    recalc(product);
    await product.save();
    created += 1;
    console.log(`  added: ${data.name} (${reviews.length} reviews)`);
  }

  // Demo staff + customer accounts (password: see DEMO_PASSWORD) — for testing the roles.
  for (const demo of DEMO_USERS) {
    const existing = await User.findOne({ email: demo.email });
    if (existing) {
      console.log(`  skip (exists): ${demo.email}`);
      continue;
    }
    await User.create({ ...demo, password: DEMO_PASSWORD, isActive: true });
    console.log(`  added ${demo.role}: ${demo.email}`);
  }

  // One sample PAID order so the inventory manager has something to assign.
  const customer = await User.findOne({ email: 'customer@nutrigold.test' });
  const almonds = await Product.findOne({ name: 'California Almonds' });
  if (customer && almonds && !(await Order.exists({ userId: customer._id }))) {
    await Order.create({
      userId: customer._id,
      items: [{ productId: almonds._id, quantity: 2, unitPrice: almonds.price }],
      subtotal: almonds.price * 2,
      deliveryFee: 0,
      discount: 0,
      total: almonds.price * 2,
      shippingAddress: {
        fullName: 'Demo Customer',
        phone: '9876543210',
        pincode: '400001',
        city: 'Mumbai',
        state: 'Maharashtra',
        street: '12 Demo Street, Fort',
        type: 'home'
      },
      paymentPending: false,
      orderStatus: 'Placed'
    });
    console.log('  added sample paid order for demo customer');
  }

  // Convert any older "pending" reviews to visible — reviews no longer need approval.
  const migrated = await Product.updateMany(
    { 'reviews.status': 'pending' },
    { $set: { 'reviews.$[r].status': 'approved' } },
    { arrayFilters: [{ 'r.status': 'pending' }] }
  );
  if (migrated.modifiedCount) console.log(`  converted pending reviews on ${migrated.modifiedCount} product(s).`);

  console.log(`\nDone. ${created} product(s) added.`);
}

run()
  .catch((err) => {
    console.error('Demo seed failed:', err.message);
    process.exit(1);
  })
  .finally(() => mongoose.disconnect());
