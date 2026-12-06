# Testing Plan

## Authentication

| ID | Description | Input | Expected result | Status |
|---|---|---|---|---|
| AUTH-01 | Register buyer | Valid unique data | Buyer and subtype created in one transaction | To execute |
| AUTH-02 | Duplicate email | Existing email | HTTP 409 | To execute |
| AUTH-03 | Valid login | Seed account and Password123! | JWT and profile returned | To execute |
| AUTH-04 | Incorrect password | Wrong password | HTTP 401 | To execute |
| AUTH-05 | Suspended account login | Suspended user | HTTP 403 | To execute |

## Bidding

| ID | Description | Input | Expected result | Status |
|---|---|---|---|---|
| BID-01 | Valid bid | Amount above increment | Bid inserted and highest updated | To execute |
| BID-02 | Bid below increment | Low amount | HTTP 400 and rollback | To execute |
| BID-03 | Seller self-bid | Seller buyerId | HTTP 403 | To execute |
| BID-04 | Closed auction bid | CLOSED auction | HTTP 400 or trigger rejection | To execute |
| BID-05 | Concurrent bids | Two buyers at once | Exactly one accepts, then second rechecks the row | To execute |

## Administration and Closure

| ID | Description | Expected result | Status |
|---|---|---|---|
| ADM-01 | Approve seller product | Status changes to APPROVED | To execute |
| ADM-02 | Change account status | Status persists in USERS | To execute |
| CLS-01 | Close auction with bids | Winner and pending payment created once | To execute |
| CLS-02 | Close auction without bids | CLOSED with no winner or payment | To execute |
| PAY-01 | Successful simulated payment | Unique reference and SUCCESSFUL status | To execute |
| PAY-02 | Duplicate payment request | Existing successful payment remains unchanged | To execute |
