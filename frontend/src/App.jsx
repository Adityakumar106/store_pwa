import { useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Search,
  Package,
  ShieldCheck,
  Tag,
  Truck,
  Store,
  Plus,
  Minus,
  FileText,
  CheckCircle2,
  Share2,
  MapPin,
  Phone,
  Clock,
  Download,
} from 'lucide-react';
import { API_URL, apiFetch } from './api';
import Admin from './Admin';

const DELIVERY_MIN = 900;
const STORE_INFO = {
  name: 'SK Groceries',
  address: 'Netur pahadi dumka Jharkhand',
  phone: 'We will call after order or connect',
  hours: 'Open Daily: 7:00 AM – 8:00 PM',
};

export default function App() {
  const [view, setView] = useState('shop'); // shop | bulk | cart | track | admin
  const [products, setProducts] = useState([]);
  const [offers, setOffers] = useState([]);
  const [announcement, setAnnouncement] = useState('');
  const [cart, setCart] = useState({});
  const [claimedOffers, setClaimedOffers] = useState([]);

  // Filtering
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // PWA Install Prompt
  const [installPrompt, setInstallPrompt] = useState(null);

  // Checkout state
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });
  const [fulfillment, setFulfillment] = useState('pickup');

  // Order tracking state
  const [savedCodes, setSavedCodes] = useState(() =>
    JSON.parse(localStorage.getItem('my_orders') || '[]')
  );
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [lookupCode, setLookupCode] = useState('');

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    apiFetch('/api/products').then(setProducts).catch(console.error);
    apiFetch('/api/offers').then(setOffers).catch(console.error);
    apiFetch('/api/announcement')
      .then((d) => setAnnouncement(d.text || ''))
      .catch(() => {});
  }, [view]);

  const handleInstallApp = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } else {
      alert(
        'To install SK Groceries:\n• Android/Chrome: Tap browser menu (⋮) → "Add to Home screen"\n• iPhone/Safari: Tap Share (↑) → "Add to Home Screen"'
      );
    }
  };

  const categories = useMemo(() => {
    const cats = new Set(products.map((p) => p.category || 'General'));
    return ['All', ...Array.from(cats)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (!p.in_stock) return false;
      const matchesCat =
        selectedCategory === 'All' || (p.category || 'General') === selectedCategory;
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.category || '').toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, search]);

  const bulkProducts = useMemo(() => {
    return products.filter((p) => p.in_stock && p.bulk_min_qty > 0 && p.bulk_price);
  }, [products]);

  const updateQty = (productId, delta) => {
    setCart((prev) => {
      const next = (prev[productId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const getUnitPrice = (p, qty) =>
    p.bulk_min_qty > 0 && p.bulk_price && qty >= p.bulk_min_qty ? p.bulk_price : p.price;

  const cartItems = Object.entries(cart)
    .map(([id, qty]) => {
      const product = products.find((p) => p.id === Number(id));
      return product ? { ...product, qty } : null;
    })
    .filter(Boolean);

  const totalItemCount = cartItems.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = cartItems.reduce(
    (sum, item) => sum + getUnitPrice(item, item.qty) * item.qty,
    0
  );
  const canDeliver = subtotal >= DELIVERY_MIN;
  const activeFulfillment = canDeliver ? fulfillment : 'pickup';
  const deliveryProgress = Math.min(100, Math.round((subtotal / DELIVERY_MIN) * 100));

  const offerTotal = offers
    .filter((o) => claimedOffers.includes(o.id) && subtotal >= o.min_cart_value)
    .reduce((sum, o) => sum + o.offer_price, 0);

  const grandTotal = subtotal + offerTotal;

  const toggleOffer = (offerId) => {
    setClaimedOffers((prev) =>
      prev.includes(offerId) ? prev.filter((id) => id !== offerId) : [...prev, offerId]
    );
  };

  const placeOrder = async (e) => {
    e.preventDefault();
    try {
      const order = await apiFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customer.name,
          phone: customer.phone,
          address: activeFulfillment === 'delivery' ? customer.address : '',
          fulfillment_type: activeFulfillment,
          items: cartItems.map((i) => ({ product_id: i.id, quantity: i.qty })),
          claimed_offer_ids: claimedOffers,
        }),
      });
      const updatedCodes = [
        order.order_code,
        ...savedCodes.filter((c) => c !== order.order_code),
      ];
      localStorage.setItem('my_orders', JSON.stringify(updatedCodes));
      setSavedCodes(updatedCodes);
      setTrackedOrder(order);
      setCart({});
      setClaimedOffers([]);
      setView('track');
    } catch (err) {
      alert(err.message);
    }
  };

  const fetchOrder = async (code) => {
    if (!code.trim()) return;
    try {
      const order = await apiFetch(`/api/orders/${code.trim()}`);
      setTrackedOrder(order);
    } catch {
      alert('Order not found');
    }
  };

  const shareOnWhatsApp = (order) => {
    const text = `Order ${order.order_code} placed at ${STORE_INFO.name}!\nMode: ${order.fulfillment_type.toUpperCase()}\nTotal (COD): ₹${order.total_amount}\nBill: ${API_URL}/api/orders/${order.order_code}/bill`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const statusSteps = (fulfillmentType) => [
    'Placed',
    'Packed',
    fulfillmentType === 'delivery' ? 'Out for Delivery' : 'Ready for Pickup',
    'Completed',
  ];

  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900">
      {/* Blinkit-Style Crisp White Header */}
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand Logo */}
          <button
            onClick={() => setView('shop')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8CB46] text-lg font-black text-[#0C831F] shadow-xs">
              SK
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-neutral-900 leading-none">
                SK <span className="text-[#0C831F]">Groceries</span>
              </h1>
              <p className="mt-0.5 text-[11px] font-medium text-neutral-500">
                Delivery ₹900+ • Free Store Pickup
              </p>
            </div>
          </button>

          {/* Search Bar (Desktop inline) */}
          {view === 'shop' && (
            <div className="relative order-3 w-full md:order-2 md:max-w-md md:flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder='Search "atta", "sugar", "milk"...'
                className="w-full rounded-xl border border-neutral-200 bg-[#F8F8F8] py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#0C831F] focus:bg-white"
              />
            </div>
          )}

          {/* Nav Actions */}
          <nav className="order-2 flex items-center gap-1.5 sm:gap-2 md:order-3">
            <button
              onClick={handleInstallApp}
              title="Install App"
              className="flex items-center gap-1 rounded-xl border border-neutral-200 bg-[#F8CB46]/25 px-2.5 py-2 text-xs font-bold text-neutral-900 hover:bg-[#F8CB46]/50"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Install App</span>
            </button>

            <button
              onClick={() => setView('bulk')}
              className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                view === 'bulk'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <Tag className="h-4 w-4 text-[#0C831F]" />
              <span>Bulk Buy</span>
            </button>

            <button
              onClick={() => setView('track')}
              className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                view === 'track'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <Package className="h-4 w-4" />
              <span className="hidden sm:inline">Track</span>
            </button>

            <button
              onClick={() => setView('admin')}
              className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                view === 'admin'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Admin</span>
            </button>

            <button
              onClick={() => setView('cart')}
              className="flex items-center gap-2 rounded-xl bg-[#0C831F] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#096b18]"
            >
              <ShoppingCart className="h-4 w-4" />
              {totalItemCount > 0 ? (
                <span>
                  {totalItemCount} • ₹{subtotal}
                </span>
              ) : (
                <span>My Cart</span>
              )}
            </button>
          </nav>
        </div>
      </header>
      <div className="bg-[#dedb39] px-4 py-2 text-center text-xs font-bold text-white">
        Delivery time 3pm to 6pm 
        </div>
      {/* Announcement Ribbon */}
      {announcement && (
        <div className="bg-[#38c9e2] px-4 py-2 text-center text-xs font-bold text-white">
          📢 {announcement}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24">
        {/* ================= SHOP VIEW ================= */}
        {view === 'shop' && (
          <div className="space-y-6">
            {/* Hero Promo Banner (Blinkit Yellow) */}
            <div className="rounded-2xl bg-gradient-to-r from-[#F8CB46] to-[#fde08d] p-5 text-neutral-900 shadow-xs">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <span className="inline-block rounded-md bg-[#0C831F] px-2 py-0.5 text-[11px] font-bold text-white">
                    CASH ON DELIVERY
                  </span>
                  <h2 className="mt-1.5 text-xl font-black sm:text-2xl">
                    Fresh Groceries from SK Groceries
                  </h2>
                  <p className="text-xs font-medium text-neutral-800 sm:text-sm">
                    Free Home Delivery on orders ₹900+ • Instant Store Pickup for all orders
                  </p>
                </div>
                {offers.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {offers.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-2 text-xs font-bold text-neutral-900 shadow-xs"
                      >
                        <Tag className="h-3.5 w-3.5 text-[#0C831F]" />
                        <span>
                          ₹{o.min_cart_value}+ → {o.title}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    selectedCategory === cat
                      ? 'bg-[#0C831F] text-white shadow-xs'
                      : 'border border-neutral-200 bg-[#F8F8F8] text-neutral-700 hover:border-[#0C831F]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Blinkit-Style Product Grid */}
            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-[#F8F8F8] p-10 text-center">
                <Store className="mx-auto mb-2 h-8 w-8 text-neutral-400" />
                <p className="font-bold text-neutral-700">No products listed yet</p>
                <p className="mt-1 text-xs text-neutral-500">
                  Go to Admin → Products → click "Load Sample Products" or add your own!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-3 transition hover:border-neutral-300 hover:shadow-sm"
                  >
                    <div>
                      <div className="relative mb-2.5 flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-[#F4F6FB]">
                        {p.image_url ? (
                          <img
                            src={`${API_URL}${p.image_url}`}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Store className="h-8 w-8 text-neutral-300" />
                        )}
                        {p.bulk_min_qty > 0 && p.bulk_price && (
                          <span className="absolute left-1.5 top-1.5 rounded bg-[#F8CB46] px-1.5 py-0.5 text-[10px] font-black text-neutral-900">
                            {p.bulk_min_qty}+ @ ₹{p.bulk_price}
                          </span>
                        )}
                      </div>
                      <span className="inline-block rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600">
                        {p.unit}
                      </span>
                      <h3 className="mt-1 line-clamp-2 text-sm font-bold text-neutral-900 leading-snug">
                        {p.name}
                      </h3>
                    </div>

                    <div className="mt-3 flex items-center justify-between pt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-sm font-extrabold text-neutral-900">
                          ₹{p.price}
                        </span>
                        {p.mrp && p.mrp > p.price && (
                          <span className="text-[11px] font-semibold text-neutral-400 line-through">
                            ₹{p.mrp}
                          </span>
                        )}
                      </div>

                      {cart[p.id] ? (
                        <div className="flex items-center gap-2 rounded-lg bg-[#0C831F] px-2 py-1 text-white">
                          <button onClick={() => updateQty(p.id, -1)}>
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-4 text-center text-xs font-bold">
                            {cart[p.id]}
                          </span>
                          <button onClick={() => updateQty(p.id, 1)}>
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => updateQty(p.id, 1)}
                          className="rounded-lg border border-[#0C831F] bg-[#F7FFF9] px-4 py-1 text-xs font-extrabold text-[#0C831F] transition hover:bg-[#0C831F] hover:text-white"
                        >
                          ADD
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= BULK BUY VIEW ================= */}
        {view === 'bulk' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-neutral-900 p-5 text-white">
              <span className="rounded bg-[#F8CB46] px-2 py-0.5 text-[11px] font-black text-neutral-900">
                WHOLESALE & BULK DEALS
              </span>
              <h2 className="mt-1.5 text-xl font-black">Buy More, Save More</h2>
              <p className="text-xs text-neutral-300">
                Add the minimum pack quantity to automatically unlock discounted bulk rates.
              </p>
            </div>

            {bulkProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-[#F8F8F8] p-10 text-center">
                <Tag className="mx-auto mb-2 h-8 w-8 text-neutral-400" />
                <p className="font-bold text-neutral-700">No bulk deals added yet</p>
                <p className="mt-1 text-xs text-neutral-500">
                  Admin can set "Bulk Min Qty" & "Bulk Price" when adding a product.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {bulkProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                          Min {p.bulk_min_qty} packs
                        </span>
                        <span className="text-xs text-neutral-500">Single: ₹{p.price}</span>
                      </div>
                      <h3 className="mt-2 text-base font-extrabold">{p.name}</h3>
                      <p className="text-xs text-neutral-500">{p.unit}</p>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-lg font-black text-[#0C831F]">
                          ₹{p.bulk_price} / pack
                        </span>
                        <span className="text-xs text-neutral-400 line-through">
                          ₹{p.price}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-neutral-600">
                        Pack of {p.bulk_min_qty} = ₹{p.bulk_price * p.bulk_min_qty} (Save ₹
                        {(p.price - p.bulk_price) * p.bulk_min_qty})
                      </p>
                    </div>

                    <button
                      onClick={() => updateQty(p.id, p.bulk_min_qty)}
                      className="mt-4 w-full rounded-xl bg-[#0C831F] py-2.5 text-xs font-extrabold text-white hover:bg-[#096b18]"
                    >
                      + Add {p.bulk_min_qty} Packs (₹{p.bulk_price * p.bulk_min_qty})
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= CART VIEW ================= */}
        {view === 'cart' && (
          <div className="mx-auto max-w-xl space-y-4">
            <div className="rounded-2xl border border-neutral-200 bg-[#F7FFF9] p-4">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="flex items-center gap-2 text-neutral-900">
                  <Truck className="h-4 w-4 text-[#0C831F]" />
                  {canDeliver
                    ? 'Home Delivery Unlocked!'
                    : `Add ₹${DELIVERY_MIN - subtotal} more for Home Delivery`}
                </span>
                <span className="text-xs text-neutral-600">
                  ₹{subtotal} / ₹{DELIVERY_MIN}
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-neutral-200">
                <div
                  className="h-full rounded-full bg-[#0C831F] transition-all duration-300"
                  style={{ width: `${deliveryProgress}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <h2 className="mb-3 text-base font-extrabold">Your Cart (COD)</h2>
              {cartItems.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm text-neutral-500">Your cart is empty.</p>
                  <button
                    onClick={() => setView('shop')}
                    className="mt-3 rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-bold text-white"
                  >
                    Start Shopping
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {cartItems.map((i) => {
                    const unitRate = getUnitPrice(i, i.qty);
                    const isBulk = unitRate !== i.price;
                    return (
                      <div key={i.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="text-sm font-bold">
                            {i.name}{' '}
                            {isBulk && (
                              <span className="rounded bg-[#F8CB46] px-1.5 py-0.5 text-[10px] font-black text-neutral-900">
                                BULK RATE
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {i.unit} • ₹{unitRate} each
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2 rounded-lg bg-[#0C831F] px-2 py-1 text-white">
                            <button onClick={() => updateQty(i.id, -1)}>
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-bold">{i.qty}</span>
                            <button onClick={() => updateQty(i.id, 1)}>
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="w-16 text-right text-sm font-extrabold">
                            ₹{unitRate * i.qty}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {offers.length > 0 && cartItems.length > 0 && (
              <div className="rounded-2xl border border-[#F8CB46] bg-[#FFFBEB] p-4">
                <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-extrabold text-neutral-900">
                  <Tag className="h-4 w-4 text-[#0C831F]" /> Store Offers
                </h3>
                <div className="space-y-2">
                  {offers.map((o) => {
                    const unlocked = subtotal >= o.min_cart_value;
                    const claimed = claimedOffers.includes(o.id);
                    return (
                      <div
                        key={o.id}
                        className="flex items-center justify-between rounded-xl bg-white p-3 shadow-xs"
                      >
                        <div>
                          <p className="text-sm font-bold">{o.title}</p>
                          <p className="text-xs text-neutral-500">
                            {unlocked
                              ? o.offer_price === 0
                                ? 'FREE reward unlocked!'
                                : `Unlocked at ₹${o.offer_price}`
                              : `Add ₹${o.min_cart_value - subtotal} more to unlock`}
                          </p>
                        </div>
                        <button
                          disabled={!unlocked}
                          onClick={() => toggleOffer(o.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                            claimed
                              ? 'bg-neutral-900 text-white'
                              : unlocked
                              ? 'bg-[#0C831F] text-white'
                              : 'cursor-not-allowed bg-neutral-100 text-neutral-400'
                          }`}
                        >
                          {claimed
                            ? 'Claimed ✓'
                            : unlocked
                            ? o.offer_price === 0
                              ? 'Claim FREE'
                              : `Claim ₹${o.offer_price}`
                            : 'Locked'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {cartItems.length > 0 && (
              <form
                onSubmit={placeOrder}
                className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Checkout</h3>
                  <span className="rounded-full bg-[#F8CB46]/40 px-3 py-1 text-sm font-extrabold">
                    Total: ₹{grandTotal}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFulfillment('pickup')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold ${
                      activeFulfillment === 'pickup'
                        ? 'border-[#0C831F] bg-[#F7FFF9] text-[#0C831F]'
                        : 'border-neutral-200 text-neutral-600'
                    }`}
                  >
                    <Store className="h-4 w-4" /> Store Pickup
                  </button>
                  <button
                    type="button"
                    disabled={!canDeliver}
                    onClick={() => setFulfillment('delivery')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold ${
                      activeFulfillment === 'delivery'
                        ? 'border-[#0C831F] bg-[#F7FFF9] text-[#0C831F]'
                        : canDeliver
                        ? 'border-neutral-200 text-neutral-600'
                        : 'cursor-not-allowed border-neutral-100 bg-neutral-50 text-neutral-400'
                    }`}
                  >
                    <Truck className="h-4 w-4" /> Home Delivery
                  </button>
                </div>

                <input
                  placeholder="Your Full Name"
                  value={customer.name}
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  required
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0C831F]"
                />
                <input
                  placeholder="Phone Number"
                  type="tel"
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  required
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0C831F]"
                />
                {activeFulfillment === 'delivery' && (
                  <textarea
                    rows={3}
                    placeholder="House No, Street, Landmark..."
                    value={customer.address}
                    onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                    required
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0C831F]"
                  />
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#0C831F] py-3 text-sm font-extrabold text-white hover:bg-[#096b18]"
                >
                  Place COD Order — ₹{grandTotal}
                </button>
              </form>
            )}
          </div>
        )}

        {/* ================= TRACK ORDER VIEW ================= */}
        {view === 'track' && (
          <div className="mx-auto max-w-xl space-y-4">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <h2 className="mb-3 text-base font-extrabold">Track Your Order</h2>
              <div className="flex gap-2">
                <input
                  placeholder="Order Code (e.g. ORD-1234)"
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  className="flex-1 rounded-xl border border-neutral-200 px-3.5 py-2 text-sm outline-none focus:border-[#0C831F]"
                />
                <button
                  onClick={() => fetchOrder(lookupCode)}
                  className="rounded-xl bg-[#0C831F] px-4 py-2 text-sm font-bold text-white"
                >
                  Track
                </button>
              </div>
              {savedCodes.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-neutral-500">Recent:</span>
                  {savedCodes.map((c) => (
                    <button
                      key={c}
                      onClick={() => fetchOrder(c)}
                      className="rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-bold hover:border-[#0C831F]"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {trackedOrder && (
              <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-neutral-500">Order Code</p>
                    <h3 className="text-lg font-extrabold">{trackedOrder.order_code}</h3>
                  </div>
                  <span className="rounded-full bg-[#F8CB46] px-3 py-1 text-xs font-extrabold text-neutral-900">
                    {trackedOrder.status}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 pt-2">
                  {statusSteps(trackedOrder.fulfillment_type).map((step, idx, arr) => {
                    const currentIdx = arr.indexOf(trackedOrder.status);
                    const done = currentIdx >= idx || trackedOrder.status === 'Completed';
                    return (
                      <div key={step} className="flex flex-col items-center text-center">
                        <CheckCircle2
                          className={`h-5 w-5 ${done ? 'text-[#0C831F]' : 'text-neutral-300'}`}
                        />
                        <span
                          className={`mt-1 text-[10px] font-bold ${
                            done ? 'text-[#0C831F]' : 'text-neutral-400'
                          }`}
                        >
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-700">
                  <p>
                    <strong>Mode:</strong> {trackedOrder.fulfillment_type.toUpperCase()} —{' '}
                    {trackedOrder.address}
                  </p>
                  <p>
                    <strong>Total Payable (COD):</strong> ₹{trackedOrder.total_amount}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`${API_URL}/api/orders/${trackedOrder.order_code}/bill`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0C831F] py-2.5 text-xs font-bold text-white"
                  >
                    <FileText className="h-4 w-4" /> Save / Print Bill
                  </a>
                  <button
                    onClick={() => shareOnWhatsApp(trackedOrder)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 py-2.5 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
                  >
                    <Share2 className="h-4 w-4" /> Share WhatsApp
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= ADMIN VIEW ================= */}
        {view === 'admin' && <Admin />}
      </main>

      {/* Store Footer */}
      <footer className="border-t border-neutral-200 bg-[#F8F8F8] text-neutral-700">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#F8CB46] px-2 py-1 text-sm font-black text-[#0C831F]">
                SK
              </span>
              <span className="text-base font-extrabold text-neutral-900">
                {STORE_INFO.name}
              </span>
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              Your neighborhood general store. Fresh essentials delivered to your doorstep on
              orders ₹900+ or ready for instant store pickup.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <h4 className="font-extrabold text-neutral-900">Store Location</h4>
            <p className="flex items-start gap-2 text-neutral-600">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0C831F]" />
              <span>{STORE_INFO.address}</span>
            </p>
            <p className="flex items-center gap-2 text-neutral-600">
              <Clock className="h-4 w-4 shrink-0 text-[#0C831F]" />
              <span>{STORE_INFO.hours}</span>
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <h4 className="font-extrabold text-neutral-900">Contact Us</h4>
            <a
              href={`tel:${STORE_INFO.phone.replace(/\s+/g, '')}`}
              className="flex items-center gap-2 font-bold text-[#0C831F] hover:underline"
            >
              <Phone className="h-4 w-4" /> {STORE_INFO.phone}
            </a>
            <button
              onClick={handleInstallApp}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800"
            >
              <Download className="h-3.5 w-3.5" /> Add SK Groceries to Home Screen
            </button>
          </div>
        </div>
        <div className="border-t border-neutral-200 py-3 text-center text-[11px] text-neutral-500">
          © {new Date().getFullYear()} {STORE_INFO.name}. All rights reserved.
        </div>
      </footer>

      {/* Mobile Floating Cart Bar */}
      {(view === 'shop' || view === 'bulk') && totalItemCount > 0 && (
        <div className="fixed bottom-4 left-0 right-0 z-30 px-4 md:hidden">
          <button
            onClick={() => setView('cart')}
            className="mx-auto flex w-full max-w-md items-center justify-between rounded-2xl bg-[#0C831F] px-5 py-3.5 text-white shadow-lg"
          >
            <div className="text-left">
              <p className="text-[11px] text-emerald-100">{totalItemCount} items</p>
              <p className="text-base font-extrabold">₹{subtotal}</p>
            </div>
            <span className="flex items-center gap-1.5 text-sm font-extrabold">
              View Cart <ShoppingCart className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
}