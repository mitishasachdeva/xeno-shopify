import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { storeApi } from '../lib/api';
import { 
  Store, Plus, RefreshCw, Clock, ArrowRight, 
  Loader2, X, CheckCircle, AlertCircle, Sparkles 
} from 'lucide-react';
import { format } from 'date-fns';

const Stores = () => {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [syncing, setSyncing] = useState(null);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [formData, setFormData] = useState({ shopName: '', accessToken: '' });
  const [formError, setFormError] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    fetchStores();
  }, []);

  const fetchStores = async () => {
    try {
      const res = await storeApi.getStores();
      setStores(res.data.stores);
    } catch (error) {
      console.error('Failed to fetch stores:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await storeApi.seedDemo();
      alert(`✅ Demo data created!\n\n📊 ${res.data.data.customers} customers\n📦 ${res.data.data.products} products\n🛒 ${res.data.data.orders} orders\n📈 ${res.data.data.events} events`);
      fetchStores();
    } catch (error) {
      alert('Failed to create demo data: ' + (error.response?.data?.error || error.message));
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleAddStore = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormLoading(true);

    try {
      await storeApi.createStore(formData);
      setShowModal(false);
      setFormData({ shopName: '', accessToken: '' });
      fetchStores();
    } catch (error) {
      setFormError(error.response?.data?.error || 'Failed to add store');
    } finally {
      setFormLoading(false);
    }
  };

  const handleSync = async (storeId) => {
    setSyncing(storeId);
    try {
      await storeApi.syncStore(storeId);
      fetchStores();
    } catch (error) {
      alert('Sync failed: ' + (error.response?.data?.error || error.message));
    } finally {
      setSyncing(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Your Stores</h1>
              <p className="text-slate-500 mt-1">Manage your connected Shopify stores</p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors shadow-sm"
            >
              <Plus className="w-5 h-5" />
              Add Store
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {stores.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Store className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No stores connected</h3>
            <p className="text-slate-500 mb-6 max-w-sm mx-auto">
              Connect your Shopify store to start syncing data and viewing insights.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                onClick={handleSeedDemo}
                disabled={seedingDemo}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-xl transition-all shadow-lg shadow-indigo-500/25 disabled:opacity-50"
              >
                {seedingDemo ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Sparkles className="w-5 h-5" />
                )}
                {seedingDemo ? 'Creating Demo...' : 'Create Demo Store'}
              </button>
              <button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white border-2 border-slate-200 hover:border-indigo-300 text-slate-700 font-medium rounded-xl transition-colors"
              >
                <Plus className="w-5 h-5" />
                Connect Real Store
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-4">
              💡 No Shopify store? Click "Create Demo Store" to populate with sample data
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {stores.map((store) => (
              <div
                key={store.id}
                className="bg-white rounded-xl border border-slate-200 p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-gradient-to-br from-green-400 to-emerald-500 rounded-xl flex items-center justify-center">
                      <Store className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{store.shop_name}</h3>
                      <div className="flex items-center gap-3 text-sm text-slate-500">
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {store.last_sync_at 
                            ? `Last synced ${format(new Date(store.last_sync_at), 'MMM d, yyyy h:mm a')}`
                            : 'Never synced'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleSync(store.id)}
                      disabled={syncing === store.id}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncing === store.id ? 'animate-spin' : ''}`} />
                      {syncing === store.id ? 'Syncing...' : 'Sync Now'}
                    </button>
                    <button
                      onClick={() => navigate(`/dashboard?storeId=${store.id}`)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors"
                    >
                      View Dashboard
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Store Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 animate-fade-in">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-slate-900">Connect Shopify Store</h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                {formError}
              </div>
            )}

            <form onSubmit={handleAddStore} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Shop Name
                </label>
                <input
                  type="text"
                  value={formData.shopName}
                  onChange={(e) => setFormData({ ...formData, shopName: e.target.value })}
                  className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="your-store-name"
                  required
                />
                <p className="text-xs text-slate-500 mt-1">
                  Enter without .myshopify.com (e.g., "my-store")
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Admin API Access Token
                </label>
                <input
                  type="password"
                  value={formData.accessToken}
                  onChange={(e) => setFormData({ ...formData, accessToken: e.target.value })}
                  className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="shpat_xxxxxxxxxxxxx"
                  required
                />
                <p className="text-xs text-slate-500 mt-1">
                  Get this from Shopify Admin → Settings → Apps → Develop apps
                </p>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-3 border border-slate-300 text-slate-700 font-medium rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="flex-1 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {formLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5" />
                      Connect Store
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Stores;
