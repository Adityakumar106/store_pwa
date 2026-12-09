import { useEffect, useState } from 'react';
import { Trash2, FileText, LogOut, Megaphone, Pencil, Check, X } from 'lucide-react';
import { API_URL, apiFetch } from './api';

const CATEGORIES = [
  'Staples & Grains',
  'Oil & Masala',
  'Dairy & Bakery',
  'Snacks & Biscuits',
  'Beverages',
  'Personal Care',
  'Household',
  'General',
];

export default function Admin() {
  const [token, setToken] = useState(localStorage.getItem('admin_token') || '');
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [products, setProducts] = useState([]);
  const [offers, setOffers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ribbonText, setRibbonText] = useState('');
  const [tab, setTab] = useState('orders');

  // Add Product Form
  const [prodForm, setProdForm] = useState({
    name: '',
    price: '',
    mrp: '',
    unit: '1 kg',
    category: CATEGORIES[0],
    bulk_min_qty: '',
    bulk_price: '',
    image: null,
  });

  // Inline Edit Product State
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});

  // Add Offer Form
  const [offerForm, setOfferForm] = useState({
    title: '',
    min_cart_value: '',
    reward_product_id: '',
    offer_price: '0',
  });

  const authHeaders = { Authorization: `Bearer ${token}` };

  const loadAdminData = async () => {
    if (!token) return;
    const [p, o, off, ann] = await Promise.all([
      apiFetch('/api/products'),
      apiFetch('/api/admin/orders', { headers: authHeaders }),
      apiFetch('/api/offers'),
      apiFetch('/api/announcement').catch(() => ({ text: '' })),
    ]);
    setProducts(p);
    setOrders(o);
    setOffers(off);
    setRibbonText(ann.text || '');
  };

  useEffect(() => {
    loadAdminData().catch(() => {
      localStorage.removeItem('admin_token');
      setToken('');
    });
  }, [token]);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const data = await apiFetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creds),
      });
      localStorage.setItem('admin_token', data.access_token);
      setToken(data.access_token);
    } catch (err) {
      alert(err.message);
    }
  };

  const saveRibbon = async () => {
    await apiFetch('/api/admin/announcement', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: ribbonText }),
    });
    alert('Announcement ribbon updated!');
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('name', prodForm.name);
    formData.append('price', prodForm.price);
    formData.append('unit', prodForm.unit);
    formData.append('category', prodForm.category);
    if (prodForm.mrp) formData.append('mrp', prodForm.mrp);
    if (prodForm.bulk_min_qty) formData.append('bulk_min_qty', prodForm.bulk_min_qty);
    if (prodForm.bulk_price) formData.append('bulk_price', prodForm.bulk_price);
    if (prodForm.image) formData.append('image', prodForm.image);

    await apiFetch('/api/admin/products', {
      method: 'POST',
      headers: authHeaders,
      body: formData,
    });
    setProdForm({
      name: '',
      price: '',
      mrp: '',
      unit: '1 kg',
      category: CATEGORIES[0],
      bulk_min_qty: '',
      bulk_price: '',
      image: null,
    });
    loadAdminData();
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setEditForm({
      price: p.price,
      mrp: p.mrp || '',
      bulk_min_qty: p.bulk_min_qty || '',
      bulk_price: p.bulk_price || '',
    });
  };

  const saveEdit = async (id) => {
    await apiFetch(`/api/admin/products/${id}`, {
      method: 'PATCH',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        price: Number(editForm.price),
        mrp: editForm.mrp ? Number(editForm.mrp) : null,
        bulk_min_qty: editForm.bulk_min_qty ? Number(editForm.bulk_min_qty) : 0,
        bulk_price: editForm.bulk_price ? Number(editForm.bulk_price) : null,
      }),
    });
    setEditingId(null);
    loadAdminData();
  };

  const toggleStock = async (p) => {
    await apiFetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ in_stock: !p.in_stock }),
    });
    loadAdminData();
  };

  const deleteProduct = async (id) => {
    if (!confirm('Delete this product?')) return;
    await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE', headers: authHeaders });
    loadAdminData();
  };

  const handleAddOffer = async (e) => {
    e.preventDefault();
    await apiFetch('/api/admin/offers', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify(offerForm),
    });
    setOfferForm({ title: '', min_cart_value: '', reward_product_id: '', offer_price: '0' });
    loadAdminData();
  };

  const deleteOffer = async (id) => {
    await apiFetch(`/api/admin/offers/${id}`, { method: 'DELETE', headers: authHeaders });
    loadAdminData();
  };

  const updateStatus = async (orderId, status) => {
    await apiFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    loadAdminData();
  };

  if (!token) {
    return (
      <form
        onSubmit={handleLogin}
        className="mx-auto max-w-sm space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs"
      >
        <h2 className="text-lg font-extrabold">SK Groceries Admin</h2>
        <input
          placeholder="Admin Username / Email"
          value={creds.username}
          onChange={(e) => setCreds({ ...creds, username: e.target.value })}
          required
          className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0C831F]"
        />
        <input
          type="password"
          placeholder="Password"
          value={creds.password}
          onChange={(e) => setCreds({ ...creds, password: e.target.value })}
          required
          className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0C831F]"
        />
        <button
          type="submit"
          className="w-full rounded-xl bg-[#0C831F] py-2.5 text-sm font-bold text-white hover:bg-[#096b18]"
        >
          Login
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      {/* Announcement Ribbon Editor */}
      <div className="flex flex-col gap-2 rounded-2xl border border-neutral-200 bg-[#F8F8F8] p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-xs font-extrabold text-neutral-800">
          <Megaphone className="h-4 w-4 text-[#0C831F]" />
          <span>Announcement Ribbon:</span>
        </div>
        <input
          placeholder="e.g. Fresh mangoes in stock! (Leave empty to hide)"
          value={ribbonText}
          onChange={(e) => setRibbonText(e.target.value)}
          className="flex-1 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0C831F]"
        />
        <button
          onClick={saveRibbon}
          className="rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-bold text-white hover:bg-[#096b18]"
        >
          Save Ribbon
        </button>
      </div>

      {/* Admin Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {[
            { id: 'orders', label: `Orders (${orders.length})` },
            { id: 'products', label: `Products (${products.length})` },
            { id: 'offers', label: `Offers (${offers.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-[#0C831F] text-white shadow-xs'
                  : 'border border-neutral-200 bg-white text-neutral-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            localStorage.removeItem('admin_token');
            setToken('');
          }}
          className="flex items-center gap-1 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-600 hover:text-red-600"
        >
          <LogOut className="h-3.5 w-3.5" /> Logout
        </button>
      </div>

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 && (
            <p className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
              No orders placed yet.
            </p>
          )}
          {orders.map((o) => (
            <div
              key={o.id}
              className="space-y-2 rounded-2xl border border-neutral-200 bg-white p-4"
            >
              <div className="flex items-center justify-between">
                <strong className="text-sm">
                  {o.order_code} — ₹{o.total_amount}
                </strong>
                <span className="rounded-full bg-[#F8CB46] px-2.5 py-0.5 text-[11px] font-extrabold text-neutral-900">
                  {o.fulfillment_type.toUpperCase()}
                </span>
              </div>
              <p className="text-xs font-semibold text-neutral-700">
                {o.customer_name} • {o.phone}
              </p>
              <p className="text-xs text-neutral-500">{o.address}</p>
              <ul className="list-disc pl-4 text-xs text-neutral-700">
                {o.items.map((it, idx) => (
                  <li key={idx}>
                    {it.product_name} × {it.quantity} (₹{it.unit_price})
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between pt-2">
                <select
                  value={o.status}
                  onChange={(e) => updateStatus(o.id, e.target.value)}
                  className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option>Placed</option>
                  <option>Packed</option>
                  <option>Ready for Pickup</option>
                  <option>Out for Delivery</option>
                  <option>Completed</option>
                </select>
                <a
                  href={`${API_URL}/api/orders/${o.order_code}/bill`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-xs font-bold text-[#0C831F] hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" /> View Bill
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PRODUCTS TAB */}
      {tab === 'products' && (
        <div className="grid gap-5 md:grid-cols-2">
          <form
            onSubmit={handleAddProduct}
            className="h-fit space-y-3 rounded-2xl border border-neutral-200 bg-white p-4"
          >
            <h3 className="text-sm font-extrabold">Add New Product</h3>
            <input
              placeholder="Product Name (e.g. Surf Excel 500g)"
              value={prodForm.name}
              onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
              required
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Selling Price (₹)"
                value={prodForm.price}
                onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
                required
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Old Price / MRP (optional)"
                value={prodForm.mrp}
                onChange={(e) => setProdForm({ ...prodForm, mrp: e.target.value })}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Unit (e.g. 500 g, 1 kg)"
                value={prodForm.unit}
                onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}
                required
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
              />
              <select
                value={prodForm.category}
                onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="rounded-xl bg-[#FFFBEB] p-2.5 space-y-2 border border-[#F8CB46]">
              <p className="text-[11px] font-extrabold text-neutral-800">
                Bulk Buy Deal (Optional)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Min Qty (e.g. 4)"
                  value={prodForm.bulk_min_qty}
                  onChange={(e) => setProdForm({ ...prodForm, bulk_min_qty: e.target.value })}
                  className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="Bulk Price / pack (e.g. 70)"
                  value={prodForm.bulk_price}
                  onChange={(e) => setProdForm({ ...prodForm, bulk_price: e.target.value })}
                  className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setProdForm({ ...prodForm, image: e.target.files[0] })}
              className="w-full text-xs text-neutral-600"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0C831F] py-2.5 text-sm font-bold text-white hover:bg-[#096b18]"
            >
              Upload Product
            </button>
          </form>

          <div className="space-y-2">
            {products.length === 0 && (
              <button
                onClick={async () => {
                  await apiFetch('/api/admin/seed', { method: 'POST', headers: authHeaders });
                  loadAdminData();
                }}
                className="w-full rounded-xl bg-[#F8CB46] py-2.5 text-xs font-extrabold text-neutral-900 hover:bg-amber-400"
              >
                + Load 8 Sample SK Groceries Products
              </button>
            )}

            {products.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-neutral-200 bg-white p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold">{p.name}</p>
                    <p className="text-xs text-neutral-500">
                      {p.category} • {p.unit} • ₹{p.price}
                      {p.mrp ? ` (MRP ₹${p.mrp})` : ''}
                      {p.bulk_min_qty > 0 && p.bulk_price
                        ? ` • Bulk: ${p.bulk_min_qty}+ @ ₹${p.bulk_price}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => startEdit(p)}
                      title="Edit Price / Bulk"
                      className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => toggleStock(p)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        p.in_stock
                          ? 'bg-emerald-100 text-[#0C831F]'
                          : 'bg-neutral-200 text-neutral-600'
                      }`}
                    >
                      {p.in_stock ? 'In Stock' : 'Out'}
                    </button>
                    <button
                      onClick={() => deleteProduct(p.id)}
                      className="rounded-lg p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {editingId === p.id && (
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-neutral-50 p-2.5 pt-2">
                    <input
                      type="number"
                      placeholder="Price (₹)"
                      value={editForm.price}
                      onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                      className="rounded border border-neutral-200 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="MRP (₹)"
                      value={editForm.mrp}
                      onChange={(e) => setEditForm({ ...editForm, mrp: e.target.value })}
                      className="rounded border border-neutral-200 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Bulk Min Qty"
                      value={editForm.bulk_min_qty}
                      onChange={(e) => setEditForm({ ...editForm, bulk_min_qty: e.target.value })}
                      className="rounded border border-neutral-200 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Bulk Price (₹)"
                      value={editForm.bulk_price}
                      onChange={(e) => setEditForm({ ...editForm, bulk_price: e.target.value })}
                      className="rounded border border-neutral-200 bg-white px-2 py-1 text-xs"
                    />
                    <button
                      onClick={() => saveEdit(p.id)}
                      className="flex items-center justify-center gap-1 rounded bg-[#0C831F] py-1.5 text-xs font-bold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="flex items-center justify-center gap-1 rounded border border-neutral-200 bg-white py-1.5 text-xs font-bold text-neutral-600"
                    >
                      <X className="h-3.5 w-3.5" /> Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OFFERS TAB */}
      {tab === 'offers' && (
        <div className="grid gap-5 md:grid-cols-2">
          <form
            onSubmit={handleAddOffer}
            className="h-fit space-y-3 rounded-2xl border border-neutral-200 bg-white p-4"
          >
            <h3 className="text-sm font-extrabold">Create Tiered Offer</h3>
            <input
              placeholder="Title (e.g. Sugar 1kg @ Rs. 30)"
              value={offerForm.title}
              onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
              required
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Min Cart Value (e.g. 1300)"
              value={offerForm.min_cart_value}
              onChange={(e) => setOfferForm({ ...offerForm, min_cart_value: e.target.value })}
              required
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />
            <select
              value={offerForm.reward_product_id}
              onChange={(e) => setOfferForm({ ...offerForm, reward_product_id: e.target.value })}
              required
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            >
              <option value="">Select Reward Product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit}) — ₹{p.price}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Offer Price (0 for FREE)"
              value={offerForm.offer_price}
              onChange={(e) => setOfferForm({ ...offerForm, offer_price: e.target.value })}
              required
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0C831F] py-2.5 text-sm font-bold text-white hover:bg-[#096b18]"
            >
              Save Offer
            </button>
          </form>

          <div className="space-y-2">
            {offers.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between rounded-xl border border-[#F8CB46] bg-[#FFFBEB] p-3"
              >
                <div>
                  <p className="text-sm font-bold text-neutral-900">{o.title}</p>
                  <p className="text-xs text-neutral-600">
                    Min ₹{o.min_cart_value} • Price:{' '}
                    {o.offer_price === 0 ? 'FREE' : `₹${o.offer_price}`}
                  </p>
                </div>
                <button
                  onClick={() => deleteOffer(o.id)}
                  className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}