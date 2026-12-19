import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import { asc, count, eq } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  foodCategories,
  invoices,
  menuItems,
  notifications,
  offers,
  orderItems,
  orders,
  paymentTransactions,
  payments,
  reservations,
  restaurantSettings,
  restaurantTables,
  reviews,
  roles,
  users,
} from './schema.ts';

let tablesReady = false;
let seedComplete = false;
let seedInFlight: Promise<void> | null = null;
let lastVerifiedQrBaseUrl = '';
let qrSyncInFlight: Promise<void> | null = null;

export const SCHEMA_INIT_SQL = `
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

CREATE INDEX IF NOT EXISTS "idx_menu_items_category_id" ON "menu_items" ("category_id");
CREATE INDEX IF NOT EXISTS "idx_orders_status" ON "orders" ("status");
CREATE INDEX IF NOT EXISTS "idx_orders_user_id" ON "orders" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_order_items_order_id" ON "order_items" ("order_id");
CREATE INDEX IF NOT EXISTS "idx_reservations_date_table" ON "reservations" ("reservation_date", "table_id");
CREATE INDEX IF NOT EXISTS "idx_notifications_target_role" ON "notifications" ("target_role", "is_read");
CREATE INDEX IF NOT EXISTS "idx_payments_order_id" ON "payments" ("order_id");
CREATE INDEX IF NOT EXISTS "idx_payment_tx_order_id" ON "payment_transactions" ("order_id");
`;

const REQUIRED_TABLES = [
  'roles',
  'users',
  'food_categories',
  'menu_items',
  'restaurant_tables',
  'orders',
  'order_items',
  'reservations',
  'notifications',
  'payments',
  'invoices',
  'payment_transactions',
  'refunds',
  'reviews',
  'offers',
  'restaurant_settings',
  'payment_gateway_settings',
];

export async function ensureTablesExist(): Promise<void> {
  if (tablesReady) return;

  // First check whether all required tables already exist (safe for least-privilege runtime DB users)
  const existing = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  );
  const present = new Set(existing.rows.map((row) => row.table_name));
  const missing = REQUIRED_TABLES.filter((tbl) => !present.has(tbl));
  if (missing.length === 0) {
    tablesReady = true;
    return;
  }

  // Fresh database (e.g. new Render PostgreSQL or local setup): run idempotent schema init
  const moduleDir = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
  const migrationPath = path.resolve(moduleDir, '../../drizzle/0000_init.sql');
  const ddl = fs.existsSync(migrationPath)
    ? fs.readFileSync(migrationPath, 'utf8')
    : SCHEMA_INIT_SQL;
  await pool.query(ddl);
  tablesReady = true;
}

export function isTrustedPublicQrBaseUrl(baseUrl: string): boolean {
  if (!baseUrl) return false;
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0') {
      return false;
    }
    if (hostname.startsWith('ais-dev-')) {
      return false;
    }
    return parsed.protocol === 'https:' || hostname.endsWith('.run.app') || hostname.endsWith('.a.run.app');
  } catch {
    return false;
  }
}

export async function generateTableQrDataUrl(tableNumber: string, baseUrl: string): Promise<{ qrCodeDataUrl: string; qrPath: string }> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const qrPath = `/?table=${encodeURIComponent(tableNumber)}`;
  const targetUrl = cleanBase ? `${cleanBase}${qrPath}` : qrPath;
  const qrCodeDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 320,
    margin: 2,
    color: {
      dark: '#18181B',
      light: '#FFFFFF',
    },
  });
  return { qrCodeDataUrl, qrPath };
}

