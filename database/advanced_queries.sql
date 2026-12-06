USE online_auction_system;

-- BASIC 1: List all users
SELECT * FROM USERS;

-- BASIC 2: Active accounts
SELECT username,email,role FROM USERS WHERE account_status='ACTIVE';

-- BASIC 3: Approved products
SELECT product_id,product_name,starting_price
FROM PRODUCTS WHERE approval_status='APPROVED';

-- BASIC 4: Active auctions
SELECT * FROM AUCTIONS WHERE status='ACTIVE';

-- BASIC 5: Auctions with end time in the next seven days
SELECT auction_id,end_time FROM AUCTIONS
WHERE end_time BETWEEN NOW() AND NOW()+INTERVAL 7 DAY;

-- BASIC 6: Bids above 50,000
SELECT * FROM BIDS WHERE bid_amount>50000;

-- BASIC 7: Buyers ordered by username
SELECT * FROM USERS WHERE role='BUYER' ORDER BY username;

-- BASIC 8: Pending payments
SELECT * FROM PAYMENTS WHERE payment_status='PENDING';

-- BASIC 9: Search products by name
SELECT * FROM PRODUCTS WHERE product_name LIKE '%Camera%';

-- BASIC 10: Unique categories
SELECT DISTINCT category_name FROM CATEGORIES;

-- INTERMEDIATE 11: Auctions and category information
SELECT a.auction_id,p.product_name,c.category_name,a.status,a.current_highest_bid
FROM AUCTIONS a
INNER JOIN PRODUCTS p ON p.product_id=a.product_id
INNER JOIN CATEGORIES c ON c.category_id=p.category_id;

-- INTERMEDIATE 12: All products and optional auction status
SELECT p.product_name,a.status
FROM PRODUCTS p
LEFT JOIN AUCTIONS a ON a.product_id=p.product_id;

-- INTERMEDIATE 13: Seller products and seller details
SELECT s.business_name,p.product_name,p.approval_status
FROM SELLERS s
LEFT JOIN PRODUCTS p ON p.seller_id=s.seller_id;

-- INTERMEDIATE 14: Complete bid history
SELECT u.username,p.product_name,b.bid_amount,b.bid_time
FROM BIDS b
JOIN BUYERS buy ON buy.buyer_id=b.buyer_id
JOIN USERS u ON u.user_id=buy.buyer_id
JOIN AUCTIONS a ON a.auction_id=b.auction_id
JOIN PRODUCTS p ON p.product_id=a.product_id
ORDER BY b.bid_time DESC;

-- INTERMEDIATE 15: Bid totals by buyer
SELECT u.username,COUNT(*) AS bid_count,SUM(b.bid_amount) AS bid_value_sum
FROM USERS u
JOIN BIDS b ON b.buyer_id=u.user_id
GROUP BY u.user_id,u.username;

-- INTERMEDIATE 16: Auctions with bid counts
SELECT a.auction_id,COUNT(b.bid_id) AS bid_count
FROM AUCTIONS a
LEFT JOIN BIDS b ON b.auction_id=a.auction_id
GROUP BY a.auction_id;

-- INTERMEDIATE 17: Categories with approved product totals
SELECT c.category_name,COUNT(p.product_id) AS approved_products
FROM CATEGORIES c
LEFT JOIN PRODUCTS p
  ON p.category_id=c.category_id AND p.approval_status='APPROVED'
GROUP BY c.category_id,c.category_name;

-- INTERMEDIATE 18: HAVING: buyers with at least three bids
SELECT u.username,COUNT(*) AS bid_count
FROM USERS u
JOIN BIDS b ON b.buyer_id=u.user_id
GROUP BY u.user_id,u.username
HAVING COUNT(*)>=3;

-- INTERMEDIATE 19: Highest bid for each auction
SELECT auction_id,MAX(bid_amount) AS highest_bid
FROM BIDS GROUP BY auction_id;

-- INTERMEDIATE 20: Watchlist details
SELECT u.username,p.product_name,a.status
FROM WATCHLISTS w
JOIN USERS u ON u.user_id=w.buyer_id
JOIN AUCTIONS a ON a.auction_id=w.auction_id
JOIN PRODUCTS p ON p.product_id=a.product_id;

