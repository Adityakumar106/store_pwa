import json
import os
import random
import ssl
import string
from datetime import timedelta
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager, create_access_token, jwt_required
from werkzeug.security import check_password_hash
from werkzeug.utils import secure_filename
from models import Offer, Order, OrderItem, Product, PushSubscription, StoreSetting, db

load_dotenv()

app = Flask(__name__)
CORS(app)

# --- Configuration ---
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# --- Database Config (Supabase PostgreSQL via pg8000, with local SQLite fallback) ---
raw_db_url = os.environ.get("DATABASE_URL", "").strip()
if raw_db_url:
    clean_url = raw_db_url.split("?")[0]
    clean_url = clean_url.replace("postgres://", "postgresql+pg8000://", 1)
    clean_url = clean_url.replace("postgresql://", "postgresql+pg8000://", 1)

    ssl_ctx = ssl.create_default_context()
    ssl_ctx.check_hostname = False
    ssl_ctx.verify_mode = ssl.CERT_NONE

    app.config["SQLALCHEMY_DATABASE_URI"] = clean_url
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        "connect_args": {"ssl_context": ssl_ctx},
        "pool_pre_ping": True,
    }

    
else:
    app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{os.path.join(BASE_DIR, 'store.db')}"

app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["JWT_SECRET_KEY"] = os.environ["JWT_SECRET_KEY"]
app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=12)

DELIVERY_MIN_AMOUNT = 900.0
ADMIN_USERNAME = os.environ["ADMIN_USERNAME"]
ADMIN_PASSWORD_HASH = os.environ["ADMIN_PASSWORD_HASH"]

db.init_app(app)
jwt = JWTManager(app)

with app.app_context():
    db.create_all()


# --- Helper Functions ---
def generate_order_code():
    while True:
        code = f"ORD-{''.join(random.choices(string.digits, k=4))}"
        if not Order.query.filter_by(order_code=code).first():
            return code


def send_push(role, title, body, order_code=None):
    print(f"[PUSH -> {role}] {title}: {body}")


# --- Static Uploaded Images ---
@app.route("/uploads/<path:filename>")
def serve_upload(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)


# --- Admin Auth ---
@app.route("/api/admin/login", methods=["POST"])
def admin_login():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")
    if username == ADMIN_USERNAME and check_password_hash(ADMIN_PASSWORD_HASH, password):
        token = create_access_token(identity="admin")
        return jsonify({"access_token": token})
    return jsonify({"error": "Invalid credentials"}), 401


# --- Admin Stats ---
@app.route("/api/admin/stats", methods=["GET"])
@jwt_required()
def admin_stats():
    orders = Order.query.all()
    total_revenue = sum(o.total_amount for o in orders)
    pending = sum(1 for o in orders if o.status != "Completed")
    return jsonify({
        "total_orders": len(orders),
        "pending_orders": pending,
        "total_revenue": total_revenue,
        "total_products": Product.query.count(),
    })


# --- 1-Click Sample Products Seeder ---
@app.route("/api/admin/seed", methods=["POST"])
@jwt_required()
def seed_products():
    if Product.query.count() > 0:
        return jsonify({"message": "Products already exist"}), 200
    samples = [
        ("Aashirvaad Shudh Chakki Atta", 245, 270, "5 kg", "Staples & Grains", 0, None),
        ("India Gate Basmati Rice", 490, 540, "5 kg", "Staples & Grains", 0, None),
        ("Fortune Sunlite Refined Oil", 145, 160, "1 L", "Oil & Masala", 0, None),
        ("Madhur Pure Sugar", 48, 55, "1 kg", "Staples & Grains", 5, 44),
        ("Surf Excel Easy Wash", 76, 85, "500 g", "Household", 4, 70),
        ("Amul Taaza Toned Milk", 54, 56, "1 L", "Dairy & Bakery", 0, None),
        ("Parle-G Gold Biscuits", 30, 35, "250 g", "Snacks & Biscuits", 6, 26),
        ("Tata Tea Gold", 260, 290, "500 g", "Beverages", 0, None),
    ]
    for name, price, mrp, unit, category, bulk_qty, bulk_price in samples:
        db.session.add(
            Product(
                name=name,
                price=price,
                mrp=mrp,
                unit=unit,
                category=category,
                bulk_min_qty=bulk_qty,
                bulk_price=bulk_price,
            )
        )
    db.session.commit()
    return jsonify({"seeded": len(samples)}), 201


