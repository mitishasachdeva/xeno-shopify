const express = require('express');
const { Pool } = require('pg');
const axios = require('axios');
const cors = require('cors');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Database Connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Test database connection on startup
pool.query('SELECT NOW()')
  .then(() => console.log('✅ Database connected successfully'))
  .catch(err => console.error('❌ Database connection error:', err.message));

// ==================== AUTHENTICATION ====================

// Simple JWT-like token generation (for demo purposes)
const generateToken = (userId, email) => {
  const payload = { userId, email, timestamp: Date.now() };
  return Buffer.from(JSON.stringify(payload)).toString('base64');
};

const verifyToken = (token) => {
  try {
    const decoded = JSON.parse(Buffer.from(token, 'base64').toString());
    // Token valid for 24 hours
    if (Date.now() - decoded.timestamp > 24 * 60 * 60 * 1000) return null;
    return decoded;
  } catch {
    return null;
  }
};

// Auth middleware
const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);
  
  if (!decoded) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  
  req.user = decoded;
  next();
};

// Register endpoint
app.post('/api/auth/register', async (req, res) => {
  const { email, password, name } = req.body;
  
  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Email, password, and name are required' });
  }
  
  try {
    // Check if user exists
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }
    
    // Hash password (simple hash for demo - use bcrypt in production)
    const passwordHash = crypto.createHash('sha256').update(password).digest('hex');
    
    // Create user
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, email, name',
      [email, passwordHash, name]
    );
    
    const user = result.rows[0];
    const token = generateToken(user.id, user.email);
    
    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    console.error('Register error:', error.message);
    console.error('Full error:', error);
    res.status(500).json({ error: 'Registration failed: ' + error.message });
  }
});

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  
  try {
    const passwordHash = crypto.createHash('sha256').update(password).digest('hex');
    console.log('Login attempt:', email, 'Hash:', passwordHash);
    
    // First check if user exists at all
    const userCheck = await pool.query('SELECT id, email, password_hash FROM users WHERE email = $1', [email]);
    console.log('User found:', userCheck.rows.length > 0 ? 'Yes' : 'No');
    if (userCheck.rows.length > 0) {
      console.log('Stored hash:', userCheck.rows[0].password_hash);
      console.log('Hashes match:', userCheck.rows[0].password_hash === passwordHash);
    }
    
    const result = await pool.query(
      'SELECT id, email, name FROM users WHERE email = $1 AND password_hash = $2',
      [email, passwordHash]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const user = result.rows[0];
    const token = generateToken(user.id, user.email);
    
    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current user
app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, email, name, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({ user: result.rows[0] });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

// ==================== SEED DEMO DATA ====================

// Create demo store with sample data (for testing without real Shopify)
app.post('/api/seed-demo', authMiddleware, async (req, res) => {
  const userId = req.user.userId;
  
  try {
    // Create a demo store
    const storeResult = await pool.query(
      `INSERT INTO stores (user_id, shop_name, access_token, last_sync_at) 
       VALUES ($1, 'demo-store.myshopify.com', 'demo-token', NOW()) 
       ON CONFLICT (user_id, shop_name) DO UPDATE SET last_sync_at = NOW()
       RETURNING id`,
      [userId]
    );
    const storeId = storeResult.rows[0].id;
    
    // Generate 50 customers
    const customerNames = ['Emma', 'Liam', 'Olivia', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Isabella', 'William',
      'Mia', 'James', 'Charlotte', 'Benjamin', 'Amelia', 'Lucas', 'Harper', 'Henry', 'Evelyn', 'Alexander'];
    const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez'];
    
    for (let i = 1; i <= 50; i++) {
      const firstName = customerNames[Math.floor(Math.random() * customerNames.length)];
      const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i}@example.com`;
      const totalSpent = Math.floor(Math.random() * 5000) + 100;
      const ordersCount = Math.floor(Math.random() * 20) + 1;
      
      await pool.query(
        `INSERT INTO customers (store_id, shopify_customer_id, email, first_name, last_name, total_spent, orders_count, created_at_shopify)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW() - INTERVAL '${Math.floor(Math.random() * 365)} days')
         ON CONFLICT (store_id, shopify_customer_id) DO NOTHING`,
        [storeId, 1000 + i, email, firstName, lastName, totalSpent, ordersCount]
      );
    }
    
    // Generate 30 products
    const products = [
      { title: 'Premium Wireless Headphones', price: 299.99 },
      { title: 'Organic Cotton T-Shirt', price: 49.99 },
      { title: 'Leather Laptop Bag', price: 189.99 },
      { title: 'Smart Fitness Watch', price: 399.99 },
      { title: 'Bamboo Water Bottle', price: 34.99 },
      { title: 'Vintage Denim Jacket', price: 129.99 },
      { title: 'Noise-Canceling Earbuds', price: 199.99 },
      { title: 'Minimalist Wallet', price: 59.99 },
      { title: 'Running Shoes Pro', price: 159.99 },
      { title: 'Ceramic Coffee Mug Set', price: 44.99 },
      { title: 'Wireless Charging Pad', price: 49.99 },
      { title: 'Yoga Mat Premium', price: 79.99 },
      { title: 'Stainless Steel Cookware', price: 249.99 },
      { title: 'Smart Home Speaker', price: 129.99 },
      { title: 'Portable Power Bank', price: 69.99 },
      { title: 'Organic Skincare Set', price: 89.99 },
      { title: 'Mechanical Keyboard', price: 149.99 },
      { title: 'Canvas Backpack', price: 79.99 },
      { title: 'Polarized Sunglasses', price: 119.99 },
      { title: 'Essential Oil Diffuser', price: 54.99 },
      { title: 'Silk Pillowcase Set', price: 69.99 },
      { title: 'Resistance Bands Kit', price: 29.99 },
      { title: 'French Press Coffee', price: 39.99 },
      { title: 'Wireless Mouse', price: 59.99 },
      { title: 'Scented Candle Collection', price: 49.99 },
      { title: 'Insulated Food Container', price: 34.99 },
      { title: 'Digital Drawing Tablet', price: 299.99 },
      { title: 'Plant-Based Protein', price: 44.99 },
      { title: 'Memory Foam Pillow', price: 89.99 },
      { title: 'Smart LED Light Strip', price: 39.99 }
    ];
    
    for (let i = 0; i < products.length; i++) {
      await pool.query(
        `INSERT INTO products (store_id, shopify_product_id, title, price, inventory_quantity, status, created_at_shopify)
         VALUES ($1, $2, $3, $4, $5, 'active', NOW() - INTERVAL '${Math.floor(Math.random() * 180)} days')
         ON CONFLICT (store_id, shopify_product_id) DO NOTHING`,
        [storeId, 2000 + i, products[i].title, products[i].price, Math.floor(Math.random() * 100) + 10]
      );
    }
    
    // Generate 200 orders over the last 90 days
    for (let i = 1; i <= 200; i++) {
      const daysAgo = Math.floor(Math.random() * 90);
      const customerId = 1000 + Math.floor(Math.random() * 50) + 1;
      const totalPrice = Math.floor(Math.random() * 500) + 50;
      const itemsCount = Math.floor(Math.random() * 5) + 1;
      const statuses = ['paid', 'paid', 'paid', 'pending', 'refunded'];
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      const cities = ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia', 'San Antonio', 'San Diego', 'Dallas', 'Austin'];
      
      await pool.query(
        `INSERT INTO orders (store_id, shopify_order_id, shopify_customer_id, order_number, total_price, items_count, financial_status, shipping_city, shipping_country, created_at_shopify)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'United States', NOW() - INTERVAL '${daysAgo} days')
         ON CONFLICT (store_id, shopify_order_id) DO NOTHING`,
        [storeId, 3000 + i, customerId, 1000 + i, totalPrice, itemsCount, status, cities[Math.floor(Math.random() * cities.length)]]
      );
      
      // Add order items
      for (let j = 0; j < itemsCount; j++) {
        const productIdx = Math.floor(Math.random() * products.length);
        await pool.query(
          `INSERT INTO order_items (store_id, shopify_order_id, shopify_product_id, title, quantity, price)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (store_id, shopify_order_id, shopify_product_id) DO NOTHING`,
          [storeId, 3000 + i, 2000 + productIdx, products[productIdx].title, Math.floor(Math.random() * 3) + 1, products[productIdx].price]
        );
      }
    }
    
    // Add some events
    const eventTypes = ['order_created', 'checkout_started', 'cart_abandoned', 'customer_created'];
    for (let i = 1; i <= 100; i++) {
      const daysAgo = Math.floor(Math.random() * 30);
      await pool.query(
        `INSERT INTO events (store_id, event_type, shopify_customer_id, total_price, created_at_shopify)
         VALUES ($1, $2, $3, $4, NOW() - INTERVAL '${daysAgo} days')`,
        [storeId, eventTypes[Math.floor(Math.random() * eventTypes.length)], 1000 + Math.floor(Math.random() * 50) + 1, Math.floor(Math.random() * 300) + 50]
      );
    }
    
    res.json({ 
      success: true, 
      message: 'Demo data created!',
      data: {
        storeId,
        customers: 50,
        products: 30,
        orders: 200,
        events: 100
      }
    });
  } catch (error) {
    console.error('Seed demo error:', error);
    res.status(500).json({ error: 'Failed to seed demo data: ' + error.message });
  }
});

// ==================== TENANT/STORE MANAGEMENT ====================

// Create/Connect a store (tenant)
app.post('/api/stores', authMiddleware, async (req, res) => {
  const { shopName, accessToken } = req.body;
  const userId = req.user.userId;
  
  if (!shopName || !accessToken) {
    return res.status(400).json({ error: 'Shop name and access token are required' });
  }
  
  try {
    // Check if store already exists for this user
    const existing = await pool.query(
      'SELECT id FROM stores WHERE user_id = $1 AND shop_name = $2',
      [userId, shopName]
    );
    
    if (existing.rows.length > 0) {
      // Update access token
      await pool.query(
        'UPDATE stores SET access_token = $1, updated_at = NOW() WHERE id = $2',
        [accessToken, existing.rows[0].id]
      );
      return res.json({ message: 'Store updated', storeId: existing.rows[0].id });
    }
    
    // Create new store
    const result = await pool.query(
      'INSERT INTO stores (user_id, shop_name, access_token) VALUES ($1, $2, $3) RETURNING id, shop_name',
      [userId, shopName, accessToken]
    );
    
    res.json({ message: 'Store connected', store: result.rows[0] });
  } catch (error) {
    console.error('Store creation error:', error);
    res.status(500).json({ error: 'Failed to connect store' });
  }
});

// Get user's stores
app.get('/api/stores', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, shop_name, last_sync_at, created_at FROM stores WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.userId]
    );
    res.json({ stores: result.rows });
  } catch (error) {
    console.error('Get stores error:', error);
    res.status(500).json({ error: 'Failed to get stores' });
  }
});

// ==================== DATA SYNC/INGESTION ====================

// Full Sync - Fetch all data from Shopify
app.post('/api/sync/:storeId', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const userId = req.user.userId;
  
  try {
    // Get store details
    const storeResult = await pool.query(
      'SELECT id, shop_name, access_token FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, userId]
    );
    
    if (storeResult.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    const store = storeResult.rows[0];
    const shopName = store.shop_name.replace('.myshopify.com', ''); // Remove if user included full domain
    const accessToken = store.access_token;
    
    console.log('🔄 Starting sync for store:', shopName);
    
    const headers = { 'X-Shopify-Access-Token': accessToken };
    const baseUrl = `https://${shopName}.myshopify.com/admin/api/2024-01`;
    
    console.log('📡 API Base URL:', baseUrl);
    
    let syncResults = { customers: 0, orders: 0, products: 0, events: 0 };
    
    // Sync Customers
    try {
      console.log('👥 Syncing customers...');
      const customersRes = await axios.get(`${baseUrl}/customers.json?limit=250`, { headers });
      console.log('👥 Found', customersRes.data.customers?.length || 0, 'customers');
      for (const customer of customersRes.data.customers) {
        await pool.query(`
          INSERT INTO customers (store_id, shopify_customer_id, email, first_name, last_name, 
            total_spent, orders_count, created_at_shopify, updated_at_shopify)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (store_id, shopify_customer_id) 
          DO UPDATE SET email = $3, first_name = $4, last_name = $5, total_spent = $6, 
            orders_count = $7, updated_at_shopify = $9, updated_at = NOW()
        `, [
          storeId, customer.id, customer.email, customer.first_name, customer.last_name,
          parseFloat(customer.total_spent) || 0, customer.orders_count || 0,
          customer.created_at, customer.updated_at
        ]);
        syncResults.customers++;
      }
    } catch (e) {
      console.error('❌ Customer sync error:', e.response?.status, e.response?.data || e.message);
    }
    
    // Sync Products
    try {
      console.log('📦 Syncing products...');
      const productsRes = await axios.get(`${baseUrl}/products.json?limit=250`, { headers });
      console.log('📦 Found', productsRes.data.products?.length || 0, 'products');
      for (const product of productsRes.data.products) {
        const price = product.variants?.[0]?.price || 0;
        const inventory = product.variants?.reduce((sum, v) => sum + (v.inventory_quantity || 0), 0) || 0;
        
        await pool.query(`
          INSERT INTO products (store_id, shopify_product_id, title, vendor, product_type, 
            price, inventory_quantity, created_at_shopify, updated_at_shopify)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (store_id, shopify_product_id)
          DO UPDATE SET title = $3, vendor = $4, product_type = $5, price = $6, 
            inventory_quantity = $7, updated_at_shopify = $9, updated_at = NOW()
        `, [
          storeId, product.id, product.title, product.vendor, product.product_type,
          parseFloat(price), inventory, product.created_at, product.updated_at
        ]);
        syncResults.products++;
      }
    } catch (e) {
      console.error('❌ Product sync error:', e.response?.status, e.response?.data || e.message);
    }
    
    // Sync Orders
    try {
      console.log('🛒 Syncing orders...');
      const ordersRes = await axios.get(`${baseUrl}/orders.json?status=any&limit=250`, { headers });
      console.log('🛒 Found', ordersRes.data.orders?.length || 0, 'orders');
      for (const order of ordersRes.data.orders) {
        await pool.query(`
          INSERT INTO orders (store_id, shopify_order_id, shopify_customer_id, email, 
            total_price, subtotal_price, total_tax, total_discounts, financial_status, 
            fulfillment_status, order_number, items_count, created_at_shopify, updated_at_shopify)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          ON CONFLICT (store_id, shopify_order_id)
          DO UPDATE SET email = $4, total_price = $5, subtotal_price = $6, total_tax = $7, 
            total_discounts = $8, financial_status = $9, fulfillment_status = $10, 
            items_count = $12, updated_at_shopify = $14, updated_at = NOW()
        `, [
          storeId, order.id, order.customer?.id || null, order.email,
          parseFloat(order.total_price), parseFloat(order.subtotal_price),
          parseFloat(order.total_tax), parseFloat(order.total_discounts) || 0,
          order.financial_status, order.fulfillment_status, order.order_number,
          order.line_items?.length || 0, order.created_at, order.updated_at
        ]);
        
        // Insert order line items
        if (order.line_items) {
          for (const item of order.line_items) {
            await pool.query(`
              INSERT INTO order_items (store_id, shopify_order_id, shopify_product_id, 
                title, quantity, price, total_discount)
              VALUES ($1, $2, $3, $4, $5, $6, $7)
              ON CONFLICT (store_id, shopify_order_id, shopify_product_id)
              DO UPDATE SET quantity = $5, price = $6, total_discount = $7
            `, [
              storeId, order.id, item.product_id, item.title,
              item.quantity, parseFloat(item.price), parseFloat(item.total_discount) || 0
            ]);
          }
        }
        
        syncResults.orders++;
      }
    } catch (e) {
      console.error('❌ Order sync error:', e.response?.status, e.response?.data || e.message);
    }
    
    // Try to sync abandoned checkouts (if accessible)
    try {
      const checkoutsRes = await axios.get(`${baseUrl}/checkouts.json?limit=250`, { headers });
      for (const checkout of checkoutsRes.data.checkouts || []) {
        await pool.query(`
          INSERT INTO events (store_id, event_type, shopify_customer_id, email, 
            total_price, created_at_shopify, metadata)
          VALUES ($1, 'cart_abandoned', $2, $3, $4, $5, $6)
          ON CONFLICT DO NOTHING
        `, [
          storeId, checkout.customer?.id || null, checkout.email,
          parseFloat(checkout.total_price) || 0, checkout.created_at,
          JSON.stringify({ checkout_id: checkout.id, line_items_count: checkout.line_items?.length })
        ]);
        syncResults.events++;
      }
    } catch (e) {
      // Abandoned checkouts might not be accessible
      console.log('Abandoned checkouts not accessible:', e.message);
    }
    
    // Update last sync time
    await pool.query('UPDATE stores SET last_sync_at = NOW() WHERE id = $1', [storeId]);
    
    res.json({ 
      message: 'Sync completed successfully', 
      results: syncResults,
      syncedAt: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ error: 'Sync failed', details: error.message });
  }
});

