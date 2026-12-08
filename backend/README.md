# BidSphere Backend Setup

## Windows PowerShell commands

```powershell
cd "C:\Users\medha\OneDrive\Desktop\Online Auction Management System\backend"
npm install
npm run dev
```

Open:

- Health: `http://localhost:5000/api/health`
- Database: `http://localhost:5000/api/db-test`

Stop the server with `Ctrl+C`.

## Environment

Copy `.env.example` to `.env` and configure:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=online_auction_system
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=2h
CORS_ORIGIN=http://localhost:3000
```

Never commit `.env`.

## Database setup

Start MySQL 8+ in MySQL Workbench or Windows Services. Then execute:

1. `database/schema.sql`
2. `database/sample_data.sql`
3. `database/views.sql`
4. `database/functions.sql`
5. `database/procedures.sql`
6. `database/triggers.sql`

Run the database test again after setup.

### Seller Studio upgrade

After applying the existing schema, apply `database/migrations/2026-12-08-seller-studio.sql` once to add store/product details, fulfillment status, and notification links without dropping existing data. The seller order screens use existing winning-auction payment rows; no duplicate orders table is required. Payments are simulated, and do not transfer real funds.

The seller workspace is available at `http://localhost:5000/seller`. Seller API routes under `/api/seller` require a seller JWT and are scoped to the authenticated seller. The API includes dashboard, products, eligible auction products, auctions, live bids, results, orders and fulfillment, analytics, store profile, and notifications. Use the existing seller account login; new products remain pending administrator approval before they can be auctioned.

## Password changes

Admin and seller accounts can change their password from **My Profile** while signed in. The backend requires the current password, enforces an 8-character minimum, stores a bcrypt hash, and records the change in `AUDIT_LOGS`.

The endpoint is `POST /api/auth/change-password` and requires a Bearer token:

```json
{
  "currentPassword": "your current password",
  "newPassword": "your new password"
}
```

Forgot-password recovery is not enabled; it requires a verified email-delivery flow.

## Troubleshooting

### ECONNREFUSED

- MySQL is stopped.
- MySQL is not listening on port 3306.
- A firewall is blocking localhost.

### ER_ACCESS_DENIED_ERROR

- `DB_USER` or `DB_PASSWORD` is incorrect.
- The MySQL account lacks access from localhost.

### ER_BAD_DB_ERROR

- `online_auction_system` does not exist.
- Execute `database/schema.sql`.

### EADDRINUSE

Another process uses port 5000.

```powershell
netstat -ano | Select-String ":5000"
```
