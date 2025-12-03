# Xeno Analytics - Shopify Data Ingestion & Insights Service

A multi-tenant platform for syncing Shopify store data and visualizing business insights.

![Dashboard Preview](https://via.placeholder.com/800x400?text=Xeno+Analytics+Dashboard)

## 🚀 Features

- **Multi-Tenant Architecture**: Connect and manage multiple Shopify stores
- **Data Ingestion**: Sync customers, orders, products from Shopify
- **Real-time Webhooks**: Automatic updates when orders are placed
- **Beautiful Dashboard**: Modern UI with interactive charts
- **Email Authentication**: Secure user registration and login
- **Date Filtering**: Analyze data by custom date ranges
- **Top Performers**: See top customers and products by revenue

## 📁 Project Structure

```
xeno-rpo/
├── xeno-backend/        # Express.js API server
│   ├── api/
│   │   └── index.js     # Main server file
│   ├── schema.sql       # Database schema for Supabase
│   └── package.json
│
├── xeno-frontend/       # React + Vite frontend
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── lib/
│   └── package.json
│
└── DOCUMENTATION.md     # Full technical documentation
```

## 🛠️ Quick Start

### 1. Database Setup (Supabase)

1. Create a [Supabase](https://supabase.com) project
2. Go to SQL Editor
3. Copy and run contents of `xeno-backend/schema.sql`
4. Copy your connection string

### 2. Backend Setup

```bash
cd xeno-backend
npm install

# Create .env file
echo 'DATABASE_URL="your_supabase_connection_string"' > .env
echo 'PORT=4000' >> .env

npm start
```

### 3. Frontend Setup

```bash
cd xeno-frontend
npm install

# Create .env file
echo 'VITE_API_URL=http://localhost:4000' > .env

npm run dev
```

### 4. Access the App

- Frontend: http://localhost:5173
- Backend: http://localhost:4000
- Demo Login: `demo@xeno.com` / `test123`

## 🔗 Connecting Shopify

1. Create a [Shopify Development Store](https://partners.shopify.com)
2. Go to Settings → Apps → Develop apps
3. Create a custom app with these scopes:
   - `read_customers`
   - `read_orders`
   - `read_products`
4. Install the app and copy the Admin API access token
5. In Xeno, click "Add Store" and enter:
   - Shop name (without .myshopify.com)
   - Access token

## 📊 Dashboard Metrics

- **Total Revenue**: Sum of all order values
- **Total Orders**: Count of orders
- **Total Customers**: Unique customers
- **Avg Order Value**: Revenue / Orders
- **Top 5 Customers**: By total spend
- **Top 5 Products**: By revenue generated
- **Revenue Trend**: Daily revenue chart
- **Order Status**: Pie chart distribution

## 🚀 Deployment

### Backend (Render)

1. Create new Web Service on [Render](https://render.com)
2. Connect your GitHub repo
3. Set environment variables
4. Deploy!

### Frontend (Vercel)

1. Connect repo to [Vercel](https://vercel.com)
2. Set `VITE_API_URL` to your Render URL
3. Deploy!

## 📖 Documentation

See [DOCUMENTATION.md](./DOCUMENTATION.md) for:
- Architecture diagrams
- API reference
- Data models
- Production checklist

## 🧪 Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Recharts, React Router
- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL (Supabase)
- **Icons**: Lucide React
- **Dates**: date-fns

---

Built with ❤️ for Xeno Assignment