export async function syncTableQrUrlsIfNeeded(baseUrl: string): Promise<void> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (!isTrustedPublicQrBaseUrl(cleanBase)) return;
  if (lastVerifiedQrBaseUrl === cleanBase) return;
  if (qrSyncInFlight) return qrSyncInFlight;

  qrSyncInFlight = (async () => {
    try {
      const existingTables = await db.select().from(restaurantTables).orderBy(asc(restaurantTables.id));
      if (existingTables.length === 0) {
        lastVerifiedQrBaseUrl = cleanBase;
        return;
      }

      const first = existingTables[0];
      const sample = await generateTableQrDataUrl(first.tableNumber, cleanBase);
      const alreadySynced = existingTables.every(
        (row) => Boolean(row.qrCodeDataUrl) && row.qrPath === `/?table=${encodeURIComponent(row.tableNumber)}`,
      ) && first.qrCodeDataUrl === sample.qrCodeDataUrl;

      if (alreadySynced) {
        lastVerifiedQrBaseUrl = cleanBase;
        return;
      }

      for (const row of existingTables) {
        const { qrCodeDataUrl, qrPath } = await generateTableQrDataUrl(row.tableNumber, cleanBase);
        await db
          .update(restaurantTables)
          .set({ qrCodeDataUrl, qrPath })
          .where(eq(restaurantTables.id, row.id));
      }
      lastVerifiedQrBaseUrl = cleanBase;
    } catch (error) {
      console.error('QR URL sync error:', error);
    } finally {
      qrSyncInFlight = null;
    }
  })();

  return qrSyncInFlight;
}