// ==================== WEBHOOKS (Shopify calls these) ====================

// Webhook verification middleware
const verifyShopifyWebhook = (req, res, next) => {
  const hmac = req.get('X-Shopify-Hmac-Sha256');
  const topic = req.get('X-Shopify-Topic');
  const shop = req.get('X-Shopify-Shop-Domain');
  
  // In production, verify HMAC signature
  // For demo, we'll accept all webhooks
  req.shopifyTopic = topic;
  req.shopifyShop = shop;
  next();
};

// Order created webhook
app.post('/api/webhooks/orders/create', express.raw({ type: 'application/json' }), verifyShopifyWebhook, async (req, res) => {
  try {
    const order = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const shopDomain = req.shopifyShop?.replace('.myshopify.com', '');
    
    // Find the store
    const storeResult = await pool.query('SELECT id FROM stores WHERE shop_name = $1', [shopDomain]);
    if (storeResult.rows.length === 0) {
      return res.status(200).send('OK'); // Acknowledge but skip
    }
    
    const storeId = storeResult.rows[0].id;
    
    await pool.query(`
      INSERT INTO orders (store_id, shopify_order_id, shopify_customer_id, email, 
        total_price, subtotal_price, total_tax, total_discounts, financial_status, 
        fulfillment_status, order_number, items_count, created_at_shopify, updated_at_shopify)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (store_id, shopify_order_id) DO NOTHING
    `, [
      storeId, order.id, order.customer?.id, order.email,
      parseFloat(order.total_price), parseFloat(order.subtotal_price),
      parseFloat(order.total_tax), parseFloat(order.total_discounts) || 0,
      order.financial_status, order.fulfillment_status, order.order_number,
      order.line_items?.length || 0, order.created_at, order.updated_at
    ]);
    
    // Log event
    await pool.query(`
      INSERT INTO events (store_id, event_type, shopify_customer_id, email, total_price, metadata)
      VALUES ($1, 'order_created', $2, $3, $4, $5)
    `, [storeId, order.customer?.id, order.email, parseFloat(order.total_price), JSON.stringify({ order_id: order.id })]);
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(200).send('OK'); // Always acknowledge
  }
});