# --- Announcement Ribbon ---
@app.route("/api/announcement", methods=["GET"])
def get_announcement():
    setting = StoreSetting.query.get("announcement")
    return jsonify({"text": setting.value if setting else ""})


@app.route("/api/admin/announcement", methods=["POST"])
@jwt_required()
def set_announcement():
    data = request.get_json() or {}
    text = data.get("text", "").strip()
    setting = StoreSetting.query.get("announcement")
    if not setting:
        setting = StoreSetting(key="announcement", value=text)
        db.session.add(setting)
    else:
        setting.value = text
    db.session.commit()
    return jsonify({"text": setting.value})


# --- Products (Public + Admin) ---
@app.route("/api/products", methods=["GET"])
def get_products():
    products = Product.query.all()
    return jsonify([p.to_dict() for p in products])


@app.route("/api/admin/products", methods=["POST"])
@jwt_required()
def add_product():
    name = request.form.get("name")
    price = float(request.form.get("price", 0))
    unit = request.form.get("unit", "1 pc")
    category = request.form.get("category", "General")
    mrp = float(request.form.get("mrp")) if request.form.get("mrp") else None
    bulk_min_qty = int(request.form.get("bulk_min_qty") or 0)
    bulk_price = float(request.form.get("bulk_price")) if request.form.get("bulk_price") else None

    image_url = ""
    if "image" in request.files and request.files["image"].filename:
        file = request.files["image"]
        filename = secure_filename(file.filename)
        file.save(os.path.join(UPLOAD_FOLDER, filename))
        image_url = f"/uploads/{filename}"

    product = Product(
        name=name,
        price=price,
        unit=unit,
        category=category,
        image_url=image_url,
        mrp=mrp,
        bulk_min_qty=bulk_min_qty,
        bulk_price=bulk_price,
    )
    db.session.add(product)
    db.session.commit()
    return jsonify(product.to_dict()), 201


@app.route("/api/admin/products/<int:product_id>", methods=["PATCH", "DELETE"])
@jwt_required()
def manage_product(product_id):
    product = Product.query.get_or_404(product_id)
    if request.method == "DELETE":
        db.session.delete(product)
        db.session.commit()
        return jsonify({"deleted": True})

    data = request.get_json() or {}
    for field in ("name", "price", "unit", "category", "in_stock", "mrp", "bulk_min_qty", "bulk_price"):
        if field in data:
            setattr(product, field, data[field])
    db.session.commit()
    return jsonify(product.to_dict())


# --- Offers (Public + Admin) ---
@app.route("/api/offers", methods=["GET"])
def get_offers():
    offers = Offer.query.filter_by(is_active=True).order_by(Offer.min_cart_value.asc()).all()
    return jsonify([o.to_dict() for o in offers])


@app.route("/api/admin/offers", methods=["POST"])
@jwt_required()
def create_offer():
    data = request.get_json() or {}
    offer = Offer(
        title=data["title"],
        min_cart_value=float(data["min_cart_value"]),
        reward_product_id=int(data["reward_product_id"]),
        offer_price=float(data.get("offer_price", 0)),
        is_active=True,
    )
    db.session.add(offer)
    db.session.commit()
    return jsonify(offer.to_dict()), 201


