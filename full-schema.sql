-- Classic Shop (Toiri Tech টেমপ্লেট) — মূল ডাটাবেস
-- সেটিংস KV, অ্যাডমিন, ক্যাটাগরি, পণ্য, অর্ডার, রিভিউ, FAQ, পেজ

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_asess_admin ON admin_sessions(admin_id);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  old_price INTEGER,
  description TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  sizes TEXT NOT NULL DEFAULT '[]',
  colors TEXT NOT NULL DEFAULT '[]',
  stock INTEGER NOT NULL DEFAULT 99,
  featured INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id, active);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  zone TEXT NOT NULL DEFAULT 'inside',
  items TEXT NOT NULL DEFAULT '[]',
  subtotal INTEGER NOT NULL DEFAULT 0,
  delivery INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cod',
  sender_no TEXT NOT NULL DEFAULT '',
  trx_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone, id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, id);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 5,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS faqs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  q TEXT NOT NULL,
  a TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT ''
);
-- ── ডিফল্ট সেটিংস ──────────────────────────────────────────
INSERT OR IGNORE INTO settings (key, value) VALUES
('shop_name', 'Your Brand'),
('shop_tagline', 'PURE • ORGANIC • AUTHENTIC'),
('whatsapp', '8801700000000'),
('phone_display', '01700-000000'),
('email', 'hello@example.com'),
('address', 'Dhaka, Bangladesh'),
('bkash_no', '01700-000000'),
('nagad_no', '01700-000000'),
('delivery_inside', '60'),
('delivery_outside', '120'),
('free_delivery_above', '1500'),
('announcement', ''),
('hero_title', ''),
('hero_sub', ''),
('hero_image', ''),
('hero_image_2', ''),
('popup_enabled', '0'),
('popup_link', '/category?c=offer'),
('offer_title', 'Special Offer'),
('offer_sub', 'Special discounts on premium spices, ghee and honey — order while stock lasts.'),
('offer_image', ''),
('why_title', ''),
('facebook_url', ''),
('instagram_url', ''),
('youtube_url', ''),
('show_categories', '1'),
('show_offer', '1'),
('show_reviews', '1'),
('show_faq', '1'),
('theme', '{"brand":"#F58220","dark":"#0A2F2A","accent":"#FFA726","soft":"#F7F3EC","radius":10,"font":"poppins","palette":"ghorer"}'),
('sections', '{"hero":true,"categories":true,"topselling":true,"catsections":true,"justforyou":true,"testimonials":true}'),
('license_key', ''),
('license_domain', ''),
('license_signature', ''),
('license_buyer', ''),
('license_activated_at', ''),
('setup_done', '');
INSERT OR IGNORE INTO settings (key, value) VALUES
('hero_tag', ''),
('stats_list', '');
-- 0002 — প্রোডাক্ট কভার ভিডিও (অ্যাডমিন থেকে আপলোড; PDP-তে প্রথম স্লাইডে অটোপ্লে)
-- ভিডিও ফাইল D1-তে base64 চাংকে থাকে (সর্বোচ্চ ~৮MB); products.video-তে থাকে
-- সার্ভিং URL (/api/product-video?id=...) — না থাকলে খালি।