// Checkout created webhook (for tracking checkout_started events)
app.post('/api/webhooks/checkouts/create', express.raw({ type: 'application/json' }), verifyShopifyWebhook, async (req, res) => {
  try {
    const checkout = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const shopDomain = req.shopifyShop?.replace('.myshopify.com', '');
    
    const storeResult = await pool.query('SELECT id FROM stores WHERE shop_name = $1', [shopDomain]);
    if (storeResult.rows.length === 0) return res.status(200).send('OK');
    
    const storeId = storeResult.rows[0].id;
    
    await pool.query(`
      INSERT INTO events (store_id, event_type, shopify_customer_id, email, total_price, metadata)
      VALUES ($1, 'checkout_started', $2, $3, $4, $5)
    `, [
      storeId, checkout.customer?.id, checkout.email, 
      parseFloat(checkout.total_price) || 0,
      JSON.stringify({ checkout_token: checkout.token })
    ]);
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Checkout webhook error:', error);
    res.status(200).send('OK');
  }
});

// Customer created/updated webhook
app.post('/api/webhooks/customers/create', express.raw({ type: 'application/json' }), verifyShopifyWebhook, async (req, res) => {
  try {
    const customer = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const shopDomain = req.shopifyShop?.replace('.myshopify.com', '');
    
    const storeResult = await pool.query('SELECT id FROM stores WHERE shop_name = $1', [shopDomain]);
    if (storeResult.rows.length === 0) return res.status(200).send('OK');
    
    const storeId = storeResult.rows[0].id;
    
    await pool.query(`
      INSERT INTO customers (store_id, shopify_customer_id, email, first_name, last_name, 
        total_spent, orders_count, created_at_shopify, updated_at_shopify)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (store_id, shopify_customer_id) 
      DO UPDATE SET email = $3, first_name = $4, last_name = $5, total_spent = $6, 
        orders_count = $7, updated_at_shopify = $9, updated_at = NOW()
    `, [
      storeId, customer.id, customer.email, customer.first_name, customer.last_name,
      parseFloat(customer.total_spent) || 0, customer.orders_count || 0,
      customer.created_at, customer.updated_at
    ]);
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Customer webhook error:', error);
    res.status(200).send('OK');
  }
});

