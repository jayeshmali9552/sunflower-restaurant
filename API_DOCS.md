# Sunflower Restaurant — REST API & Socket.IO Documentation

Base URL:
- Local full-stack: `http://localhost:3000`
- Production split deploy: `https://<your-render-service>.onrender.com`

Authentication header (for protected endpoints):
```
Authorization: Bearer <JWT_OR_FIREBASE_ID_TOKEN>
```

Roles: `customer`, `kitchen`, `manager`, `owner`.

---

## 1. Health & Diagnostics

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/healthz` | Public | Lightweight uptime probe (`{ ok: true, status: "up" }`). |
| GET | `/api/health` | Public | Checks PostgreSQL connectivity, connection mode (`DATABASE_URL` / `SQL_HOST`), table count, and CORS configuration count. |
| GET | `/api/payments/config` | Public | Returns safe Razorpay availability (`razorpayConfigured`, public `keyId`, `mode`). Never exposes secrets. |
| GET | `/api/payments/health` | Public | Detailed safe gateway diagnostics (`credentialSource`, `sdkInitialized`, `databaseConfigLoaded`, `razorpayApiConnection`, `configError`). |

---

## 2. Authentication & Profile

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/auth/setup-status` | Public | Checks whether an Owner or Manager account exists. |
| POST | `/api/auth/claim-manager` | Public | One-time bootstrap claim when no Owner/Manager exists yet. |
| POST | `/api/auth/register` | Public | Register a new customer account (`name`, `email`, `phone`, `address`, `password`). |
| POST | `/api/auth/login` | Public | Sign in with email and password; returns JWT `token` and `user`. |
| POST | `/api/auth/forgot-password` | Public | Generates a temporary reset code (requires SMTP setup before hiding code from response). |
| POST | `/api/auth/reset-password` | Public | Resets password using `email`, `resetCode`, `newPassword`. |
| POST | `/api/auth/sync` | Auth | Syncs a verified Firebase Auth user with PostgreSQL. |
| GET | `/api/profile` | Auth | Returns the signed-in user's profile and resolved permissions. |
| PUT | `/api/profile` | Auth | Updates signed-in user's `name`, `phone`, and `address`. |

---

## 3. Public Storefront, Menu, Tables & Reviews

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/bootstrap` | Optional | Loads active categories, menu items, tables, offers, reviews, and restaurant settings. |
| GET | `/api/menu` | Public | Filterable menu query (`category`, `vegOnly`, `search`, `featured`). |
| GET | `/api/tables/availability` | Public | Checks table availability for `date`, `time`, and `guests`. |
| POST | `/api/reviews` | Optional | Submits a customer rating and review. |

---

## 4. Orders & Kitchen Workflow

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/orders` | Optional | Places an order (`cash`, `pay_at_table`, or online Razorpay methods). Returns `503` if online method selected while Razorpay is unconfigured; returns `502` if Razorpay SDK order creation fails. Creates invoice automatically. |
| GET | `/api/orders` | Auth | Lists orders (Owner/Manager/Kitchen see all; Customer sees their own). |
| GET | `/api/orders/track/:orderCode` | Optional | Looks up live order status by order code (e.g., `ORD-...`). |
| PATCH | `/api/orders/:id/status` | Auth (Staff) | Advances order stage (`pending` → `preparing` → `ready` → `completed` / `cancelled`). |

---

## 5. Payments, Razorpay & Invoices

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/payments/razorpay/create-order` | Optional | Initializes a real Razorpay order for an existing unpaid order. |
| POST | `/api/payments/razorpay/verify` | Optional | Verifies HMAC-SHA256 Razorpay signature server-side and marks payment + invoice paid idempotently. |
| POST | `/api/payments/razorpay/failed` | Optional | Records failed or cancelled payment attempt without fake success. |
| POST | `/api/payments/razorpay/webhook` | Webhook Sig | Verifies `X-Razorpay-Signature` and reconciles payment status idempotently. |
| GET | `/api/invoices/:invoiceNumber` | Auth / Token | Returns invoice details (requires Owner/Manager, owner of order, or `token` query param). |
| GET | `/api/invoices/:invoiceNumber/pdf` | Auth / Token | Streams generated PDF invoice (`application/pdf`). |

---

## 6. Reservations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/reservations` | Optional | Creates a table reservation with conflict check. |
| GET | `/api/reservations` | Auth | Lists reservations (staff sees all; customer sees own). |
| GET | `/api/reservations/lookup` | Public | Looks up reservation status by `?code=RES-...`. |
| PATCH | `/api/reservations/:id/status` | Manager/Owner (`canManageReservations`) | Accepts, rejects, or cancels a reservation and updates table status. |

