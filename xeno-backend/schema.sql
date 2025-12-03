-- =====================================================
-- XENO SHOPIFY DATA INGESTION SERVICE - DATABASE SCHEMA
-- Run this in Supabase SQL Editor to create all tables
-- =====================================================

-- Drop existing tables if needed (uncomment if you want to reset)
-- DROP TABLE IF EXISTS events CASCADE;
-- DROP TABLE IF EXISTS order_items CASCADE;
-- DROP TABLE IF EXISTS orders CASCADE;
-- DROP TABLE IF EXISTS products CASCADE;
-- DROP TABLE IF EXISTS customers CASCADE;
-- DROP TABLE IF EXISTS stores CASCADE;
-- DROP TABLE IF EXISTS users CASCADE;

-- =====================================================
-- 1. USERS TABLE - Authentication
-- =====================================================
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- =====================================================
-- 2. STORES TABLE - Multi-tenant Store Configuration
-- =====================================================
CREATE TABLE IF NOT EXISTS stores (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shop_name VARCHAR(255) NOT NULL,
    access_token TEXT NOT NULL,
    last_sync_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, shop_name)
);

CREATE INDEX IF NOT EXISTS idx_stores_user_id ON stores(user_id);
CREATE INDEX IF NOT EXISTS idx_stores_shop_name ON stores(shop_name);

-- =====================================================
-- 3. CUSTOMERS TABLE - Shopify Customers
-- =====================================================
CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    shopify_customer_id BIGINT NOT NULL,
    email VARCHAR(255),
    first_name VARCHAR(255),
    last_name VARCHAR(255),
    phone VARCHAR(50),
    total_spent DECIMAL(12, 2) DEFAULT 0,
    orders_count INTEGER DEFAULT 0,
    tags TEXT,
    accepts_marketing BOOLEAN DEFAULT FALSE,
    created_at_shopify TIMESTAMP WITH TIME ZONE,
    updated_at_shopify TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(store_id, shopify_customer_id)
);

CREATE INDEX IF NOT EXISTS idx_customers_store_id ON customers(store_id);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);
CREATE INDEX IF NOT EXISTS idx_customers_total_spent ON customers(store_id, total_spent DESC);

-- =====================================================
-- 4. PRODUCTS TABLE - Shopify Products
-- =====================================================
CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    shopify_product_id BIGINT NOT NULL,
    title VARCHAR(500) NOT NULL,
    vendor VARCHAR(255),
    product_type VARCHAR(255),
    handle VARCHAR(500),
    price DECIMAL(12, 2) DEFAULT 0,
    compare_at_price DECIMAL(12, 2),
    inventory_quantity INTEGER DEFAULT 0,
    status VARCHAR(50),
    tags TEXT,
    image_url TEXT,
    created_at_shopify TIMESTAMP WITH TIME ZONE,
    updated_at_shopify TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(store_id, shopify_product_id)
);

CREATE INDEX IF NOT EXISTS idx_products_store_id ON products(store_id);
CREATE INDEX IF NOT EXISTS idx_products_title ON products(title);

-- =====================================================
-- 5. ORDERS TABLE - Shopify Orders
-- =====================================================
CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    shopify_order_id BIGINT NOT NULL,
    shopify_customer_id BIGINT,
    email VARCHAR(255),
    order_number INTEGER,
    total_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    subtotal_price DECIMAL(12, 2) DEFAULT 0,
    total_tax DECIMAL(12, 2) DEFAULT 0,
    total_discounts DECIMAL(12, 2) DEFAULT 0,
    total_shipping DECIMAL(12, 2) DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    financial_status VARCHAR(50),
    fulfillment_status VARCHAR(50),
    items_count INTEGER DEFAULT 0,
    shipping_city VARCHAR(255),
    shipping_country VARCHAR(255),
    note TEXT,
    tags TEXT,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    created_at_shopify TIMESTAMP WITH TIME ZONE,
    updated_at_shopify TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(store_id, shopify_order_id)
);