// ==================== DASHBOARD STATS APIs ====================

// Get overview stats
app.get('/api/stats/:storeId/overview', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const { startDate, endDate } = req.query;
  
  try {
    // Verify store ownership
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    let dateFilter = '';
    let params = [storeId];
    
    if (startDate && endDate) {
      dateFilter = 'AND created_at_shopify >= $2 AND created_at_shopify <= $3';
      params.push(startDate, endDate);
    }
    
    // Total Revenue
    const revenueResult = await pool.query(
      `SELECT COALESCE(SUM(total_price), 0) as total FROM orders WHERE store_id = $1 ${dateFilter}`,
      params
    );
    
    // Total Orders
    const ordersResult = await pool.query(
      `SELECT COUNT(*) as total FROM orders WHERE store_id = $1 ${dateFilter}`,
      params
    );
    
    // Total Customers
    const customersResult = await pool.query(
      'SELECT COUNT(*) as total FROM customers WHERE store_id = $1',
      [storeId]
    );
    
    // Total Products
    const productsResult = await pool.query(
      'SELECT COUNT(*) as total FROM products WHERE store_id = $1',
      [storeId]
    );
    
    // Average Order Value
    const avgOrderResult = await pool.query(
      `SELECT COALESCE(AVG(total_price), 0) as avg FROM orders WHERE store_id = $1 ${dateFilter}`,
      params
    );
    
    // Repeat Customer Rate
    const repeatResult = await pool.query(`
      SELECT 
        COUNT(CASE WHEN order_count > 1 THEN 1 END)::float / NULLIF(COUNT(*), 0) * 100 as rate
      FROM (
        SELECT shopify_customer_id, COUNT(*) as order_count 
        FROM orders WHERE store_id = $1 AND shopify_customer_id IS NOT NULL
        GROUP BY shopify_customer_id
      ) as customer_orders
    `, [storeId]);
    
    res.json({
      totalRevenue: parseFloat(revenueResult.rows[0].total) || 0,
      totalOrders: parseInt(ordersResult.rows[0].total) || 0,
      totalCustomers: parseInt(customersResult.rows[0].total) || 0,
      totalProducts: parseInt(productsResult.rows[0].total) || 0,
      avgOrderValue: parseFloat(avgOrderResult.rows[0].avg) || 0,
      repeatCustomerRate: parseFloat(repeatResult.rows[0].rate) || 0
    });
    
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Get revenue trend (for charts)
app.get('/api/stats/:storeId/revenue-trend', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const { startDate, endDate, groupBy = 'day' } = req.query;
  
  try {
    // Verify store ownership
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    let dateFormat = 'YYYY-MM-DD';
    if (groupBy === 'week') dateFormat = 'IYYY-IW';
    if (groupBy === 'month') dateFormat = 'YYYY-MM';
    
    let query = `
      SELECT 
        TO_CHAR(created_at_shopify, '${dateFormat}') as date,
        SUM(total_price) as revenue,
        COUNT(*) as orders
      FROM orders 
      WHERE store_id = $1
    `;
    
    let params = [storeId];
    
    if (startDate && endDate) {
      query += ' AND created_at_shopify >= $2 AND created_at_shopify <= $3';
      params.push(startDate, endDate);
    }
    
    query += ` GROUP BY TO_CHAR(created_at_shopify, '${dateFormat}') ORDER BY date ASC`;
    
    const result = await pool.query(query, params);
    
    res.json({
      trend: result.rows.map(row => ({
        date: row.date,
        revenue: parseFloat(row.revenue) || 0,
        orders: parseInt(row.orders) || 0
      }))
    });
    
  } catch (error) {
    console.error('Revenue trend error:', error);
    res.status(500).json({ error: 'Failed to get revenue trend' });
  }
});

// Get top customers
app.get('/api/stats/:storeId/top-customers', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const { limit = 5 } = req.query;
  
  try {
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    const result = await pool.query(`
      SELECT 
        c.id, c.email, c.first_name, c.last_name, c.total_spent, c.orders_count,
        COALESCE(SUM(o.total_price), c.total_spent) as calculated_spent
      FROM customers c
      LEFT JOIN orders o ON o.store_id = c.store_id AND o.shopify_customer_id = c.shopify_customer_id
      WHERE c.store_id = $1
      GROUP BY c.id, c.email, c.first_name, c.last_name, c.total_spent, c.orders_count
      ORDER BY calculated_spent DESC
      LIMIT $2
    `, [storeId, parseInt(limit)]);
    
    res.json({ customers: result.rows });
    
  } catch (error) {
    console.error('Top customers error:', error);
    res.status(500).json({ error: 'Failed to get top customers' });
  }
});