@app.route("/api/admin/offers/<int:offer_id>", methods=["PATCH", "DELETE"])
@jwt_required()
def manage_offer(offer_id):
    offer = Offer.query.get_or_404(offer_id)
    if request.method == "DELETE":
        db.session.delete(offer)
        db.session.commit()
        return jsonify({"deleted": True})
    data = request.get_json() or {}
    if "is_active" in data:
        offer.is_active = bool(data["is_active"])
    db.session.commit()
    return jsonify(offer.to_dict())


# --- COD Checkout & Order Tracking ---
@app.route("/api/orders", methods=["POST"])
def place_order():
    data = request.get_json() or {}
    cart_items = data.get("items", [])
    claimed_offer_ids = data.get("claimed_offer_ids", [])

    if not cart_items:
        return jsonify({"error": "Cart is empty"}), 400

    # 1. Calculate regular & bulk subtotal from DB prices
    subtotal = 0.0
    order_items = []
    for item in cart_items:
        product = Product.query.get(item["product_id"])
        if not product or not product.in_stock:
            return jsonify({"error": f"Product ID {item['product_id']} unavailable"}), 400
        qty = max(1, int(item.get("quantity", 1)))
        is_bulk = product.bulk_min_qty and product.bulk_price and qty >= product.bulk_min_qty
        effective_price = product.bulk_price if is_bulk else product.price
        subtotal += effective_price * qty
        order_items.append(
            OrderItem(
                product_id=product.id,
                product_name=f"{product.name} ({product.unit})" + (" [BULK]" if is_bulk else ""),
                quantity=qty,
                unit_price=effective_price,
                is_offer_item=False,
            )
        )

    # 2. Verify and attach claimed tiered offers
    offer_total = 0.0
    for offer_id in claimed_offer_ids:
        offer = Offer.query.filter_by(id=offer_id, is_active=True).first()
        if offer and subtotal >= offer.min_cart_value and offer.reward_product:
            offer_total += offer.offer_price
            order_items.append(
                OrderItem(
                    product_id=offer.reward_product.id,
                    product_name=f"[OFFER] {offer.reward_product.name} ({offer.reward_product.unit})",
                    quantity=1,
                    unit_price=offer.offer_price,
                    is_offer_item=True,
                )
            )

    total_amount = subtotal + offer_total

    # 3. Enforce Rs. 900 delivery vs. store pickup rule
    requested_mode = data.get("fulfillment_type", "pickup")
    if requested_mode == "delivery" and subtotal < DELIVERY_MIN_AMOUNT:
        return jsonify({"error": f"Minimum Rs. {int(DELIVERY_MIN_AMOUNT)} required for Home Delivery"}), 400

    if requested_mode == "delivery" and not data.get("address", "").strip():
        return jsonify({"error": "Delivery address is required"}), 400

    order = Order(
        order_code=generate_order_code(),
        customer_name=data["customer_name"].strip(),
        phone=data["phone"].strip(),
        address=data.get("address", "").strip() if requested_mode == "delivery" else "Store Pickup",
        fulfillment_type=requested_mode,
        subtotal=subtotal,
        total_amount=total_amount,
        items=order_items,
    )
    db.session.add(order)
    db.session.commit()

    send_push(
        role="admin",
        title=f"New COD Order {order.order_code}",
        body=f"{order.customer_name} - Rs. {order.total_amount:.0f} ({order.fulfillment_type.upper()})",
        order_code=order.order_code,
    )
    return jsonify(order.to_dict()), 201


@app.route("/api/orders/<string:order_code>", methods=["GET"])
def track_order(order_code):
    order = Order.query.filter_by(order_code=order_code.upper()).first_or_404()
    return jsonify(order.to_dict())


# --- Admin Order Management ---
@app.route("/api/admin/orders", methods=["GET"])
@jwt_required()
def list_orders():
    orders = Order.query.order_by(Order.created_at.desc()).all()
    return jsonify([o.to_dict() for o in orders])


