# Phase 1 - Requirements Analysis

## Finalized Scope

BidSphere provides buyer, seller, and administrator workflows backed by MySQL. It supports authentication, product approval, auction creation, transactional bidding, winner selection, payment simulation, watchlists, notifications, audit logs, dashboards, and reports.

## Actors

### Administrator
- Manage users and account status.
- Approve or reject products.
- Monitor auctions, bids, payments, and audit logs.
- Manage categories and generate reports.

### Seller
- Maintain seller profile and products.
- Submit products for approval.
- Create auctions for approved products.
- Monitor bids, active auctions, closed auctions, and winners.

### Buyer
- Maintain buyer profile and browse auctions.
- Search and filter products.
- Place bids and maintain a watchlist.
- Receive notifications and view bids, wins, payments, and receipts.

## Functional Modules

1. Authentication and authorization
2. User, buyer, seller, and administrator management
3. Categories and product management
4. Auction and bid management
5. Winner selection and auction closure
6. Simulated payment management
7. Watchlist and notifications
8. Dashboard and reporting
9. Audit logging

## Non-Functional Requirements

- Passwords use bcrypt hashes.
- API endpoints use parameterized SQL.
- Sensitive endpoints require JWT authentication and role authorization.
- Money values use MySQL DECIMAL.
- Auction bidding uses transactions, `SELECT ... FOR UPDATE`, and database constraints.
- The frontend must be responsive and communicate only through REST APIs.
- All payments are simulations; no real payment credentials are collected.
- The application must run locally on Windows with Node.js and MySQL.

## Core Business Rules

1. A user subtype must correspond to the user's role.
2. Only approved products can be auctioned.
3. A seller cannot bid on their own product.
4. A bid must exceed the current valid highest bid plus the configured minimum increment.
5. The earliest bid wins if the same bid amount is submitted by different buyers.
6. A closed auction has at most one winning bid.
7. An auction has at most one payment record.
8. Payment updates are idempotent and retain an auditable status history where required.