// Get top products
app.get('/api/stats/:storeId/top-products', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const { limit = 5 } = req.query;
  
  try {
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    const result = await pool.query(`
      SELECT 
        p.id, p.title, p.price,
        COALESCE(SUM(oi.quantity), 0) as units_sold,
        COALESCE(SUM(oi.quantity * oi.price), 0) as revenue
      FROM products p
      LEFT JOIN order_items oi ON oi.store_id = p.store_id AND oi.shopify_product_id = p.shopify_product_id
      WHERE p.store_id = $1
      GROUP BY p.id, p.title, p.price
      ORDER BY revenue DESC
      LIMIT $2
    `, [storeId, parseInt(limit)]);
    
    res.json({ products: result.rows });
    
  } catch (error) {
    console.error('Top products error:', error);
    res.status(500).json({ error: 'Failed to get top products' });
  }
});

// Get orders with filtering
app.get('/api/stats/:storeId/orders', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const { startDate, endDate, status, page = 1, limit = 20 } = req.query;
  
  try {
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    let query = 'SELECT * FROM orders WHERE store_id = $1';
    let countQuery = 'SELECT COUNT(*) FROM orders WHERE store_id = $1';
    let params = [storeId];
    let paramIndex = 2;
    
    if (startDate) {
      query += ` AND created_at_shopify >= $${paramIndex}`;
      countQuery += ` AND created_at_shopify >= $${paramIndex}`;
      params.push(startDate);
      paramIndex++;
    }
    
    if (endDate) {
      query += ` AND created_at_shopify <= $${paramIndex}`;
      countQuery += ` AND created_at_shopify <= $${paramIndex}`;
      params.push(endDate);
      paramIndex++;
    }
    
    if (status) {
      query += ` AND financial_status = $${paramIndex}`;
      countQuery += ` AND financial_status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }
    
    const offset = (parseInt(page) - 1) * parseInt(limit);
    query += ` ORDER BY created_at_shopify DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), offset);
    
    const [ordersResult, countResult] = await Promise.all([
      pool.query(query, params),
      pool.query(countQuery, params.slice(0, -2))
    ]);
    
    res.json({
      orders: ordersResult.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      totalPages: Math.ceil(countResult.rows[0].count / limit)
    });
    
  } catch (error) {
    console.error('Orders error:', error);
    res.status(500).json({ error: 'Failed to get orders' });
  }
});

