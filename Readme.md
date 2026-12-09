# SK Groceries — Local Store PWA

A full-stack Progressive Web App (PWA) built for **SK Groceries**, featuring a fast Blinkit-inspired storefront, Cash on Delivery (COD) checkout, Bulk Buy deals, tiered cart offers, live order tracking, and a secured Admin Portal.

---

## Features

### Customer Storefront
- **Blinkit-Inspired UI:** Crisp mobile-first layout with live search and category filter pills.
- **Strikethrough Pricing (MRP):** Displays discounted selling prices alongside crossed-out old prices.
- **Bulk Buy Deals:** Dedicated **Bulk Buy** page that automatically applies wholesale rates when minimum pack quantities are added to the cart.
- **Announcement Ribbon:** Live banner below the navbar for new arrivals and store announcements.
- **Smart COD Checkout:** Enforces a ₹900 minimum for Home Delivery (with a live progress bar) while keeping Store Pickup free for all orders.
- **Tiered Cart Offers:** Automatically unlocks free or discounted reward items based on cart value.
- **Order Tracking & Invoices:** Track orders by code with a visual status timeline, share order details on WhatsApp, and print/save branded COD invoices as PDF.
- **Installable PWA:** Supports "Add to Home Screen" on Android, iOS, and Desktop.

### Admin Portal
- **Secured Login:** Environment-based admin credentials with Werkzeug password hashing and JWT authentication.
- **Order Management:** View incoming COD orders, update fulfillment statuses (`Placed`, `Packed`, `Ready for Pickup`, `Out for Delivery`, `Completed`), and open customer bills.
- **Inventory & Bulk Pricing:** Add products with photos, edit selling price/MRP/bulk rates inline, toggle stock availability, or load sample products in one click.
- **Offers & Announcements:** Create/delete tiered offers and update the storefront announcement ribbon in real time.

---

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa`
- **Backend:** Python, Flask, Flask-SQLAlchemy, Flask-JWT-Extended, Flask-CORS
- **Database:** Supabase (PostgreSQL via `pg8000`) with local SQLite fallback
- **Media Storage:** Local filesystem (`backend/uploads/`)

---

## Project Structure

```text
store-pwa/
├── backend/
│   ├── app.py              # Flask API routes, auth, billing, DB config
│   ├── models.py           # SQLAlchemy models (Product, Offer, Order, StoreSetting, etc.)
│   ├── requirements.txt    # Python dependencies
│   ├── .env                # Environment variables (not committed to Git)
│   └── uploads/            # Local product image uploads
└── frontend/
    ├── public/
    │   ├── sk-icon.svg     # PWA app icon
    │   └── _redirects      # Netlify SPA routing rule
    ├── src/
    │   ├── App.jsx         # Storefront, Bulk Buy, Cart, Order Tracker & Footer
    │   ├── Admin.jsx       # Admin dashboard
    │   ├── api.js          # API fetch helper
    │   └── index.css       # Tailwind CSS entry
    └── vite.config.js      # Vite + Tailwind + PWA manifest config