-- Sunflower Restaurant - Idempotent PostgreSQL Schema Initialization
-- Safe to run multiple times on a new or existing database.

CREATE TABLE IF NOT EXISTS "roles" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL UNIQUE,
  "description" text NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "phone" text DEFAULT '',
  "address" text DEFAULT '',
  "password_hash" text,
  "role_id" integer REFERENCES "roles"("id"),
  "role" text NOT NULL DEFAULT 'customer',
  "permissions" text DEFAULT '',
  "reset_code" text,
  "reset_expires_at" timestamp,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "food_categories" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL UNIQUE,
  "slug" text NOT NULL UNIQUE,
  "description" text DEFAULT '',
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "menu_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "category_id" integer NOT NULL REFERENCES "food_categories"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "description" text NOT NULL,
  "price" double precision NOT NULL,
  "image_url" text DEFAULT '',
  "is_veg" boolean NOT NULL DEFAULT true,
  "spice_level" text NOT NULL DEFAULT 'Medium',
  "is_available" boolean NOT NULL DEFAULT true,
  "is_featured" boolean NOT NULL DEFAULT false,
  "is_special_offer" boolean NOT NULL DEFAULT false,
  "offer_label" text DEFAULT '',
  "discount_percent" integer NOT NULL DEFAULT 0,
  "prep_time_minutes" integer NOT NULL DEFAULT 18,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "restaurant_tables" (
  "id" serial PRIMARY KEY NOT NULL,
  "table_number" text NOT NULL UNIQUE,
  "capacity" integer NOT NULL DEFAULT 4,
  "zone" text NOT NULL DEFAULT 'Main Dining Hall',
  "status" text NOT NULL DEFAULT 'available',
  "qr_code_data_url" text DEFAULT '',
  "qr_path" text DEFAULT '',
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "orders" (
  "id" serial PRIMARY KEY NOT NULL,
  "order_code" text NOT NULL UNIQUE,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "table_id" integer REFERENCES "restaurant_tables"("id") ON DELETE SET NULL,
  "customer_name" text NOT NULL,
  "customer_phone" text DEFAULT '',
  "order_type" text NOT NULL DEFAULT 'dine_in',
  "status" text NOT NULL DEFAULT 'pending',
  "subtotal" double precision NOT NULL DEFAULT 0,
  "discount_amount" double precision NOT NULL DEFAULT 0,
  "tax_amount" double precision NOT NULL DEFAULT 0,
  "total_amount" double precision NOT NULL DEFAULT 0,
  "promo_code" text DEFAULT '',
  "special_notes" text DEFAULT '',
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "order_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "menu_item_id" integer REFERENCES "menu_items"("id") ON DELETE SET NULL,
  "item_name" text NOT NULL,
  "unit_price" double precision NOT NULL,
  "quantity" integer NOT NULL,
  "line_total" double precision NOT NULL
);

CREATE TABLE IF NOT EXISTS "reservations" (
  "id" serial PRIMARY KEY NOT NULL,
  "reservation_code" text NOT NULL UNIQUE,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "table_id" integer NOT NULL REFERENCES "restaurant_tables"("id") ON DELETE CASCADE,
  "customer_name" text NOT NULL,
  "customer_email" text DEFAULT '',
  "customer_phone" text NOT NULL,
  "reservation_date" text NOT NULL,
  "reservation_time" text NOT NULL,
  "guests_count" integer NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "special_requests" text DEFAULT '',
  "manager_note" text DEFAULT '',
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" serial PRIMARY KEY NOT NULL,
  "target_role" text NOT NULL DEFAULT 'all',
  "user_id" integer REFERENCES "users"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "type" text NOT NULL DEFAULT 'order',
  "reference_id" integer,
  "is_read" boolean NOT NULL DEFAULT false,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "payments" (
  "id" serial PRIMARY KEY NOT NULL,
  "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "amount" double precision NOT NULL,
  "currency" text NOT NULL DEFAULT 'INR',
  "method" text NOT NULL DEFAULT 'cash',
  "gateway" text NOT NULL DEFAULT 'internal',
  "status" text NOT NULL DEFAULT 'pending',
  "transaction_ref" text NOT NULL,
  "gateway_order_id" text,
  "gateway_payment_id" text,
  "paid_at" timestamp,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "invoices" (
  "id" serial PRIMARY KEY NOT NULL,
  "invoice_number" text NOT NULL UNIQUE,
  "order_id" integer NOT NULL UNIQUE REFERENCES "orders"("id") ON DELETE CASCADE,
  "payment_id" integer REFERENCES "payments"("id") ON DELETE SET NULL,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "access_token" text NOT NULL,
  "customer_name" text NOT NULL,
  "customer_phone" text DEFAULT '',
  "table_number" text DEFAULT '',
  "subtotal" double precision NOT NULL DEFAULT 0,
  "discount_amount" double precision NOT NULL DEFAULT 0,
  "tax_percent" double precision NOT NULL DEFAULT 5,
  "tax_amount" double precision NOT NULL DEFAULT 0,
  "total_amount" double precision NOT NULL DEFAULT 0,
  "payment_method" text NOT NULL DEFAULT 'cash',
  "payment_status" text NOT NULL DEFAULT 'pending',
  "transaction_ref" text DEFAULT '',
  "issued_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "payment_transactions" (
  "id" serial PRIMARY KEY NOT NULL,
  "payment_id" integer NOT NULL REFERENCES "payments"("id") ON DELETE CASCADE,
  "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "gateway" text NOT NULL DEFAULT 'internal',
  "gateway_order_id" text,
  "gateway_payment_id" text,
  "gateway_signature" text,
  "method" text NOT NULL,
  "amount" double precision NOT NULL,
  "currency" text NOT NULL DEFAULT 'INR',
  "status" text NOT NULL,
  "failure_reason" text DEFAULT '',
  "idempotency_key" text UNIQUE,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "refunds" (
  "id" serial PRIMARY KEY NOT NULL,
  "refund_code" text NOT NULL UNIQUE,
  "payment_id" integer NOT NULL REFERENCES "payments"("id") ON DELETE CASCADE,
  "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "invoice_id" integer REFERENCES "invoices"("id") ON DELETE SET NULL,
  "processed_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "gateway_refund_id" text,
  "amount" double precision NOT NULL,
  "reason" text NOT NULL,
  "status" text NOT NULL DEFAULT 'processed',
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "reviews" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "menu_item_id" integer REFERENCES "menu_items"("id") ON DELETE SET NULL,
  "customer_name" text NOT NULL,
  "rating" integer NOT NULL,
  "comment" text NOT NULL,
  "is_featured" boolean NOT NULL DEFAULT true,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "offers" (
  "id" serial PRIMARY KEY NOT NULL,
  "code" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "discount_percent" integer NOT NULL,
  "min_order_amount" double precision NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "valid_until" text NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "restaurant_settings" (
  "id" serial PRIMARY KEY NOT NULL,
  "restaurant_name" text NOT NULL DEFAULT 'Sunflower Restaurant',
  "tagline" text NOT NULL DEFAULT 'Good Food · Good Mood — Wood-Fired Tandoor & Authentic Maharashtrian Kitchen',
  "about_text" text NOT NULL DEFAULT 'Hand-ground Khandeshi spices, live charcoal tandoor, and slow-simmered family recipes served fresh in Shirpur, Dhule.',
  "logo_url" text NOT NULL DEFAULT '',
  "hero_banner_url" text NOT NULL DEFAULT '',
  "address" text NOT NULL DEFAULT 'Main Road, Karvand Naka, Shirpur, Dhule, Maharashtra 425405',
  "phone" text NOT NULL DEFAULT '+91 98234 56789',
  "email" text NOT NULL DEFAULT 'hello@sunflowerrestaurant.in',
  "opening_hours" text NOT NULL DEFAULT '11:00 AM - 11:30 PM Daily',
  "tax_percent" double precision NOT NULL DEFAULT 5,
  "accepting_orders" boolean NOT NULL DEFAULT true,
  "default_manager_permissions" text NOT NULL DEFAULT '{"canEditMenu":true,"canEditCategories":true,"canManageOrders":true,"canManageReservations":true,"canManageTables":true,"canViewReports":true,"canManageOffers":true,"canEditSettings":false}',
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "payment_gateway_settings" (
  "id" serial PRIMARY KEY NOT NULL,
  "provider" text NOT NULL UNIQUE DEFAULT 'razorpay',
  "key_id" text NOT NULL DEFAULT '',
  "encrypted_key_secret" text NOT NULL DEFAULT '',
  "encrypted_webhook_secret" text NOT NULL DEFAULT '',
  "mode" text NOT NULL DEFAULT 'unconfigured',
  "last_tested_at" timestamp,
  "last_test_status" text NOT NULL DEFAULT '',
  "last_test_message" text NOT NULL DEFAULT '',
  "updated_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp DEFAULT now()
);

-- Helpful lookup indexes for production performance
CREATE INDEX IF NOT EXISTS "idx_menu_items_category_id" ON "menu_items" ("category_id");
CREATE INDEX IF NOT EXISTS "idx_orders_status" ON "orders" ("status");
CREATE INDEX IF NOT EXISTS "idx_orders_user_id" ON "orders" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_order_items_order_id" ON "order_items" ("order_id");
CREATE INDEX IF NOT EXISTS "idx_reservations_date_table" ON "reservations" ("reservation_date", "table_id");
CREATE INDEX IF NOT EXISTS "idx_notifications_target_role" ON "notifications" ("target_role", "is_read");
CREATE INDEX IF NOT EXISTS "idx_payments_order_id" ON "payments" ("order_id");
CREATE INDEX IF NOT EXISTS "idx_payment_tx_order_id" ON "payment_transactions" ("order_id");