// Get orders by status distribution
app.get('/api/stats/:storeId/order-status', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  
  try {
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    const result = await pool.query(`
      SELECT 
        COALESCE(financial_status, 'unknown') as status,
        COUNT(*) as count,
        SUM(total_price) as revenue
      FROM orders 
      WHERE store_id = $1
      GROUP BY financial_status
      ORDER BY count DESC
    `, [storeId]);
    
    res.json({ statusDistribution: result.rows });
    
  } catch (error) {
    console.error('Order status error:', error);
    res.status(500).json({ error: 'Failed to get order status' });
  }
});

// Get events (cart abandoned, checkout started, etc.)
app.get('/api/stats/:storeId/events', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  const { type, limit = 50 } = req.query;
  
  try {
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    let query = 'SELECT * FROM events WHERE store_id = $1';
    let params = [storeId];
    
    if (type) {
      query += ' AND event_type = $2';
      params.push(type);
    }
    
    query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1);
    params.push(parseInt(limit));
    
    const result = await pool.query(query, params);
    
    // Get event counts by type
    const countsResult = await pool.query(`
      SELECT event_type, COUNT(*) as count
      FROM events WHERE store_id = $1
      GROUP BY event_type
    `, [storeId]);
    
    res.json({
      events: result.rows,
      counts: countsResult.rows
    });
    
  } catch (error) {
    console.error('Events error:', error);
    res.status(500).json({ error: 'Failed to get events' });
  }
});