export async function ensureDatabaseSeeded(baseUrl = ''): Promise<void> {
  if (seedComplete) return;
  if (seedInFlight) return seedInFlight;

  seedInFlight = (async () => {
    try {
      // 0. Ensure all required PostgreSQL tables & indexes exist on fresh deployments
      await ensureTablesExist();

      // 1. Roles
      const roleData = [
        { name: 'customer', description: 'Restaurant guest ordering online, scanning QR tables, and booking tables.' },
        { name: 'manager', description: 'Restaurant manager overseeing menu, categories, orders, and reservations per Owner permissions.' },
        { name: 'owner', description: 'Restaurant owner with full control over menu, pricing, branding, staff permissions, tables, and analytics.' },
        { name: 'kitchen', description: 'Kitchen staff preparing live orders and updating preparation stages.' },
      ];
      for (const r of roleData) {
        await db.insert(roles).values(r).onConflictDoNothing({ target: roles.name });
      }

      // Ensure designated owner email has owner role
      const [ownerRoleRow] = await db.select().from(roles).where(eq(roles.name, 'owner')).limit(1);
      await db
        .update(users)
        .set({ role: 'owner', roleId: ownerRoleRow?.id ?? null })
        .where(eq(users.email, 'rajmali992232@gmail.com'));

      // 2. Restaurant Settings
      const [settingsCount] = await db.select({ value: count() }).from(restaurantSettings);
      if (Number(settingsCount?.value ?? 0) === 0) {
        await db.insert(restaurantSettings).values({
          restaurantName: 'Sunflower Restaurant',
          tagline: 'Good Food · Good Mood — Wood-Fired Tandoor & Authentic Maharashtrian Kitchen',
          address: 'Main Road, Karvand Naka, Shirpur, Dhule, Maharashtra 425405',
          phone: '+91 98234 56789',
          email: 'hello@sunflowerrestaurant.in',
          openingHours: '11:00 AM - 11:30 PM Daily',
          taxPercent: 5,
          acceptingOrders: true,
        });
      } else {
        await db
          .update(restaurantSettings)
          .set({ restaurantName: 'Sunflower Restaurant' })
          .where(eq(restaurantSettings.restaurantName, 'TadkaTimes'));
        await db
          .update(restaurantSettings)
          .set({ email: 'hello@sunflowerrestaurant.in' })
          .where(eq(restaurantSettings.email, 'hello@tadkatimes.in'));
      }

      // 3. Categories
      const [catCount] = await db.select({ value: count() }).from(foodCategories);
      if (Number(catCount?.value ?? 0) === 0) {
        await db.insert(foodCategories).values([
          {
            name: 'Tandoori Starters',
            slug: 'tandoori-starters',
            description: 'Charcoal-kissed kebabs and paneer marinated in hand-ground spices.',
            sortOrder: 1,
          },
          {
            name: 'Signature Curries',
            slug: 'signature-curries',
            description: 'Slow-simmered gravies finished with aromatic tempering and fresh cream.',
            sortOrder: 2,
          },
          {
            name: 'Maharashtrian Specials',
            slug: 'maharashtrian-specials',
            description: 'Authentic Khandesh & Kolhapuri regional classics from Shirpur kitchens.',
            sortOrder: 3,
          },
          {
            name: 'Dum Biryani & Rice',
            slug: 'dum-biryani-rice',
            description: 'Long-grain aged basmati sealed in earthen clay handis with saffron.',
            sortOrder: 4,
          },
          {
            name: 'Tandoor Breads',
            slug: 'tandoor-breads',
            description: 'Blistered naan, kulcha, and jowar bhakri baked fresh to order.',
            sortOrder: 5,
          },
          {
            name: 'Beverages & Sweets',
            slug: 'beverages-sweets',
            description: 'Sol kadhi, spiced chaas, mango lassi, and warm gulab jamun.',
            sortOrder: 6,
          },
        ]);
      }

      // 4. Menu Items (referencing our generated imagery + clean SVG fallback for additional items)
      const [itemCount] = await db.select({ value: count() }).from(menuItems);
      if (Number(itemCount?.value ?? 0) === 0) {
        const cats = await db.select().from(foodCategories);
        const catMap = new Map(cats.map((c) => [c.slug, c.id]));

        await db.insert(menuItems).values([
          {
            categoryId: catMap.get('tandoori-starters')!,
            name: 'Charcoal Paneer Tikka',
            description: 'Cottage cheese cubes marinated in hung curd, Kashmiri chilli, and roasted ajwain, charred over live embers with bell peppers and mint chutney.',
            price: 290,
            imageUrl: '/src/assets/images/dish_paneer_tikka_1797097230703.jpg',
            isVeg: true,
            spiceLevel: 'Medium',
            isAvailable: true,
            isFeatured: true,
            isSpecialOffer: true,
            offerLabel: 'Chef Signature',
            discountPercent: 10,
            prepTimeMinutes: 16,
          },
          {
            categoryId: catMap.get('tandoori-starters')!,
            name: 'Sunflower Mixed Tandoori Platter',
            description: 'Sizzling cast-iron platter loaded with chicken tikka, mutton seekh kebab, tandoori drumsticks, charred lemon, and pickled red onions.',
            price: 640,
            imageUrl: '/src/assets/images/dish_tandoori_platter_1797097233438.jpg',
            isVeg: false,
            spiceLevel: 'Spicy',
            isAvailable: true,
            isFeatured: true,
            isSpecialOffer: true,
            offerLabel: '15% Combo Deal',
            discountPercent: 15,
            prepTimeMinutes: 24,
          },
          {
            categoryId: catMap.get('signature-curries')!,
            name: 'Copper Handi Butter Chicken',
            description: 'Charcoal-roasted pulled chicken simmered in velvety heirloom tomato and cashew makhani gravy, finished with kasuri methi and butter.',
            price: 380,
            imageUrl: '/src/assets/images/dish_butter_chicken_1797097232983.jpg',
            isVeg: false,
            spiceLevel: 'Mild',
            isAvailable: true,
            isFeatured: true,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 20,
          },
          {
            categoryId: catMap.get('maharashtrian-specials')!,
            name: 'Shirpur Special Sunflower Thali',
            description: 'Complete regional feast featuring Kolhapuri rassa, Bharli Vangi, Khandesh shev bhaji, two crisp jowar bhakris, jeera rice, koshimbir, and gulab jamun.',
            price: 340,
            imageUrl: '/src/assets/images/dish_kolhapuri_thali_1797097233186.jpg',
            isVeg: true,
            spiceLevel: 'Spicy',
            isAvailable: true,
            isFeatured: true,
            isSpecialOffer: true,
            offerLabel: 'Shirpur Favorite',
            discountPercent: 10,
            prepTimeMinutes: 18,
          },
          {
            categoryId: catMap.get('dum-biryani-rice')!,
            name: 'Earthen Handi Chicken Dum Biryani',
            description: 'Slow-cooked saffron basmati rice layered with spiced bone-in chicken, crisp birista onions, and fresh pudina, served with burhani raita.',
            price: 360,
            imageUrl: '/src/assets/images/dish_dum_biryani_1797097233364.jpg',
            isVeg: false,
            spiceLevel: 'Medium',
            isAvailable: true,
            isFeatured: true,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 22,
          },
          {
            categoryId: catMap.get('signature-curries')!,
            name: 'Khandeshi Sev Bhaji Masala',
            description: 'Authentic Dhule-Shirpur specialty cooked in roasted dry coconut, black masala, and crisp spicy ratlami sev with sizzling garlic tempering.',
            price: 230,
            imageUrl: '/src/assets/images/dish_kolhapuri_thali_1797097233186.jpg',
            isVeg: true,
            spiceLevel: 'Spicy',
            isAvailable: true,
            isFeatured: false,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 14,
          },
          {
            categoryId: catMap.get('signature-curries')!,
            name: 'Smoked Dal Fry Handi',
            description: 'Yellow toor and moong lentils slow-simmered and finished table-side with roasted cumin, dry red chillies, and pure cow ghee.',
            price: 210,
            imageUrl: '',
            isVeg: true,
            spiceLevel: 'Medium',
            isAvailable: true,
            isFeatured: false,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 12,
          },
          {
            categoryId: catMap.get('tandoor-breads')!,
            name: 'Roasted Garlic Butter Naan',
            description: 'Hand-stretched refined flour flatbread baked on tandoor walls, brushed generously with chopped roasted garlic and cultured butter.',
            price: 75,
            imageUrl: '',
            isVeg: true,
            spiceLevel: 'Mild',
            isAvailable: true,
            isFeatured: false,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 8,
          },
          {
            categoryId: catMap.get('tandoor-breads')!,
            name: 'Hand-Patted Jowar Bhakri',
            description: 'Traditional Maharashtrian millet flatbread roasted over open flame until crisp and smoky.',
            price: 45,
            imageUrl: '',
            isVeg: true,
            spiceLevel: 'Mild',
            isAvailable: true,
            isFeatured: false,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 8,
          },
          {
            categoryId: catMap.get('beverages-sweets')!,
            name: 'Kokum Sol Kadhi & Masala Chaas',
            description: 'Chilled coastal kokum and coconut milk digestive infused with green chilli, coriander, and roasted cumin.',
            price: 95,
            imageUrl: '',
            isVeg: true,
            spiceLevel: 'Mild',
            isAvailable: true,
            isFeatured: false,
            isSpecialOffer: false,
            offerLabel: '',
            discountPercent: 0,
            prepTimeMinutes: 5,
          },
          {
            categoryId: catMap.get('beverages-sweets')!,
            name: 'Warm Khoya Gulab Jamun (2 Pcs)',
            description: 'Golden cardamom-scented milk dumplings soaked in warm saffron and rosewater syrup, topped with slivered pistachios.',
            price: 110,
            imageUrl: '',
            isVeg: true,
            spiceLevel: 'Mild',
            isAvailable: true,
            isFeatured: false,
            isSpecialOffer: true,
            offerLabel: 'Sweet Finish',
            discountPercent: 10,
            prepTimeMinutes: 6,
          },
        ]);
      }

      // 5. Reconcile exact 20 Restaurant Tables ("Table 1" through "Table 20") with QR codes
      const tableBlueprint = [
        { tableNumber: 'Table 1', capacity: 2, zone: 'Window Alcove', defaultStatus: 'available' },
        { tableNumber: 'Table 2', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'occupied' },
        { tableNumber: 'Table 3', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'available' },
        { tableNumber: 'Table 4', capacity: 6, zone: 'Family Lounge', defaultStatus: 'reserved' },
        { tableNumber: 'Table 5', capacity: 6, zone: 'Family Lounge', defaultStatus: 'available' },
        { tableNumber: 'Table 6', capacity: 8, zone: 'Private Sunflower Pavilion', defaultStatus: 'available' },
        { tableNumber: 'Table 7', capacity: 2, zone: 'Window Alcove', defaultStatus: 'available' },
        { tableNumber: 'Table 8', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'available' },
        { tableNumber: 'Table 9', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'available' },
        { tableNumber: 'Table 10', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'available' },
        { tableNumber: 'Table 11', capacity: 2, zone: 'Garden Patio', defaultStatus: 'available' },
        { tableNumber: 'Table 12', capacity: 4, zone: 'Garden Patio', defaultStatus: 'available' },
        { tableNumber: 'Table 13', capacity: 6, zone: 'Family Lounge', defaultStatus: 'available' },
        { tableNumber: 'Table 14', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'available' },
        { tableNumber: 'Table 15', capacity: 4, zone: 'Main Dining Hall', defaultStatus: 'available' },
        { tableNumber: 'Table 16', capacity: 6, zone: 'Family Lounge', defaultStatus: 'available' },
        { tableNumber: 'Table 17', capacity: 2, zone: 'Window Alcove', defaultStatus: 'available' },
        { tableNumber: 'Table 18', capacity: 4, zone: 'Garden Patio', defaultStatus: 'available' },
        { tableNumber: 'Table 19', capacity: 8, zone: 'Private Sunflower Pavilion', defaultStatus: 'available' },
        { tableNumber: 'Table 20', capacity: 10, zone: 'Private Sunflower Pavilion', defaultStatus: 'available' },
      ];

      const existingTables = await db.select().from(restaurantTables).orderBy(asc(restaurantTables.id));
      for (let idx = 0; idx < tableBlueprint.length; idx++) {
        const spec = tableBlueprint[idx];
        const byName = existingTables.find((t) => t.tableNumber === spec.tableNumber);
        const legacyRow = !byName && idx < 6 ? existingTables.find((t) => t.tableNumber === `T-0${idx + 1}`) : undefined;
        const targetRow = byName ?? legacyRow;

        if (targetRow) {
          const expectedQrPath = `/?table=${encodeURIComponent(spec.tableNumber)}`;
          const needsRename = targetRow.tableNumber !== spec.tableNumber;
          const needsQr = !targetRow.qrCodeDataUrl || targetRow.qrPath !== expectedQrPath;
          if (needsRename || needsQr) {
            const qr = needsQr
              ? await generateTableQrDataUrl(spec.tableNumber, baseUrl)
              : { qrCodeDataUrl: targetRow.qrCodeDataUrl ?? '', qrPath: targetRow.qrPath ?? expectedQrPath };
            await db
              .update(restaurantTables)
              .set({
                tableNumber: spec.tableNumber,
                capacity: targetRow.capacity || spec.capacity,
                zone: targetRow.zone || spec.zone,
                qrCodeDataUrl: qr.qrCodeDataUrl,
                qrPath: qr.qrPath,
              })
              .where(eq(restaurantTables.id, targetRow.id));
          }
        } else {
          const { qrCodeDataUrl, qrPath } = await generateTableQrDataUrl(spec.tableNumber, baseUrl);
          await db.insert(restaurantTables).values({
            tableNumber: spec.tableNumber,
            capacity: spec.capacity,
            zone: spec.zone,
            status: spec.defaultStatus,
            qrCodeDataUrl,
            qrPath,
          });
        }
      }

      // 6. Special Offers / Promo Codes
      const [offerCount] = await db.select({ value: count() }).from(offers);
      if (Number(offerCount?.value ?? 0) === 0) {
        await db.insert(offers).values([
          {
            code: 'SUNFLOWER15',
            title: 'Shirpur Launch Feast',
            description: 'Flat 15% off on dine-in & online orders above ₹500.',
            discountPercent: 15,
            minOrderAmount: 500,
            isActive: true,
            validUntil: '2026-12-31',
          },
          {
            code: 'FAMILY20',
            title: 'Weekend Family Thali Offer',
            description: '20% off on orders above ₹1,100 across platters and biryanis.',
            discountPercent: 20,
            minOrderAmount: 1100,
            isActive: true,
            validUntil: '2026-12-31',
          },
        ]);
      }

      // 7. Reviews
      const [reviewCount] = await db.select({ value: count() }).from(reviews);
      if (Number(reviewCount?.value ?? 0) === 0) {
        await db.insert(reviews).values([
          {
            customerName: 'Aarav Deshmukh',
            rating: 5,
            comment: 'Best Khandeshi Sev Bhaji and Butter Chicken in Shirpur. Scanning the table QR and tracking our food live made dinner effortless.',
            isFeatured: true,
          },
          {
            customerName: 'Priya Patil',
            rating: 5,
            comment: 'We reserved Table T-04 for our family anniversary. The manager approved our booking within minutes and the Tandoori Platter came out sizzling.',
            isFeatured: true,
          },
          {
            customerName: 'Rohan Kulkarni',
            rating: 4,
            comment: 'Authentic spice balance in the Dum Biryani and super crisp garlic naan. Great ambience near Karvand Naka.',
            isFeatured: true,
          },
        ]);
      }

      // 8. Seed initial active kitchen orders & reservations if completely empty so Kitchen/Manager dashboards are immediately operational
      const [orderCount] = await db.select({ value: count() }).from(orders);
      if (Number(orderCount?.value ?? 0) === 0) {
        const allTables = await db.select().from(restaurantTables);
        const allMenu = await db.select().from(menuItems);
        const t2 = allTables.find((t) => t.tableNumber === 'Table 2' || t.tableNumber === 'T-02') ?? allTables[1] ?? allTables[0];
        const t4 = allTables.find((t) => t.tableNumber === 'Table 4' || t.tableNumber === 'T-04') ?? allTables[3] ?? allTables[1];
        const butterChicken = allMenu.find((m) => m.name.includes('Butter Chicken')) ?? allMenu[0];
        const garlicNaan = allMenu.find((m) => m.name.includes('Garlic Butter Naan')) ?? allMenu[1];
        const paneerTikka = allMenu.find((m) => m.name.includes('Paneer Tikka')) ?? allMenu[0];
        const biryani = allMenu.find((m) => m.name.includes('Biryani')) ?? allMenu[0];

        if (t2 && butterChicken && garlicNaan && paneerTikka && biryani) {
          const [order1] = await db
            .insert(orders)
            .values({
              orderCode: 'SR-1041',
              tableId: t2.id,
              customerName: 'Sanket Chaudhary',
              customerPhone: '+91 98230 11223',
              orderType: 'qr_table',
              status: 'preparing',
              subtotal: 530,
              discountAmount: 0,
              taxAmount: 26.5,
              totalAmount: 556.5,
              specialNotes: 'Less spicy butter chicken, extra mint chutney',
            })
            .returning();

          await db.insert(orderItems).values([
            {
              orderId: order1.id,
              menuItemId: butterChicken.id,
              itemName: butterChicken.name,
              unitPrice: butterChicken.price,
              quantity: 1,
              lineTotal: butterChicken.price,
            },
            {
              orderId: order1.id,
              menuItemId: garlicNaan.id,
              itemName: garlicNaan.name,
              unitPrice: garlicNaan.price,
              quantity: 2,
              lineTotal: garlicNaan.price * 2,
            },
          ]);

          await db.insert(payments).values({
            orderId: order1.id,
            amount: order1.totalAmount,
            method: 'upi',
            status: 'paid',
            transactionRef: 'UPI-SR1041-8891',
          });

          const [order2] = await db
            .insert(orders)
            .values({
              orderCode: 'SR-1042',
              tableId: null,
              customerName: 'Neha Sonawane',
              customerPhone: '+91 97654 22110',
              orderType: 'takeaway',
              status: 'pending',
              subtotal: 650,
              discountAmount: 0,
              taxAmount: 32.5,
              totalAmount: 682.5,
              specialNotes: 'Pack raita separately',
            })
            .returning();

          await db.insert(orderItems).values([
            {
              orderId: order2.id,
              menuItemId: paneerTikka.id,
              itemName: paneerTikka.name,
              unitPrice: paneerTikka.price,
              quantity: 1,
              lineTotal: paneerTikka.price,
            },
            {
              orderId: order2.id,
              menuItemId: biryani.id,
              itemName: biryani.name,
              unitPrice: biryani.price,
              quantity: 1,
              lineTotal: biryani.price,
            },
          ]);

          await db.insert(payments).values({
            orderId: order2.id,
            amount: order2.totalAmount,
            method: 'pay_at_table',
            status: 'pending',
            transactionRef: 'COD-SR1042',
          });
        }

        if (t4) {
          const today = new Date().toISOString().slice(0, 10);
          await db.insert(reservations).values([
            {
              reservationCode: 'RES-501',
              tableId: t4.id,
              customerName: 'Vikram Mahajan',
              customerEmail: 'vikram.mahajan@example.com',
              customerPhone: '+91 94221 55443',
              reservationDate: today,
              reservationTime: '20:00',
              guestsCount: 5,
              status: 'accepted',
              specialRequests: 'Birthday dinner setup',
            },
            {
              reservationCode: 'RES-502',
              tableId: allTables[2]?.id ?? t4.id,
              customerName: 'Komal Borse',
              customerEmail: 'komal.borse@example.com',
              customerPhone: '+91 99210 77889',
              reservationDate: today,
              reservationTime: '21:00',
              guestsCount: 4,
              status: 'pending',
              specialRequests: 'Quiet corner seating preferred',
            },
          ]);
        }

        await db.insert(notifications).values([
          {
            targetRole: 'kitchen',
            title: 'New Order SR-1042',
            message: 'Takeaway order from Neha Sonawane (2 items) is awaiting preparation.',
            type: 'order',
          },
          {
            targetRole: 'manager',
            title: 'Pending Table Reservation RES-502',
            message: 'Komal Borse requested Table T-03 for 4 guests tonight at 21:00.',
            type: 'reservation',
          },
        ]);
      }

      // 9. Ensure every order has an invoice and initial payment_transaction record
      const allOrdersForInv = await db.select().from(orders).orderBy(asc(orders.id));
      if (allOrdersForInv.length > 0) {
        const existingInvoices = await db.select().from(invoices);
        const invoicedOrderIds = new Set(existingInvoices.map((i) => i.orderId));
        const allPayments = await db.select().from(payments);
        const paymentByOrderId = new Map(allPayments.map((p) => [p.orderId, p]));
        const allTables = await db.select().from(restaurantTables);
        const tableMap = new Map(allTables.map((t) => [t.id, t]));
        const [settingsRow] = await db.select().from(restaurantSettings).limit(1);
        const taxPct = settingsRow?.taxPercent ?? 5;

        for (const ord of allOrdersForInv) {
          if (invoicedOrderIds.has(ord.id)) continue;
          const pay = paymentByOrderId.get(ord.id);
          const issuedDate = ord.createdAt ?? new Date();
          const dateStamp = issuedDate.toISOString().slice(0, 10).replace(/-/g, '');
          const invoiceNumber = `INV-${dateStamp}-${String(ord.id).padStart(4, '0')}`;
          const [inv] = await db
            .insert(invoices)
            .values({
              invoiceNumber,
              orderId: ord.id,
              paymentId: pay?.id ?? null,
              userId: ord.userId,
              accessToken: crypto.randomBytes(24).toString('hex'),
              customerName: ord.customerName,
              customerPhone: ord.customerPhone ?? '',
              tableNumber: ord.tableId ? tableMap.get(ord.tableId)?.tableNumber ?? '' : '',
              subtotal: ord.subtotal,
              discountAmount: ord.discountAmount,
              taxPercent: taxPct,
              taxAmount: ord.taxAmount,
              totalAmount: ord.totalAmount,
              paymentMethod: pay?.method ?? 'cash',
              paymentStatus: pay?.status ?? 'pending',
              transactionRef: pay?.transactionRef ?? '',
              issuedAt: issuedDate,
            })
            .onConflictDoNothing({ target: invoices.orderId })
            .returning();

          if (inv && pay) {
            await db
              .insert(paymentTransactions)
              .values({
                paymentId: pay.id,
                orderId: ord.id,
                gateway: pay.gateway || 'internal',
                method: pay.method,
                amount: pay.amount,
                currency: 'INR',
                status: pay.status === 'paid' ? 'succeeded' : 'pending',
                idempotencyKey: `seed-${ord.id}-${pay.id}`,
              })
              .onConflictDoNothing({ target: paymentTransactions.idempotencyKey });
          }
        }
      }

      seedComplete = true;
    } catch (error) {
      console.error('Database seed error:', error);
      seedInFlight = null;
      throw error;
    }
  })();

  return seedInFlight;
}
