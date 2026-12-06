USE online_auction_system;

-- 1. User totals
SELECT role, COUNT(*) AS total FROM USERS GROUP BY role;

-- 2. Active and closed auction totals
SELECT status, COUNT(*) AS total FROM AUCTIONS GROUP BY status;

-- 3. Auctions without bids
SELECT a.auction_id,p.product_name
FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
WHERE NOT EXISTS (SELECT 1 FROM BIDS b WHERE b.auction_id=a.auction_id);

-- 4. Highest-value auctions
SELECT auction_id,current_highest_bid FROM AUCTIONS
ORDER BY current_highest_bid DESC LIMIT 10;

-- 5. Top buyers by bid count
SELECT u.username,COUNT(*) AS bid_count
FROM USERS u JOIN BIDS b ON b.buyer_id=u.user_id
GROUP BY u.user_id,u.username ORDER BY bid_count DESC;

-- 6. Top sellers by completed auction count
SELECT s.business_name,COUNT(*) AS completed_sales
FROM SELLERS s JOIN PRODUCTS p ON p.seller_id=s.seller_id
JOIN AUCTIONS a ON a.product_id=p.product_id
WHERE a.status='CLOSED'
GROUP BY s.seller_id,s.business_name
ORDER BY completed_sales DESC;

-- 7. Successful payment revenue
SELECT COUNT(*) AS successful_payments,SUM(amount) AS revenue
FROM PAYMENTS WHERE payment_status='SUCCESSFUL';

-- 8. Monthly auction activity
SELECT DATE_FORMAT(created_at,'%Y-%m') AS month,COUNT(*) AS auctions
FROM AUCTIONS GROUP BY DATE_FORMAT(created_at,'%Y-%m')
ORDER BY month;

-- 9. Auction-wise bid history
SELECT a.auction_id,p.product_name,b.buyer_id,b.bid_amount,b.bid_time
FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
JOIN BIDS b ON b.auction_id=a.auction_id
ORDER BY a.auction_id,b.bid_amount DESC,b.bid_time ASC;

-- 10. Pending payment summary
SELECT pay.payment_id,a.auction_id,u.username,pay.amount
FROM PAYMENTS pay JOIN AUCTIONS a ON a.auction_id=pay.auction_id
JOIN USERS u ON u.user_id=pay.buyer_id
WHERE pay.payment_status='PENDING';
