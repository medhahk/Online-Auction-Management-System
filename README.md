# BidSphere - Online Auction Management System

BidSphere is an academic and portfolio-ready DBMS mini project for secure online auctions. The stack is HTML5, CSS3, JavaScript, Node.js, Express.js, and MySQL 8+.

## Implementation status

- **Completed:** Phase 1 requirements and architecture
- **Completed:** Phase 2 UML use-case and class diagram sources
- **Next:** Chen ER diagram, relational schema, and normalization

## Project structure

```text
OnlineAuctionSystem/
  backend/
  frontend/
  database/
  docs/
  tests/
  .env.example
  .gitignore
  README.md
  package.json
```

See [docs/requirements.md](docs/requirements.md), [docs/architecture.md](docs/architecture.md), and [docs/uml_diagrams/](docs/uml_diagrams/) for the first implementation phases.

## Windows setup

1. Install Node.js 18 or newer and MySQL 8.
2. Open MySQL Workbench and start the local MySQL server.
3. In VS Code, open this project folder.
4. Copy `.env.example` to `.env` and set `DB_PASSWORD` and `JWT_SECRET`.
5. Execute `database/schema.sql`, then `database/sample_data.sql`, in MySQL Workbench.
6. Execute `database/views.sql`, `database/functions.sql`, `database/procedures.sql`, `database/triggers.sql`, and `database/reports.sql` as needed.
7. Install and start the backend:

```powershell
npm install --prefix backend
npm run dev
```

8. Open `http://localhost:5000`.

## Seed accounts

All seed accounts use password `Password123!`.

| Role | Email |
|---|---|
| Administrator | admin@bidsphere.local |
| Seller | seller1@bidsphere.local |
| Buyer | buyer1@bidsphere.local |

## API smoke test

```powershell
curl.exe http://localhost:5000/api/auctions
```

Login:

```powershell
curl.exe -X POST http://localhost:5000/api/auth/login ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"buyer1@bidsphere.local\",\"password\":\"Password123!\"}"
```