-- ADVANCED 21: Nested query for auctions above average current bid
SELECT auction_id,product_id,current_highest_bid
FROM AUCTIONS
WHERE current_highest_bid>(
  SELECT AVG(current_highest_bid) FROM AUCTIONS
);

-- ADVANCED 22: Correlated query for the highest bid of each auction
SELECT a.auction_id,a.current_highest_bid,
       (SELECT COUNT(*) FROM BIDS b WHERE b.auction_id=a.auction_id) AS bid_count
FROM AUCTIONS a;

-- ADVANCED 23: Auction winners
SELECT a.auction_id,u.username AS winner,b.bid_amount
FROM AUCTIONS a
JOIN BIDS b ON b.bid_id=a.winner_bid_id
JOIN USERS u ON u.user_id=b.buyer_id
WHERE a.status='CLOSED';

-- ADVANCED 24: Sellers with completed auctions
SELECT s.business_name,COUNT(*) AS completed_auctions
FROM SELLERS s
JOIN PRODUCTS p ON p.seller_id=s.seller_id
JOIN AUCTIONS a ON a.product_id=p.product_id
WHERE a.status='CLOSED'
GROUP BY s.seller_id,s.business_name;

-- ADVANCED 25: Auctions with no bids
SELECT a.auction_id,p.product_name
FROM AUCTIONS a
JOIN PRODUCTS p ON p.product_id=a.product_id
WHERE NOT EXISTS (
  SELECT 1 FROM BIDS b WHERE b.auction_id=a.auction_id
);

-- ADVANCED 26: Top buyer by bid count
SELECT u.username,COUNT(*) AS bids
FROM USERS u
JOIN BIDS b ON b.buyer_id=u.user_id
GROUP BY u.user_id,u.username
ORDER BY bids DESC LIMIT 1;

-- ADVANCED 27: Revenue by month
SELECT DATE_FORMAT(payment_date,'%Y-%m') AS month,
       SUM(amount) AS successful_revenue
FROM PAYMENTS
WHERE payment_status='SUCCESSFUL'
GROUP BY DATE_FORMAT(payment_date,'%Y-%m')
ORDER BY month;

-- ADVANCED 28: Conditional auction labels
SELECT auction_id,current_highest_bid,
       CASE
         WHEN status='CLOSED' THEN 'Closed'
         WHEN end_time<NOW()+INTERVAL 1 DAY THEN 'Ending soon'
         ELSE 'Open'
       END AS auction_label
FROM AUCTIONS;

-- ADVANCED 29: UNION of buyers and sellers
SELECT username,email,'BUYER' AS account_type
FROM USERS WHERE role='BUYER'
UNION
SELECT username,email,'SELLER'
FROM USERS WHERE role='SELLER';

-- ADVANCED 30: Winner validation with bid tie rule
SELECT a.auction_id,b.bid_id,b.buyer_id,b.bid_amount,b.bid_time
FROM AUCTIONS a
JOIN BIDS b ON b.auction_id=a.auction_id
WHERE b.bid_amount=(
  SELECT MAX(b2.bid_amount)
  FROM BIDS b2 WHERE b2.auction_id=a.auction_id
)
ORDER BY a.auction_id,b.bid_time ASC,b.bid_id ASC;

-- ADVANCED 31: SELF JOIN pattern for users sharing an account status
SELECT u1.username,u2.username,u1.account_status
FROM USERS u1
JOIN USERS u2
  ON u1.account_status=u2.account_status AND u1.user_id<u2.user_id;

-- ADVANCED 32: RIGHT JOIN category coverage
SELECT c.category_name,p.product_name
FROM PRODUCTS p
RIGHT JOIN CATEGORIES c ON c.category_id=p.category_id;

-- ADVANCED 33: String and date functions
SELECT UPPER(username) AS username_upper,
       DATEDIFF(end_time,NOW()) AS days_remaining
FROM USERS u
JOIN AUCTIONS a ON 1=1
LIMIT 20;
