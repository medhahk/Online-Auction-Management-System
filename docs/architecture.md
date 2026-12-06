# Phase 1 - Complete Project Architecture

## Logical Architecture

```text
Browser (HTML, CSS, JavaScript)
        |
        | Fetch / REST / JSON
        v
Express.js API
  - routes
  - controllers
  - middleware
  - services
        |
        | mysql2 transactions / parameterized SQL
        v
MySQL 8+ (InnoDB)
```

The browser never accesses MySQL directly. Authentication is represented by a short-lived JWT. The backend applies role checks and validates every request.

## Backend Responsibility

- Routes map HTTP methods and paths to controllers.
- Middleware authenticates and authorizes requests.
- Controllers validate input and handle HTTP responses.
- Services implement transaction-safe bidding, closure, payment, and notification logic.
- Database configuration owns the MySQL connection pool.
- Centralized error handling prevents internal details from leaking.

## Frontend Responsibility

- HTML provides semantic page structure.
- CSS provides responsive marketplace layouts.
- JavaScript calls REST APIs and maintains UI state.
- JWTs are kept in memory or secure browser storage according to deployment policy.
- Loading, success, validation, and empty states are rendered without static core data.

## Concurrency Model

A bid begins a database transaction and locks the auction row with `SELECT ... FOR UPDATE`. The service revalidates the auction, current bid, deadline, and seller restriction before inserting the bid and updating the auction. This serializes competing bid transactions for the same auction.

## Auction Closure Model

A scheduled backend job calls the closure service periodically. It atomically closes ended auctions, identifies the highest valid bid by amount and earliest timestamp, stores the winner, creates a pending payment, and sends notifications.