// Comparison stats (for growth indicators)
app.get('/api/stats/:storeId/comparison', authMiddleware, async (req, res) => {
  const { storeId } = req.params;
  
  try {
    const storeCheck = await pool.query(
      'SELECT id FROM stores WHERE id = $1 AND user_id = $2',
      [storeId, req.user.userId]
    );
    if (storeCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    
    // Current period (last 30 days)
    const currentResult = await pool.query(`
      SELECT 
        COALESCE(SUM(total_price), 0) as revenue,
        COUNT(*) as orders
      FROM orders 
      WHERE store_id = $1 AND created_at_shopify >= NOW() - INTERVAL '30 days'
    `, [storeId]);
    
    // Previous period (30-60 days ago)
    const previousResult = await pool.query(`
      SELECT 
        COALESCE(SUM(total_price), 0) as revenue,
        COUNT(*) as orders
      FROM orders 
      WHERE store_id = $1 
        AND created_at_shopify >= NOW() - INTERVAL '60 days'
        AND created_at_shopify < NOW() - INTERVAL '30 days'
    `, [storeId]);
    
    const current = currentResult.rows[0];
    const previous = previousResult.rows[0];
    
    const revenueGrowth = previous.revenue > 0 
      ? ((current.revenue - previous.revenue) / previous.revenue * 100)
      : (current.revenue > 0 ? 100 : 0);
      
    const ordersGrowth = previous.orders > 0
      ? ((current.orders - previous.orders) / previous.orders * 100)
      : (current.orders > 0 ? 100 : 0);
    
    res.json({
      current: {
        revenue: parseFloat(current.revenue),
        orders: parseInt(current.orders)
      },
      previous: {
        revenue: parseFloat(previous.revenue),
        orders: parseInt(previous.orders)
      },
      growth: {
        revenue: parseFloat(revenueGrowth.toFixed(2)),
        orders: parseFloat(ordersGrowth.toFixed(2))
      }
    });
    
  } catch (error) {
    console.error('Comparison error:', error);
    res.status(500).json({ error: 'Failed to get comparison' });
  }
});

// ==================== HEALTH CHECK ====================
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ==================== START SERVER ====================
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));

module.exports = app;
