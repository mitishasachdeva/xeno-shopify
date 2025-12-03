import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { statsApi, storeApi } from '../lib/api';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import {
  DollarSign, ShoppingCart, Users, Package, TrendingUp, TrendingDown,
  Calendar, RefreshCw, ArrowLeft, Loader2, Filter, ChevronDown,
  ShoppingBag, Eye, Clock, AlertTriangle
} from 'lucide-react';

const COLORS = ['#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e'];

const Dashboard = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const storeId = searchParams.get('storeId');

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [store, setStore] = useState(null);
  const [dateRange, setDateRange] = useState('30d');
  const [customDateRange, setCustomDateRange] = useState({
    start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });

  // Data states
  const [overview, setOverview] = useState(null);
  const [revenueTrend, setRevenueTrend] = useState([]);
  const [topCustomers, setTopCustomers] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [orderStatus, setOrderStatus] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [events, setEvents] = useState({ events: [], counts: [] });

  useEffect(() => {
    if (!storeId) {
      navigate('/stores');
      return;
    }
    fetchAllData();
  }, [storeId, dateRange, customDateRange]);

  const getDateParams = () => {
    const end = new Date();
    let start;
    
    switch (dateRange) {
      case '7d':
        start = subDays(end, 7);
        break;
      case '30d':
        start = subDays(end, 30);
        break;
      case '90d':
        start = subDays(end, 90);
        break;
      case 'month':
        start = startOfMonth(end);
        break;
      case 'custom':
        return {
          startDate: customDateRange.start,
          endDate: customDateRange.end
        };
      default:
        start = subDays(end, 30);
    }
    
    return {
      startDate: format(start, 'yyyy-MM-dd'),
      endDate: format(end, 'yyyy-MM-dd')
    };
  };

  const fetchAllData = async () => {
    setLoading(true);
    const dateParams = getDateParams();

    try {
      // Fetch store info
      const storesRes = await storeApi.getStores();
      const currentStore = storesRes.data.stores.find(s => s.id === parseInt(storeId));
      setStore(currentStore);

      // Fetch all data in parallel
      const [
        overviewRes,
        trendRes,
        customersRes,
        productsRes,
        statusRes,
        comparisonRes,
        ordersRes,
        eventsRes
      ] = await Promise.all([
        statsApi.getOverview(storeId, dateParams),
        statsApi.getRevenueTrend(storeId, { ...dateParams, groupBy: 'day' }),
        statsApi.getTopCustomers(storeId, { limit: 5 }),
        statsApi.getTopProducts(storeId, { limit: 5 }),
        statsApi.getOrderStatus(storeId),
        statsApi.getComparison(storeId),
        statsApi.getOrders(storeId, { ...dateParams, limit: 5 }),
        statsApi.getEvents(storeId, { limit: 10 })
      ]);

      setOverview(overviewRes.data);
      setRevenueTrend(trendRes.data.trend);
      setTopCustomers(customersRes.data.customers);
      setTopProducts(productsRes.data.products);
      setOrderStatus(statusRes.data.statusDistribution);
      setComparison(comparisonRes.data);
      setRecentOrders(ordersRes.data.orders);
      setEvents(eventsRes.data);

    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await storeApi.syncStore(storeId);
      fetchAllData();
    } catch (error) {
      alert('Sync failed: ' + (error.response?.data?.error || error.message));
    } finally {
      setSyncing(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value || 0);
  };

  const formatNumber = (value) => {
    return new Intl.NumberFormat('en-US').format(value || 0);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto mb-4" />
          <p className="text-slate-500">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/stores')}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-slate-600" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-slate-900">{store?.shop_name}</h1>
                <p className="text-sm text-slate-500">
                  Last synced: {store?.last_sync_at 
                    ? format(new Date(store.last_sync_at), 'MMM d, h:mm a') 
                    : 'Never'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Date Range Selector */}
              <div className="flex items-center gap-2 bg-slate-100 rounded-lg p-1">
                {['7d', '30d', '90d', 'month'].map((range) => (
                  <button
                    key={range}
                    onClick={() => setDateRange(range)}
                    className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                      dateRange === range
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {range === '7d' && '7 Days'}
                    {range === '30d' && '30 Days'}
                    {range === '90d' && '90 Days'}
                    {range === 'month' && 'This Month'}
                  </button>
                ))}
              </div>

              <button
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync Now'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <MetricCard
            title="Total Revenue"
            value={formatCurrency(overview?.totalRevenue)}
            icon={DollarSign}
            trend={comparison?.growth.revenue}
            color="indigo"
          />
          <MetricCard
            title="Total Orders"
            value={formatNumber(overview?.totalOrders)}
            icon={ShoppingCart}
            trend={comparison?.growth.orders}
            color="emerald"
          />
          <MetricCard
            title="Total Customers"
            value={formatNumber(overview?.totalCustomers)}
            icon={Users}
            color="violet"
          />
          <MetricCard
            title="Avg. Order Value"
            value={formatCurrency(overview?.avgOrderValue)}
            icon={TrendingUp}
            color="amber"
          />
        </div>

        {/* Secondary Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Products</span>
              <Package className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {formatNumber(overview?.totalProducts)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Repeat Customer Rate</span>
              <Users className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {(overview?.repeatCustomerRate || 0).toFixed(1)}%
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Abandoned Carts</span>
              <AlertTriangle className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {events.counts.find(c => c.event_type === 'cart_abandoned')?.count || 0}
            </p>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Revenue Trend Chart */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-6">Revenue Trend</h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrend}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis 
                    dataKey="date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    tickFormatter={(value) => {
                      const date = new Date(value);
                      return format(date, 'MMM d');
                    }}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      borderRadius: '12px', 
                      border: 'none', 
                      boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
                      padding: '12px 16px'
                    }}
                    formatter={(value) => [formatCurrency(value), 'Revenue']}
                    labelFormatter={(label) => format(new Date(label), 'MMM d, yyyy')}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="revenue" 
                    stroke="#6366f1" 
                    strokeWidth={2}
                    fillOpacity={1} 
                    fill="url(#colorRevenue)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Order Status Pie Chart */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-6">Order Status</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={orderStatus}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="count"
                    nameKey="status"
                  >
                    {orderStatus.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value, name) => [value, name]}
                    contentStyle={{ borderRadius: '12px', border: 'none' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 space-y-2">
              {orderStatus.slice(0, 4).map((status, index) => (
                <div key={status.status} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full" 
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-slate-600 capitalize">{status.status || 'Unknown'}</span>
                  </div>
                  <span className="font-medium text-slate-900">{status.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Performers Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Top Customers */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-900">Top 5 Customers by Spend</h3>
              <Users className="w-5 h-5 text-slate-400" />
            </div>
            <div className="space-y-4">
              {topCustomers.length === 0 ? (
                <p className="text-slate-500 text-center py-8">No customer data yet</p>
              ) : (
                topCustomers.map((customer, index) => (
                  <div key={customer.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-semibold text-sm ${
                        index === 0 ? 'bg-amber-500' :
                        index === 1 ? 'bg-slate-400' :
                        index === 2 ? 'bg-amber-700' :
                        'bg-slate-300'
                      }`}>
                        {index + 1}
                      </div>
                      <div>
                        <p className="font-medium text-slate-900">
                          {customer.first_name} {customer.last_name}
                        </p>
                        <p className="text-sm text-slate-500">{customer.email}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">
                        {formatCurrency(customer.calculated_spent || customer.total_spent)}
                      </p>
                      <p className="text-sm text-slate-500">{customer.orders_count} orders</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Top Products */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-900">Top Products by Revenue</h3>
              <Package className="w-5 h-5 text-slate-400" />
            </div>
            <div className="space-y-4">
              {topProducts.length === 0 ? (
                <p className="text-slate-500 text-center py-8">No product data yet</p>
              ) : (
                topProducts.map((product, index) => (
                  <div key={product.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600 font-semibold text-sm">
                        {index + 1}
                      </div>
                      <div className="max-w-[200px]">
                        <p className="font-medium text-slate-900 truncate">{product.title}</p>
                        <p className="text-sm text-slate-500">{formatCurrency(product.price)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">{formatCurrency(product.revenue)}</p>
                      <p className="text-sm text-slate-500">{product.units_sold} sold</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Recent Orders & Events */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Orders */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-900">Recent Orders</h3>
              <ShoppingBag className="w-5 h-5 text-slate-400" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-3 text-xs font-medium text-slate-500 uppercase">Order</th>
                    <th className="text-left py-3 text-xs font-medium text-slate-500 uppercase">Customer</th>
                    <th className="text-left py-3 text-xs font-medium text-slate-500 uppercase">Status</th>
                    <th className="text-right py-3 text-xs font-medium text-slate-500 uppercase">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-8 text-slate-500">
                        No orders yet
                      </td>
                    </tr>
                  ) : (
                    recentOrders.map((order) => (
                      <tr key={order.id} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="py-3">
                          <span className="font-medium text-slate-900">#{order.order_number}</span>
                        </td>
                        <td className="py-3">
                          <span className="text-slate-600 text-sm">{order.email}</span>
                        </td>
                        <td className="py-3">
                          <StatusBadge status={order.financial_status} />
                        </td>
                        <td className="py-3 text-right">
                          <span className="font-medium text-slate-900">
                            {formatCurrency(order.total_price)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Events */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-900">Recent Events</h3>
              <Clock className="w-5 h-5 text-slate-400" />
            </div>
            <div className="space-y-3">
              {events.events.length === 0 ? (
                <p className="text-slate-500 text-center py-8">No events tracked yet</p>
              ) : (
                events.events.slice(0, 6).map((event) => (
                  <div 
                    key={event.id} 
                    className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <EventIcon type={event.event_type} />
                      <div>
                        <p className="font-medium text-slate-900 text-sm capitalize">
                          {event.event_type.replace('_', ' ')}
                        </p>
                        <p className="text-xs text-slate-500">{event.email || 'Unknown'}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-slate-900 text-sm">
                        {formatCurrency(event.total_price)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {format(new Date(event.created_at), 'MMM d, h:mm a')}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Helper Components
const MetricCard = ({ title, value, icon: Icon, trend, color }) => {
  const colorClasses = {
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    violet: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600'
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 card-hover">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm font-medium text-slate-500">{title}</span>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colorClasses[color]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <p className="text-3xl font-bold text-slate-900">{value}</p>
      {trend !== undefined && (
        <div className={`flex items-center gap-1 mt-2 text-sm ${
          trend >= 0 ? 'text-emerald-600' : 'text-red-500'
        }`}>
          {trend >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          <span>{Math.abs(trend).toFixed(1)}% vs last period</span>
        </div>
      )}
    </div>
  );
};

const StatusBadge = ({ status }) => {
  const statusColors = {
    paid: 'bg-emerald-100 text-emerald-700',
    pending: 'bg-amber-100 text-amber-700',
    refunded: 'bg-red-100 text-red-700',
    partially_refunded: 'bg-orange-100 text-orange-700',
    voided: 'bg-slate-100 text-slate-700'
  };

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${
      statusColors[status] || 'bg-slate-100 text-slate-700'
    }`}>
      {status || 'Unknown'}
    </span>
  );
};

const EventIcon = ({ type }) => {
  const icons = {
    order_created: { icon: ShoppingCart, color: 'text-emerald-600 bg-emerald-100' },
    checkout_started: { icon: Eye, color: 'text-blue-600 bg-blue-100' },
    cart_abandoned: { icon: AlertTriangle, color: 'text-amber-600 bg-amber-100' }
  };

  const { icon: Icon, color } = icons[type] || { icon: Clock, color: 'text-slate-600 bg-slate-100' };

  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
      <Icon className="w-4 h-4" />
    </div>
  );
};

export default Dashboard;
