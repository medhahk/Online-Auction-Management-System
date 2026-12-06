# Detailed Database Design and Implementation

## 1. Execute in MySQL Workbench

1. Open MySQL Workbench and connect to MySQL 8+.
2. Open [schema.sql](../database/schema.sql).
3. Select all SQL and execute.
4. Open [sample_data.sql](../database/sample_data.sql) and execute.
5. Execute [views.sql](../database/views.sql).
6. Execute [functions.sql](../database/functions.sql).
7. Execute [procedures.sql](../database/procedures.sql).
8. Execute [triggers.sql](../database/triggers.sql).
9. Execute [advanced_queries.sql](../database/advanced_queries.sql) to inspect reports.
10. Execute [database_tests.sql](../database/database_tests.sql) to validate data integrity.

## 2. 3NF Design

All 12 entities use atomic attributes. Each entity is one subject:

- `USERS` stores shared login and role attributes.
- `BUYERS`, `SELLERS`, and `ADMINS` store role-specific attributes.
- `CATEGORIES` stores category descriptions independently.
- `PRODUCTS` stores listing information.
- `AUCTIONS` stores scheduling and winner references.
- `BIDS` stores one bid event per row.
- `PAYMENTS` stores one payment per auction.
- `WATCHLISTS` stores buyer-auction subscriptions.
- `NOTIFICATIONS` stores user messages.
- `AUDIT_LOGS` stores administrative and domain events.

No repeating groups exist in 1NF. Non-key attributes depend on the complete primary key in 2NF. Each non-key attribute depends only on the primary key and not another non-key attribute in 3NF.

## 3. Cardinalities

| Relationship | Cardinality |
|---|---|
| USERS-BUYERS | 1 to 0-or-1 |
| USERS-SELLERS | 1 to 0-or-1 |
| USERS-ADMINS | 1 to 0-or-1 |
| SELLERS-PRODUCTS | 1 to many |
| CATEGORIES-PRODUCTS | 1 to many |
| PRODUCTS-AUCTIONS | 1 to 0-or-1 |
| AUCTIONS-BIDS | 1 to many |
| BUYERS-BIDS | 1 to many |
| AUCTIONS-PAYMENTS | 1 to 0-or-1 |
| BUYERS-PAYMENTS | 1 to many |
| BUYERS-WATCHLISTS | 1 to many |
| AUCTIONS-WATCHLISTS | 1 to many |
| USERS-NOTIFICATIONS | 1 to many |
| USERS-AUDIT_LOGS | 1 to many |
| ADMINS-AUCTIONS | 1 to 0-or-many |

## 4. Winner Integrity

`AUCTIONS.winner_bid_id` is a nullable foreign key that also participates in a composite foreign key with `auction_id`. It references `(bid_id, auction_id)` in `BIDS`, preventing a winner from belonging to another auction.

## 5. Transaction-Safe Bidding

`PlaceBid` starts a transaction, locks the buyer and auction rows, rechecks role, account status, auction status, start/end times, seller restriction, and increment, inserts the bid, updates the highest bid, creates notifications and audit records, and commits. Any validation failure rolls back.

Because the auction row is locked with `FOR UPDATE`, concurrent buyers serialize. The losing concurrent transaction re-evaluates the latest highest bid after acquiring the lock.

## 6. Auction Closure

`CloseAuction` locks the auction, rejects closure before the deadline, reselects an existing closed auction safely, and selects the highest valid bid. Ties use `bid_time ASC, bid_id ASC`. It marks the auction closed, stores the winner, creates a pending payment exactly once, and notifies winner and seller.

## 7. Concurrency and Isolation

Use InnoDB and the default `REPEATABLE READ` isolation. The winning bid update occurs in a transaction under the auction row lock. The composite winner foreign key and unique payment/watchlist constraints provide database-level integrity.

## 8. Testing Procedures

### Valid bid

```sql
CALL PlaceBid(1,10,7500,@bid_id);
SELECT @bid_id;
SELECT * FROM AUCTIONS WHERE auction_id=1;
SELECT * FROM BIDS WHERE auction_id=1 ORDER BY bid_time DESC;
```

Expected: the active auction contains the new bid and the stored highest bid equals or exceeds the inserted amount.

### Invalid bid

```sql
CALL PlaceBid(1,10,1,@bid_id);
```

Expected: MySQL returns `45000` and “Bid is below minimum acceptable amount”; no bid row is inserted.

### Seller self-bid

```sql
CALL PlaceBid(1,2,100000,@bid_id);
```

Expected: MySQL rejects the bid as a seller self-bid.

### Auction closure

```sql
CALL CloseAuction(3);
SELECT * FROM AUCTIONS WHERE auction_id=3;
SELECT * FROM PAYMENTS WHERE auction_id=3;
```

Expected: status is `CLOSED`, one winning bid is stored, and at most one payment exists.

### Idempotent closure

```sql
CALL CloseAuction(3);
CALL CloseAuction(3);
SELECT COUNT(*) AS payment_count
FROM PAYMENTS
WHERE auction_id=3;
```

Expected: payment count remains 1.

### Idempotent payment

```sql
CALL ProcessPayment(3,8,'UPI_SIMULATION');
CALL ProcessPayment(3,8,'UPI_SIMULATION');
SELECT auction_id,payment_status,transaction_reference
FROM PAYMENTS WHERE auction_id=3;
```

Expected: one successful payment and one stable transaction reference.
