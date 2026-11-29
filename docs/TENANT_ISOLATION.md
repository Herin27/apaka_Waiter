# Multi-Tenant Data Isolation Architecture & Audit Checklist (Part S1)

## 1. Core Isolation Mechanism
- **AsyncLocalStorage Context (`server/src/context/tenantContext.js`):** Every incoming HTTP request is wrapped in an isolated `AsyncLocalStorage` store holding `{ restaurantId, bypassTenantScope }`.
- **Mongoose Plugin (`server/src/models/plugins/tenantScope.plugin.js`):** Automatically injects `{ restaurantId }` into `find`, `findOne`, `findOneAndUpdate`, `findOneAndDelete`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, `countDocuments`, `distinct`, `insertMany`, and `aggregate` (`$match` prepended).
- **Fail-Closed Guarantee:** Any query executed on a tenant model when `restaurantId` is absent from `AsyncLocalStorage` throws `[TenantIsolationError]` unless explicitly wrapped in `withoutTenantScope(...)` (used strictly for login lookup, QR lookup, superadmin cross-tenant tools, and background cron jobs).
- **404 Non-Disclosure:** Cross-tenant ID lookups return `404 Not Found` rather than `403 Forbidden` so attackers cannot enumerate valid ObjectIds belonging to other hotels.

## 2. Tenant-Scoped Models & Unique Indexes

| Model | `restaurantId` Field & Index | Tenant-Scoped Unique Indexes | Plugin Applied |
|---|---|---|---|
| `Restaurant` | Root Tenant (`_id`) | `slug` (unique) | Root |
| `Branch` | `restaurantId` (indexed) | `{ restaurantId, name }`, `slug` | Yes |
| `User` | `restaurantId` (indexed, `null` for `superadmin`) | `email` | Yes |
| `Table` | `restaurantId` (indexed) | `{ restaurantId, branchId, name }`, `qrToken` | Yes |
| `Category` | `restaurantId` (indexed) | `{ restaurantId, branchId, 'name.en' }` | Yes |
| `MenuItem` | `restaurantId` (indexed) | `{ restaurantId, slug }` | Yes |
| `TableSession` | `restaurantId` (indexed) | `{ restaurantId, tableId, status }` | Yes |
| `Order` | `restaurantId` (indexed) | `{ restaurantId, sessionId, idempotencyKey }` | Yes |
| `WaiterCall` | `restaurantId` (indexed) | `{ restaurantId, branchId, status }` | Yes |
| `Payment` | `restaurantId` (indexed) | `{ restaurantId, sessionId }` | Yes |
| `Coupon` | `restaurantId` (indexed) | `{ restaurantId, branchId, code }` | Yes |
| `Feedback` | `restaurantId` (indexed) | `{ restaurantId, branchId, createdAt }` | Yes |
| `Ingredient` | `restaurantId` (indexed) | `{ restaurantId, branchId, name }` | Yes |
| `Customer` | `restaurantId` (indexed) | `{ restaurantId, phone }` | Yes |
| `ActivityLog` | `restaurantId` (indexed) | `{ restaurantId, branchId, createdAt }` | Yes |

## 3. Endpoints & Socket.io Isolation Matrix

- **`/api/v1/auth/*`:** `protect` verifies JWT, loads user via `withoutTenantScope`, rejects any JWT whose `restaurantId` claim diverges from `user.restaurantId`, and binds `setActiveTenantOnRequest(user.restaurantId)`.
- **`/api/v1/public/*`:**
  - `GET /public/menu/:branchSlug/:qrToken` & `POST /public/session/start` validate `branchSlug` + `qrToken` together, then call `setActiveTenantOnRequest(branch.restaurantId)`.
  - All cart, order, call, bill, loyalty, and feedback routes require `requireCustomerSession`, which binds `setActiveTenantOnRequest(session.restaurantId)`.
- **`/api/v1/orders/*`, `/tables/*`, `/menu-items/*`, `/categories/*`, `/staff/*`, `/payments/*`, `/coupons/*`, `/inventory/*`, `/analytics/*`, `/admin/*`:** Protected by `protect` + `branchScope` + `tenantScopePlugin`. Client-supplied `restaurantId` in `req.body` is stripped.
- **Socket.io Rooms (`server/src/sockets/index.js`):**
  - Staff auto-join `restaurant:<restaurantId>` and `branch:<branchId>` from their authenticated user record.
  - Manual `join:restaurant`, `join:branch`, and `join:session` events verify ownership against the database before joining and reject cross-tenant attempts.