ALTER TABLE products ADD COLUMN video TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS product_videos (
  product_id TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS product_video_chunks (
  product_id TEXT NOT NULL,
  idx        INTEGER NOT NULL,
  data       TEXT NOT NULL,
  PRIMARY KEY (product_id, idx)
);
-- 0003 — কুরিয়ার ইন্টিগ্রেশন (Pathao/Steadfast) + কাস্টম ফন্ট
-- orders-এ কুরিয়ারের তথ্য; font_chunks-এ অ্যাডমিনের আপলোড করা ফন্ট (base64 চাংক)।

ALTER TABLE orders ADD COLUMN courier TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN consignment_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN courier_status TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS font_chunks (
  idx  INTEGER PRIMARY KEY,
  data TEXT NOT NULL
);
-- ব্র্যান্ড লোগো: আপলোড করা লোগো ফাইলের base64 অংশ (chunked)
CREATE TABLE IF NOT EXISTS logo_chunks (
  idx INTEGER PRIMARY KEY,
  data TEXT NOT NULL
);
-- 0005: Category parent (subcategories) + demo structure restructured like the reference shop.
-- Top-level categories get parent = ''; a subcategory's parent holds the top-level category id.
ALTER TABLE categories ADD COLUMN parent TEXT NOT NULL DEFAULT '';
-- Ghee becomes a subcategory of Oil & Ghee
UPDATE categories SET parent = 'oil-ghee', sort_order = 15 WHERE id = 'ghee';
-- Top-level ordering like the reference shop
UPDATE categories SET sort_order = 1 WHERE id = 'honey';
UPDATE categories SET sort_order = 3 WHERE id = 'dates';
UPDATE categories SET sort_order = 4 WHERE id = 'spices';
UPDATE categories SET sort_order = 5 WHERE id = 'nuts';
-- Reassign demo products into subcategories
UPDATE products SET category_id = 'black-seed-honey' WHERE id = 'p-black-seed-honey';
UPDATE products SET category_id = 'flower-honey' WHERE id = 'p-lychee-honey';
UPDATE products SET category_id = 'mustard-oil' WHERE category_id = 'cooking';
UPDATE products SET category_id = 'olive-oil' WHERE id = 'p-olive-oil';
UPDATE products SET category_id = 'ajwa' WHERE id = 'p-ajwa-dates';
UPDATE products SET category_id = 'medjool' WHERE id = 'p-medjool-dates';
UPDATE products SET category_id = 'masala-combo' WHERE id = 'p-shahi-masala';
UPDATE products SET category_id = 'spice-powder' WHERE id = 'p-mixed-spice';
-- Old flat categories removed
DELETE FROM categories WHERE id IN ('cooking', 'oil');
-- 0006: Testimonials — reviewer profession (role) + the demo set completed to 9,
-- matching the reference shop's testimonial slider (text, stars, photo/name/profession).
ALTER TABLE reviews ADD COLUMN role TEXT NOT NULL DEFAULT '';
-- Professions for the existing demo reviews
UPDATE reviews SET role = 'Service Holder' WHERE name = 'Ariful Islam';
UPDATE reviews SET role = 'Housewife' WHERE name = 'Sharmin Akter';
UPDATE reviews SET role = 'Businessman' WHERE name = 'Rafikul Islam';
UPDATE reviews SET role = 'Teacher' WHERE name = 'Nusrat Jahan';
UPDATE reviews SET role = 'Banker' WHERE name = 'Kamrul Hasan';
-- 0007: Audit fixes — order discount column, full policy pages, correct demo images, hero slide 2
ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
-- Full privacy policy (replaces the two-line version)
UPDATE pages SET body = 'Your privacy matters to us. This policy explains what information we collect, why we collect it, and how we protect it.

What we collect
- Your name, mobile number and delivery address — so we can process and deliver your order.
- Your email address (optional) — for order updates if you choose to provide it.
- Payment references such as your mobile banking number and transaction ID — only to verify your payment.

How we use it
- To confirm, pack and deliver your order, and to contact you about it when needed.
- To provide customer support and handle returns or refunds.
- We never sell, rent or share your personal information with any third party for marketing.

Cookies
This website stores small pieces of data (such as your cart and wishlist) in your own browser so the shop works properly. We do not use them to track you across other websites.

Data security
Your information is stored securely and is only accessible to our team members who need it to serve your order.

Your rights
You may ask us at any time what information we hold about you, or ask us to delete it. Contact us through the Contact page or WhatsApp.

Changes to this policy
We may update this policy from time to time. The current version will always be available on this page.' WHERE slug = 'privacy';
UPDATE pages SET body = 'If you receive a defective, damaged or wrong product, let us know within 24 hours of delivery with a photo if possible — after verification we will send a replacement or refund the full amount.

Conditions
- The product must be unused and in its original packaging.
- Used products, or products damaged by the customer, cannot be returned.
- For food items, please check the product at the time of delivery whenever possible.

Refunds
Refunds are sent to the same mobile banking number you paid from, within 3–5 working days after we receive and verify the returned product. For cash on delivery orders, the refund is sent to your bKash / Nagad number.' WHERE slug = 'refund';
UPDATE pages SET body = 'Inside Dhaka, delivery is charged at the applicable rate shown at checkout; outside Dhaka, orders are sent via courier at the applicable rate.

Delivery is completely free on orders above the amount shown on the homepage announcement (when a free-delivery offer is active). Inside Dhaka, delivery usually takes 24–48 hours; outside Dhaka, 3–5 working days depending on the courier.

After ordering, our team may call to confirm your address. Please keep your phone reachable so the courier can deliver smoothly.' WHERE slug = 'delivery';
-- Correct category images (Tea & Drinks showed olive oil, Rice & Grains showed spices, Atta showed mustard oil)
UPDATE categories SET image = '/img/demo/cat-tea.jpg' WHERE id = 'beverage';
UPDATE categories SET image = '/img/demo/cat-rice.jpg' WHERE id = 'rice';
UPDATE categories SET image = '/img/demo/cat-flour.jpg' WHERE id = 'flours';
UPDATE categories SET image = '/img/demo/cat-pickle.jpg' WHERE id = 'pickle';
UPDATE categories SET image = '/img/demo/p-mustard-oil.jpg' WHERE id = 'oil-ghee';
-- Correct product galleries (wrong second images removed; distinct photos for lychee honey & medjool dates)
UPDATE products SET images = '["/img/demo/p-honey.jpg","/img/demo/p-honey-light.jpg"]' WHERE id = 'p-black-seed-honey';
UPDATE products SET images = '["/img/demo/p-honey-nuts.jpg"]' WHERE id = 'p-honey-nuts';
UPDATE products SET images = '["/img/demo/p-spice.jpg"]' WHERE id = 'p-shahi-masala';
UPDATE products SET images = '["/img/demo/p-honey-light.jpg"]' WHERE id = 'p-lychee-honey';
UPDATE products SET images = '["/img/demo/p-dates-box.jpg"]' WHERE id = 'p-medjool-dates';
-- Second hero slide (distinct from the side offer banner)
INSERT OR IGNORE INTO settings (key, value) VALUES ('hero_image_2', '');
INSERT OR IGNORE INTO settings (key, value) VALUES ('popup_enabled', '0');
INSERT OR IGNORE INTO settings (key, value) VALUES ('popup_link', '/category?c=offer');
-- 0008: কাস্টমার অ্যাকাউন্ট (রেজিস্টার/লগইন) — অর্ডার ফোন নম্বর দিয়ে কাস্টমারের সাথে যুক্ত থাকে
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_customer_sessions_customer ON customer_sessions(customer_id);
-- Account round: profile photo, saved addresses, per-product reviews, support tickets
ALTER TABLE customers ADD COLUMN avatar TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS customer_addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT 'Home',
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  thana TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS product_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL,
  customer_id INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 5,
  text TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  sender TEXT NOT NULL DEFAULT 'customer',
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Support tickets: topic dropdown (General Support / Technical Issue / Order Issue / Payment Issue)
ALTER TABLE support_tickets ADD COLUMN topic TEXT NOT NULL DEFAULT 'General Support';
ALTER TABLE orders ADD COLUMN payment_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'Unpaid';
-- 0012: সাধারণ মিডিয়া স্টোর — আপলোড করা ছবি chunked base64 আকারে (logo/font/video-র মতোই)
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL DEFAULT 'image/jpeg',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS media_chunks (
  media_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (media_id, idx)
);
-- 0013: হিসাব মডিউল — হাতে লেখা আয়/খরচ এন্ট্রি (অর্ডারের আয় অটো হিসাব হয়)
CREATE TABLE IF NOT EXISTS accounts_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'expense',
  title TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  entry_date TEXT NOT NULL DEFAULT (date('now')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- 0014: multiple coupons (code, percent/fixed discount, expiry, active)
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL DEFAULT 'percent',
  value INTEGER NOT NULL DEFAULT 0,
  expires_on TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
ALTER TABLE reviews ADD COLUMN image TEXT DEFAULT '';
-- 0016: per-product and per-category SEO fields (meta title + description overrides)
ALTER TABLE products ADD COLUMN seo_title TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN seo_desc TEXT DEFAULT '';
ALTER TABLE categories ADD COLUMN seo_title TEXT DEFAULT '';
ALTER TABLE categories ADD COLUMN seo_desc TEXT DEFAULT '';
-- ফেভিকন: আপলোড করা ফেভিকন ফাইলের base64 অংশ (chunked) — লোগোর মতোই
CREATE TABLE IF NOT EXISTS favicon_chunks (
  idx INTEGER PRIMARY KEY,
  data TEXT NOT NULL
);
-- Product variants: free-form named option groups, e.g. [{"name":"Size","values":["S","M","L"]}]
-- sizes/colors columns stay as the derived Size/Color shortcut (see parseProductInput / pubProduct).
ALTER TABLE products ADD COLUMN variants TEXT NOT NULL DEFAULT '[]';
-- Offers: মূল দাম ব্যাকআপ — অফার বসালে price/old_price বদলায়, সরালে backup থেকে হুবহু ফেরত আসে
ALTER TABLE products ADD COLUMN offer_backup TEXT;
-- দামের একক লেবেল: 'কেজি' বা কাস্টম (কৌটা/বোতল/লিটার…) — খালি মানে একক ছাড়া সাধারণ দাম
ALTER TABLE products ADD COLUMN unit_label TEXT NOT NULL DEFAULT '';
-- অর্ডারের স্টক হিসাব: এই অর্ডারের জন্য প্রোডাক্ট স্টক কমানো হয়েছে কিনা (1 = কমানো হয়েছে)
ALTER TABLE orders ADD COLUMN stock_applied INTEGER NOT NULL DEFAULT 0;
-- Import করা অর্ডার চেনার ফ্ল্যাগ: এগুলোর স্টক-প্রভাব পুরনো সাইটেই হয়ে গেছে,
-- তাই স্ট্যাটাস বদলালেও এই সাইটে স্টক নড়বে না (admin/orders/[id] এই ফ্ল্যাগ দেখে)।
ALTER TABLE orders ADD COLUMN imported INTEGER NOT NULL DEFAULT 0;
