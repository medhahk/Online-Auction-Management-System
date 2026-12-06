# Phase 3 and 4 - Relational Schema

## Entities and Relationships

```text
USERS 1 ─── 0..1 BUYERS
USERS 1 ─── 0..1 SELLERS
USERS 1 ─── 0..1 ADMINS
SELLERS 1 ─── * PRODUCTS
CATEGORIES 1 ─── * PRODUCTS
PRODUCTS 1 ─── 1 AUCTIONS
AUCTIONS 1 ─── * BIDS
BUYERS 1 ─── * BIDS
AUCTIONS 1 ─── 0..1 PAYMENTS
BUYERS 1 ─── * PAYMENTS
BUYERS 1 ─── * WATCHLISTS
AUCTIONS 1 ─── * WATCHLISTS
USERS 1 ─── * NOTIFICATIONS
USERS 1 ─── * AUDIT_LOGS
ADMINS 0..1 ─── * AUCTIONS
```

## Subtype Enforcement

`USERS.role` is restricted to `BUYER`, `SELLER`, or `ADMIN`. Database triggers verify that an inserted subtype row belongs to the matching role and reject mismatches. The API registration flow creates `USERS` and the matching subtype row together in a transaction.

## Winner Integrity

`AUCTIONS.winner_bid_id` references `BIDS.bid_id` through a composite foreign key together with `auction_id`, ensuring the winner belongs to the same auction. The closure service chooses `MAX(bid_amount)` and breaks ties by the earliest `bid_time` and lowest `bid_id`.
