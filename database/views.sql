USE online_auction_system;

DROP VIEW IF EXISTS vw_active_auctions;
DROP VIEW IF EXISTS vw_auction_results;
DROP VIEW IF EXISTS vw_top_buyers;

CREATE OR REPLACE VIEW vw_active_auctions AS
SELECT a.auction_id, p.product_name, c.category_name, a.start_time, a.end_time,
       a.current_highest_bid, a.minimum_bid_increment, s.business_name, a.status
FROM AUCTIONS a
JOIN PRODUCTS p ON p.product_id = a.product_id
JOIN CATEGORIES c ON c.category_id = p.category_id
JOIN SELLERS s ON s.seller_id = p.seller_id;

CREATE OR REPLACE VIEW vw_auction_results AS
SELECT a.auction_id, p.product_name, a.status, a.current_highest_bid,
       b.bid_id AS winning_bid_id, u.username AS winner_name,
       pay.payment_status
FROM AUCTIONS a
JOIN PRODUCTS p ON p.product_id = a.product_id
LEFT JOIN BIDS b ON b.bid_id = a.winner_bid_id
LEFT JOIN USERS u ON u.user_id = b.buyer_id
LEFT JOIN PAYMENTS pay ON pay.auction_id = a.auction_id;

CREATE OR REPLACE VIEW vw_top_buyers AS
SELECT u.user_id, u.username, COUNT(b.bid_id) AS bid_count,
       SUM(CASE WHEN a.status='CLOSED' AND a.winner_bid_id=b.bid_id THEN 1 ELSE 0 END) AS auctions_won
FROM USERS u
JOIN BUYERS buy ON buy.buyer_id=u.user_id
LEFT JOIN BIDS b ON b.buyer_id=u.user_id
LEFT JOIN AUCTIONS a ON a.auction_id=b.auction_id
GROUP BY u.user_id,u.username;