CREATE INDEX IF NOT EXISTS idx_orders_store_id ON orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(store_id, shopify_customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(store_id, created_at_shopify DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(store_id, financial_status);

-- =====================================================
-- 6. ORDER ITEMS TABLE - Line Items in Orders
-- =====================================================
CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    shopify_order_id BIGINT NOT NULL,
    shopify_product_id BIGINT,
    shopify_variant_id BIGINT,
    title VARCHAR(500),
    sku VARCHAR(255),
    quantity INTEGER DEFAULT 1,
    price DECIMAL(12, 2) DEFAULT 0,
    total_discount DECIMAL(12, 2) DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(store_id, shopify_order_id, shopify_product_id)
);

CREATE INDEX IF NOT EXISTS idx_order_items_store_id ON order_items(store_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(store_id, shopify_order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(store_id, shopify_product_id);

-- =====================================================
-- 7. EVENTS TABLE - Custom Events (Cart Abandoned, Checkout, etc.)
-- =====================================================
CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL, -- 'cart_abandoned', 'checkout_started', 'order_created', etc.
    shopify_customer_id BIGINT,
    email VARCHAR(255),
    total_price DECIMAL(12, 2) DEFAULT 0,
    metadata JSONB,
    created_at_shopify TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_store_id ON events(store_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(store_id, event_type);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(store_id, created_at DESC);

-- =====================================================
-- HELPFUL VIEWS FOR ANALYTICS
-- =====================================================

-- Daily Revenue View
CREATE OR REPLACE VIEW daily_revenue AS
SELECT 
    store_id,
    DATE(created_at_shopify) as order_date,
    COUNT(*) as order_count,
    SUM(total_price) as revenue,
    AVG(total_price) as avg_order_value
FROM orders
GROUP BY store_id, DATE(created_at_shopify)
ORDER BY order_date DESC;

-- Customer Lifetime Value View
CREATE OR REPLACE VIEW customer_ltv AS
SELECT 
    c.store_id,
    c.id as customer_id,
    c.email,
    c.first_name,
    c.last_name,
    COUNT(o.id) as total_orders,
    COALESCE(SUM(o.total_price), 0) as lifetime_value,
    MAX(o.created_at_shopify) as last_order_date
FROM customers c
LEFT JOIN orders o ON o.store_id = c.store_id AND o.shopify_customer_id = c.shopify_customer_id
GROUP BY c.store_id, c.id, c.email, c.first_name, c.last_name;

-- Product Performance View
CREATE OR REPLACE VIEW product_performance AS
SELECT 
    p.store_id,
    p.id as product_id,
    p.title,
    p.price,
    COUNT(DISTINCT oi.shopify_order_id) as times_ordered,
    COALESCE(SUM(oi.quantity), 0) as units_sold,
    COALESCE(SUM(oi.quantity * oi.price), 0) as total_revenue
FROM products p
LEFT JOIN order_items oi ON oi.store_id = p.store_id AND oi.shopify_product_id = p.shopify_product_id
GROUP BY p.store_id, p.id, p.title, p.price;

-- =====================================================
-- SAMPLE DATA FOR TESTING (Optional - Comment out in production)
-- =====================================================

-- Insert a test user (password: test123)
-- The hash is SHA256 of 'test123'
INSERT INTO users (email, password_hash, name) 
VALUES ('demo@xeno.com', 'ecd71870d1963316a97e3ac3408c9835ad8cf0f3c1bc703527c30265534f75ae', 'Demo User')
ON CONFLICT (email) DO NOTHING;

-- =====================================================
-- GRANT PERMISSIONS (if using Row Level Security)
-- =====================================================

-- Enable RLS if needed (optional for this demo)
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE products ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE events ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- SUCCESS! Your database schema is ready.
-- =====================================================