@app.route("/api/admin/orders/<int:order_id>/status", methods=["PATCH"])
@jwt_required()
def update_order_status(order_id):
    order = Order.query.get_or_404(order_id)
    data = request.get_json() or {}
    new_status = data.get("status")
    if not new_status:
        return jsonify({"error": "Status required"}), 400

    order.status = new_status
    db.session.commit()

    send_push(
        role="customer",
        title=f"Order {order.order_code} Update",
        body=f"Your order status is now: {new_status}",
        order_code=order.order_code,
    )
    return jsonify(order.to_dict())


# --- Branded SK Groceries Bill (Print / Save as PDF on any device) ---
@app.route("/api/orders/<string:order_code>/bill", methods=["GET"])
def download_bill(order_code):
    order = Order.query.filter_by(order_code=order_code.upper()).first_or_404()
    rows = "".join(
        f"<tr><td>{i.product_name}</td><td style='text-align:center'>{i.quantity}</td>"
        f"<td style='text-align:right'>₹{i.unit_price:.2f}</td>"
        f"<td style='text-align:right'>₹{i.unit_price * i.quantity:.2f}</td></tr>"
        for i in order.items
    )
    html = f"""
    <!doctype html>
    <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>SK Groceries Bill - {order.order_code}</title>
    <style>
      body {{ font-family: system-ui, -apple-system, sans-serif; max-width: 520px; margin: 20px auto; padding: 16px; color: #111; }}
      .head {{ text-align: center; border-bottom: 2px dashed #ccc; padding-bottom: 12px; }}
      .head h1 {{ margin: 0; color: #0C831F; font-size: 22px; }}
      .head p {{ margin: 4px 0 0; font-size: 12px; color: #555; }}
      .meta {{ font-size: 13px; margin: 14px 0; line-height: 1.6; }}
      table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
      th {{ background: #F8CB46; padding: 8px; text-align: left; }}
      td {{ border-bottom: 1px solid #eee; padding: 8px; }}
      .total {{ text-align: right; font-size: 18px; font-weight: 800; margin-top: 16px; color: #0C831F; }}
      .actions {{ margin-top: 20px; display: flex; gap: 10px; }}
      button {{ flex: 1; background: #0C831F; color: #fff; border: none; padding: 12px; border-radius: 8px; font-weight: 700; cursor: pointer; }}
      @media print {{ .actions {{ display: none; }} }}
    </style></head><body>
      <div class="head">
        <h1>SK GROCERIES</h1>
        <p>Main Market Road, Patna, Bihar • Ph: +91 98765 43210</p>
        <p><strong>CASH ON DELIVERY INVOICE</strong></p>
      </div>
      <div class="meta">
        <div><strong>Order ID:</strong> {order.order_code} &nbsp;|&nbsp; <strong>Date:</strong> {order.created_at.strftime('%d %b %Y, %I:%M %p')}</div>
        <div><strong>Customer:</strong> {order.customer_name} ({order.phone})</div>
        <div><strong>Mode:</strong> {order.fulfillment_type.upper()} — {order.address}</div>
      </div>
      <table>
        <tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">Total</th></tr>
        {rows}
      </table>
      <div class="total">TOTAL PAYABLE (COD): ₹{order.total_amount:.2f}</div>
      <div class="actions">
        <button onclick="window.print()">Save as PDF / Print Bill</button>
      </div>
    </body></html>
    """
    return html, 200, {"Content-Type": "text/html; charset=utf-8"}


# --- Push Subscription Endpoint ---
@app.route("/api/push/subscribe", methods=["POST"])
def subscribe_push():
    data = request.get_json() or {}
    sub = PushSubscription(
        role=data.get("role", "customer"),
        order_code=data.get("order_code"),
        subscription_json=json.dumps(data["subscription"]),
    )
    db.session.add(sub)
    db.session.commit()
    return jsonify({"subscribed": True}), 201


if __name__ == "__main__":
    app.run(debug=True, port=5000)