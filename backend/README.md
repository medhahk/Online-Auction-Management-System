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