---

## 7. Notifications

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/notifications` | Auth | Fetches role/user scoped notifications. |
| PATCH | `/api/notifications/:id/read` | Auth | Marks a single notification read. |
| POST | `/api/notifications/read-all` | Auth | Marks all visible notifications read. |

---

## 8. Admin, Manager & Owner Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/admin/upload-image` | Auth (Staff) | Uploads dish/logo/banner image (Cloudinary when configured, validated base64 fallback otherwise). |
| GET | `/api/admin/analytics` | `canViewReports` | Revenue, orders, customers, top dishes, and timeline (`period=daily|weekly|monthly|yearly`). |
| GET | `/api/admin/billing` | Owner / Manager | Filterable payment ledger, transactions, refunds, and totals. |
| PATCH | `/api/admin/payments/:paymentId/confirm-cash` | Owner / Manager | Confirms cash / pay-at-table payment collected. |
| POST | `/api/admin/billing/refund` | Owner / Manager | Processes full or partial refund (Razorpay API refund when online). |
| GET | `/api/admin/billing/export/csv` | Owner / Manager | Exports billing report CSV. |
| GET | `/api/admin/billing/export/pdf` | Owner / Manager | Exports billing report PDF. |
| POST/PUT/DELETE | `/api/admin/categories` (`/:id`) | `canEditCategories` | Manages food categories. |
| POST/PUT/PATCH/DELETE | `/api/admin/menu` (`/:id`, `/:id/availability`) | `canEditMenu` | Manages menu dishes and stock availability. |
| POST/PUT/DELETE | `/api/admin/tables` (`/:id`) | `canManageTables` (delete: Owner) | Manages dining tables. |
| POST | `/api/admin/tables/:id/regenerate-qr` | `canManageTables` | Regenerates QR code for one table. |
| POST | `/api/admin/tables/regenerate-all-qr` | `canManageTables` | Regenerates QR codes for all tables. |
| POST/DELETE | `/api/admin/offers` (`/:id`) | `canManageOffers` | Manages promo codes & offers. |
| GET | `/api/admin/users` | Owner / Manager | Lists customers and staff accounts. |
| POST | `/api/admin/users/staff` | Owner | Creates Manager or Kitchen staff account. |
| PATCH | `/api/admin/users/:id/role` | Owner | Changes user role. |
| PATCH | `/api/admin/users/:id/permissions` | Owner | Updates granular Manager permissions. |
| DELETE | `/api/admin/users/:id` | Owner | Removes a non-owner user account. |
| PUT | `/api/admin/settings` | `canEditSettings` | Updates restaurant name, tagline, address, hours, tax, logo, hero banner, default permissions. |
| GET/PUT/DELETE | `/api/admin/payment-gateway` | Owner | Reads masked status, saves encrypted Razorpay keys & runs live verification, or clears dashboard override. |
| POST | `/api/admin/payment-gateway/test` | Owner | Tests live connection to Razorpay API. |
| GET | `/api/admin/export-project` | Owner | Downloads `Sunflower_Complete_Project.zip`. |
| GET | `/api/admin/export-backend` | Owner | Downloads standalone `Sunflower_Backend.zip`. |

---

## 9. Socket.IO Real-Time Events

Client room subscriptions (automatically re-joined on reconnect):
- `join:role` (`owner` | `manager` | `kitchen` | `customer`)
- `join:user` (`userId`)
- `join:order` (`orderCode`)

Server broadcast events:
- `order:created`, `order:updated`
- `reservation:created`, `reservation:updated`
- `menu:updated`, `table:updated`, `settings:updated`, `review:created`
- `billing:updated`, `paymentGateway:updated`
