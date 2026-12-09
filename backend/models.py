from datetime import datetime
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


class Product(db.Model):
    __tablename__ = "products"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    price = db.Column(db.Float, nullable=False)
    unit = db.Column(db.String(40), nullable=False)  # e.g., "1 kg", "500 ml"
    category = db.Column(db.String(60), default="General")
    image_url = db.Column(db.String(255), default="")
    in_stock = db.Column(db.Boolean, default=True)
    mrp = db.Column(db.Float, nullable=True)            # Old/cut price (e.g., 90)
    bulk_min_qty = db.Column(db.Integer, default=0)     # e.g., 4 packs
    bulk_price = db.Column(db.Float, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "price": self.price,
            "unit": self.unit,
            "category": self.category,
            "image_url": self.image_url,
            "in_stock": self.in_stock,
            "mrp": self.mrp,
            "bulk_min_qty": self.bulk_min_qty or 0,
            "bulk_price": self.bulk_price,
        }


class Offer(db.Model):
    __tablename__ = "offers"
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(150), nullable=False)  # e.g., "Sugar 1kg @ Rs. 30"
    min_cart_value = db.Column(db.Float, nullable=False)  # e.g., 1300 or 1500
    reward_product_id = db.Column(db.Integer, db.ForeignKey("products.id"), nullable=False)
    offer_price = db.Column(db.Float, nullable=False, default=0.0)  # 0 = Freebie
    is_active = db.Column(db.Boolean, default=True)

    reward_product = db.relationship("Product")

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "min_cart_value": self.min_cart_value,
            "reward_product_id": self.reward_product_id,
            "reward_product_name": self.reward_product.name if self.reward_product else "",
            "reward_product_image": self.reward_product.image_url if self.reward_product else "",
            "offer_price": self.offer_price,
            "is_active": self.is_active,
        }


class Order(db.Model):
    __tablename__ = "orders"
    id = db.Column(db.Integer, primary_key=True)
    order_code = db.Column(db.String(20), unique=True, nullable=False)
    customer_name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    address = db.Column(db.Text, default="")
    fulfillment_type = db.Column(db.String(20), nullable=False)  # "delivery" | "pickup"
    status = db.Column(db.String(30), default="Placed")  # Placed, Packed, Ready/Out, Completed
    subtotal = db.Column(db.Float, nullable=False)
    total_amount = db.Column(db.Float, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    items = db.relationship("OrderItem", backref="order", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "order_code": self.order_code,
            "customer_name": self.customer_name,
            "phone": self.phone,
            "address": self.address,
            "fulfillment_type": self.fulfillment_type,
            "status": self.status,
            "subtotal": self.subtotal,
            "total_amount": self.total_amount,
            "created_at": self.created_at.isoformat(),
            "items": [item.to_dict() for item in self.items],
        }


class OrderItem(db.Model):
    __tablename__ = "order_items"
    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id"), nullable=False)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id"), nullable=False)
    product_name = db.Column(db.String(120), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    unit_price = db.Column(db.Float, nullable=False)
    is_offer_item = db.Column(db.Boolean, default=False)

    def to_dict(self):
        return {
            "product_id": self.product_id,
            "product_name": self.product_name,
            "quantity": self.quantity,
            "unit_price": self.unit_price,
            "is_offer_item": self.is_offer_item,
        }


class PushSubscription(db.Model):
    __tablename__ = "push_subscriptions"
    id = db.Column(db.Integer, primary_key=True)
    role = db.Column(db.String(20), nullable=False)  # "admin" | "customer"
    order_code = db.Column(db.String(20), nullable=True)
    subscription_json = db.Column(db.Text, nullable=False)

class StoreSetting(db.Model):
    __tablename__ = "store_settings"
    key = db.Column(db.String(50), primary_key=True)
    value = db.Column(db.Text, default="")