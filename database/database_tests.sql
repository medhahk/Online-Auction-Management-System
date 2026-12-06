USE online_auction_system;

-- T01: Exactly 12 application tables
SELECT COUNT(*) AS application_table_count
FROM information_schema.TABLES
WHERE table_schema='online_auction_system'
  AND table_name IN (
    'USERS','BUYERS','SELLERS','ADMINS','CATEGORIES','PRODUCTS',
    'AUCTIONS','BIDS','PAYMENTS','WATCHLISTS','NOTIFICATIONS','AUDIT_LOGS'
  );
-- Expected: 12

-- T02: Sample user, buyer, seller and administrator counts
SELECT
  (SELECT COUNT(*) FROM USERS) AS users,
  (SELECT COUNT(*) FROM BUYERS) AS buyers,
  (SELECT COUNT(*) FROM SELLERS) AS sellers,
  (SELECT COUNT(*) FROM ADMINS) AS admins,
  (SELECT COUNT(*) FROM PRODUCTS) AS products,
  (SELECT COUNT(*) FROM AUCTIONS) AS auctions,
  (SELECT COUNT(*) FROM BIDS) AS bids;
-- Expected: 16 users, 10 buyers, 5 sellers, 1 admin, 20 products,
-- 15 auctions, at least 30 bids

-- T03: Duplicate email
SELECT COUNT(*) AS matching_email_count
FROM USERS
WHERE email='buyer1@bidsphere.local';
-- Expected: 1

-- T04: Watchlist uniqueness
SELECT buyer_id,auction_id,COUNT(*) AS duplicate_count
FROM WATCHLISTS
GROUP BY buyer_id,auction_id
HAVING COUNT(*)>1;
-- Expected: no rows

-- T05: Payment uniqueness
SELECT auction_id,COUNT(*) AS duplicate_count
FROM PAYMENTS
GROUP BY auction_id
HAVING COUNT(*)>1;
-- Expected: no rows

-- T06: Auction winner bid belongs to same auction
SELECT a.auction_id,a.winner_bid_id,b.auction_id AS winner_auction_id
FROM AUCTIONS a
LEFT JOIN BIDS b ON b.bid_id=a.winner_bid_id
WHERE a.winner_bid_id IS NOT NULL
  AND (b.bid_id IS NULL OR b.auction_id<>a.auction_id);
-- Expected: no rows

-- T07: Highest auction bid matches stored highest
SELECT a.auction_id,a.current_highest_bid,MAX(b.bid_amount) AS actual_highest
FROM AUCTIONS a
LEFT JOIN BIDS b ON b.auction_id=a.auction_id
GROUP BY a.auction_id,a.current_highest_bid
HAVING a.current_highest_bid<>COALESCE(MAX(b.bid_amount),a.current_highest_bid);
-- Expected: no rows

-- T08: Closed auctions with no bids
SELECT COUNT(*) AS closed_without_bids
FROM AUCTIONS a
WHERE a.status='CLOSED'
  AND NOT EXISTS(SELECT 1 FROM BIDS b WHERE b.auction_id=a.auction_id);
-- Expected: depends on seeded data; must have winner_bid_id NULL

-- T09: Subtype role consistency
SELECT 'BUYER mismatch' AS test,
       b.buyer_id
FROM BUYERS b
JOIN USERS u ON u.user_id=b.buyer_id
WHERE u.role<> 'BUYER'
UNION ALL
SELECT 'SELLER mismatch',s.seller_id
FROM SELLERS s
JOIN USERS u ON u.user_id=s.seller_id
WHERE u.role<> 'SELLER'
UNION ALL
SELECT 'ADMIN mismatch',ad.admin_id
FROM ADMINS ad
JOIN USERS u ON u.user_id=ad.admin_id
WHERE u.role<> 'ADMIN';
-- Expected: no rows

-- T10: Valid bid increment test setup
-- Use a known active auction and an amount that is too low.
-- The trigger must reject this statement.
-- Replace 99999 and 7 with an actual auction/buyer if needed.
-- INSERT INTO BIDS(auction_id,buyer_id,bid_amount,bid_status)
-- VALUES(99999,7,1.00,'VALID');
