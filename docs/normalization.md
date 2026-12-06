# Phase 4 - Normalization

## 1NF

A combined record such as `AUCTION(buyer_names, bid_amounts, category_name)` repeats groups and is not in 1NF. BidSphere stores each bid as a separate `BIDS` row and uses atomic attributes for addresses, names, timestamps, and money.

## 2NF

Before decomposition, a hypothetical `AUCTION_DETAILS` table might contain `auction_id`, `buyer_id`, `buyer_name`, `product_id`, `product_name`, `category_name`, and `bid_amount`. Since `buyer_name` depends only on `buyer_id`, and `product_name` depends only on `product_id`, it has partial dependencies. The design separates users, products, categories, and auctions.

## 3NF

The final design also separates transitive dependencies. For example, a user's role-specific details belong in `BUYERS`, `SELLERS`, or `ADMINS`, not in `USERS`. Category descriptions do not repeat in `PRODUCTS`; seller identity is not repeated in every auction; buyer payment details are separated from bid details.

## Final functional dependencies

- `USERS.user_id -> username, email, password_hash, role, account_status`
- `BUYERS.buyer_id -> phone_number, shipping_address`
- `SELLERS.seller_id -> business_name, phone_number, business_address, verification_status`
- `ADMINS.admin_id -> permission_level`
- `CATEGORIES.category_id -> category_name, description`
- `PRODUCTS.product_id -> seller_id, category_id, product_name, description, condition, starting_price, image_url, approval_status`
- `AUCTIONS.auction_id -> product_id, start_time, end_time, minimum_bid_increment, current_highest_bid, winner_bid_id, status`
- `BIDS.bid_id -> auction_id, buyer_id, bid_amount, bid_time, bid_status`
- `PAYMENTS.payment_id -> auction_id, buyer_id, amount, payment_method, payment_status, payment_date, transaction_reference`

This decomposition reduces repeated identity and product data, prevents independent updates from becoming inconsistent, and allows inserts/deletes to occur without losing unrelated entities.
