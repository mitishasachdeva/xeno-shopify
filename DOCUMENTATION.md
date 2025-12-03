# Xeno Shopify Data Ingestion & Insights Service

## Documentation

---

## 1. Assumptions Made

### Business Assumptions
- Each user can manage multiple Shopify stores (multi-tenant architecture)
- Data sync is triggered manually or via webhooks (not continuous real-time)
- Historical data is retained indefinitely for analytics
- Currency is assumed to be USD for display purposes (can be extended)

### Technical Assumptions
- Using Shopify Admin REST API (2024-01 version)
- Access tokens are provided by users (Private App or Custom App tokens)
- PostgreSQL (Supabase) is used for data persistence
- Simple token-based authentication (can be upgraded to JWT/OAuth in production)
- Webhooks are verified but HMAC validation is simplified for demo

### Scope Limitations
- Cart abandonment data depends on Shopify plan access
- Real-time sync via webhooks requires public URL (deployed backend)
- Product images are not stored locally (only URLs)

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              FRONTEND                                    │
│                     (React + Vite + Tailwind CSS)                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │   Login     │  │   Stores    │  │  Dashboard  │  │   Charts    │    │
│  │   Page      │  │   Manager   │  │   Analytics │  │  (Recharts) │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ REST API
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                              BACKEND                                     │
│                     (Node.js + Express.js)                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │    Auth     │  │   Shopify   │  │   Stats     │  │  Webhooks   │    │
│  │  Middleware │  │   Sync API  │  │   APIs      │  │  Handlers   │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ SQL Queries
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                            DATABASE                                      │
│                     (PostgreSQL / Supabase)                             │
│  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ ┌─────────┐          │
│  │  users  │ │  stores  │ │ customers│ │ orders │ │ products│ │events│  │
│  └─────────┘ └──────────┘ └──────────┘ └────────┘ └─────────┘          │
└─────────────────────────────────────────────────────────────────────────┘
                                 ▲
                                 │ Webhooks
                                 │
┌─────────────────────────────────────────────────────────────────────────┐
│                         SHOPIFY STORE                                    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Customers  │  │   Orders    │  │  Products   │  │  Checkouts  │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **User Authentication**: User registers/logs in → receives JWT-like token
2. **Store Connection**: User adds Shopify store with access token
3. **Data Sync**: Manual trigger or webhook → Fetch from Shopify API → Store in DB
4. **Analytics**: Dashboard queries DB for aggregated insights
5. **Real-time Updates**: Webhooks push new orders/customers to backend

---

## 3. APIs and Data Models

### Authentication APIs

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/register` | POST | Create new user account |
| `/api/auth/login` | POST | Login and get token |
| `/api/auth/me` | GET | Get current user info |

### Store Management APIs

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/stores` | GET | List user's connected stores |
| `/api/stores` | POST | Connect new Shopify store |
| `/api/sync/:storeId` | POST | Trigger full data sync |

### Analytics/Stats APIs

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/stats/:storeId/overview` | GET | Total revenue, orders, customers |
| `/api/stats/:storeId/revenue-trend` | GET | Revenue over time (for charts) |
| `/api/stats/:storeId/top-customers` | GET | Top 5 customers by spend |
| `/api/stats/:storeId/top-products` | GET | Top 5 products by revenue |
| `/api/stats/:storeId/orders` | GET | Orders list with filtering |
| `/api/stats/:storeId/order-status` | GET | Order status distribution |
| `/api/stats/:storeId/events` | GET | Custom events (cart abandoned, etc.) |
| `/api/stats/:storeId/comparison` | GET | Period-over-period comparison |

### Webhook Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/webhooks/orders/create` | POST | Handle new order from Shopify |
| `/api/webhooks/customers/create` | POST | Handle new customer |
| `/api/webhooks/checkouts/create` | POST | Track checkout started events |

### Data Models

#### Users
```sql
- id (PK)
- email (unique)
- password_hash
- name
- created_at
```

#### Stores (Tenants)
```sql
- id (PK)
- user_id (FK → users)
- shop_name
- access_token
- last_sync_at
```

#### Customers
```sql
- id (PK)
- store_id (FK → stores) -- MULTI-TENANT KEY
- shopify_customer_id
- email, first_name, last_name
- total_spent, orders_count
```

#### Orders
```sql
- id (PK)
- store_id (FK → stores) -- MULTI-TENANT KEY
- shopify_order_id
- shopify_customer_id
- total_price, subtotal_price, total_tax
- financial_status, fulfillment_status
```

#### Products
```sql
- id (PK)
- store_id (FK → stores) -- MULTI-TENANT KEY
- shopify_product_id
- title, vendor, price, inventory_quantity
```

#### Events
```sql
- id (PK)
- store_id (FK → stores)
- event_type ('cart_abandoned', 'checkout_started', etc.)
- metadata (JSONB)
```

---

## 4. Next Steps to Productionize

### Security Enhancements
- [ ] Replace simple token auth with proper JWT + refresh tokens
- [ ] Implement bcrypt for password hashing (instead of SHA256)
- [ ] Add rate limiting to prevent API abuse
- [ ] Implement proper HMAC verification for Shopify webhooks
- [ ] Add CORS restrictions for production domains
- [ ] Use environment-based secrets management (AWS Secrets Manager, etc.)

### Scalability Improvements
- [ ] Add Redis caching for frequently accessed stats
- [ ] Implement connection pooling for database
- [ ] Add queue system (Bull/RabbitMQ) for async sync jobs
- [ ] Implement pagination cursors for large datasets
- [ ] Add database read replicas for analytics queries

### Feature Additions
- [ ] OAuth2 flow for Shopify app installation (instead of access tokens)
- [ ] Scheduled auto-sync (every 15 minutes via cron job)
- [ ] Email notifications for key events
- [ ] Export data to CSV/Excel
- [ ] Custom date range comparisons
- [ ] Cohort analysis and customer segmentation
- [ ] Predictive analytics (churn prediction, LTV forecasting)

### DevOps & Monitoring
- [ ] Add comprehensive logging (Winston/Pino)
- [ ] Implement error tracking (Sentry)
- [ ] Add APM monitoring (New Relic/Datadog)
- [ ] Set up CI/CD pipeline
- [ ] Add health check endpoints
- [ ] Database backup automation

### Multi-Tenant Enhancements
- [ ] Row-level security in PostgreSQL
- [ ] Tenant-specific rate limits
- [ ] Usage billing/metering
- [ ] Tenant data export/deletion (GDPR compliance)

---

## Deployment Instructions

### Backend (Render/Railway)

1. Create new Web Service
2. Connect GitHub repository
3. Set environment variables:
   - `DATABASE_URL` = Your Supabase connection string
   - `PORT` = 4000
4. Build command: `npm install`
5. Start command: `npm start`

### Frontend (Vercel)

1. Connect GitHub repository
2. Set environment variable:
   - `VITE_API_URL` = Your deployed backend URL
3. Build command: `npm run build`
4. Output directory: `dist`

### Database (Supabase)

1. Create new project
2. Go to SQL Editor
3. Run the `schema.sql` file contents
4. Copy connection string to backend `.env`

---

## Tech Stack Summary

| Component | Technology |
|-----------|------------|
| Frontend | React 18, Vite, Tailwind CSS, Recharts |
| Backend | Node.js, Express.js |
| Database | PostgreSQL (Supabase) |
| Auth | Token-based (base64 encoded payload) |
| Charts | Recharts |
| Icons | Lucide React |
| Date Handling | date-fns |

---

*Built for Xeno Assignment - Shopify Data Ingestion & Insights Service*
