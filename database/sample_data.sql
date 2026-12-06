USE online_auction_system;
SET @skip_bid_validation = 1;
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE PAYMENTS;
TRUNCATE TABLE WATCHLISTS;
TRUNCATE TABLE NOTIFICATIONS;
TRUNCATE TABLE AUDIT_LOGS;
TRUNCATE TABLE BIDS;
TRUNCATE TABLE AUCTIONS;
TRUNCATE TABLE PRODUCTS;
TRUNCATE TABLE CATEGORIES;
TRUNCATE TABLE ADMINS;
TRUNCATE TABLE SELLERS;
TRUNCATE TABLE BUYERS;
TRUNCATE TABLE USERS;
SET FOREIGN_KEY_CHECKS = 1;

INSERT INTO USERS (user_id, username, email, password_hash, role, account_status) VALUES
(1,'admin','admin@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','ADMIN','ACTIVE'),
(2,'Seller One','seller1@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','SELLER','ACTIVE'),
(3,'Seller Two','seller2@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','SELLER','ACTIVE'),
(4,'Seller Three','seller3@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','SELLER','ACTIVE'),
(5,'Seller Four','seller4@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','SELLER','ACTIVE'),
(6,'Seller Five','seller5@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','SELLER','ACTIVE'),
(7,'Buyer One','buyer1@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(8,'Buyer Two','buyer2@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(9,'Buyer Three','buyer3@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(10,'Buyer Four','buyer4@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(11,'Buyer Five','buyer5@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(12,'Buyer Six','buyer6@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(13,'Buyer Seven','buyer7@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(14,'Buyer Eight','buyer8@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(15,'Buyer Nine','buyer9@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE'),
(16,'Buyer Ten','buyer10@bidsphere.local','$2b$12$KMzUMogt/zoluPt525bLBuzsQr5Fxkn9ZmNDNT2pA.qzLjhF5NrkC','BUYER','ACTIVE');

INSERT INTO ADMINS (admin_id, permission_level) VALUES (1,'SUPER');
INSERT INTO SELLERS VALUES
(2,'Vintage Hub','9876500001','12 Market Road','VERIFIED'),
(3,'Tech Trade','9876500002','25 Digital Avenue','VERIFIED'),
(4,'Classic Finds','9876500003','8 Heritage Street','VERIFIED'),
(5,'Collector Corner','9876500004','44 Gallery Lane','PENDING'),
(6,'Home Elite','9876500005','70 Park Road','VERIFIED');

INSERT INTO BUYERS (buyer_id, phone_number, shipping_address)
SELECT user_id, CONCAT('987651', LPAD(user_id,4,'0')), CONCAT('Address ', user_id, ', India')
FROM USERS WHERE role='BUYER';

INSERT INTO CATEGORIES (category_id, category_name, description) VALUES
(1,'Electronics','Phones, computers, and electronic devices'),
(2,'Antiques','Vintage and collectible objects'),
(3,'Art','Paintings, sculptures, and art prints'),
(4,'Fashion','Clothing, accessories, and watches'),
(5,'Home & Decor','Furniture and interior items'),
(6,'Books','Rare and general books'),
(7,'Sports','Sports equipment and memorabilia'),
(8,'Jewellery','Jewelry and luxury accessories');

INSERT INTO PRODUCTS (product_id,seller_id,category_id,product_name,description,product_condition,starting_price,image_url,approval_status) VALUES
(1,2,2,'Vintage Wall Clock','Restored 1960s wall clock','Vintage',5000,NULL,'APPROVED'),
(2,3,1,'Gaming Laptop','RTX laptop in excellent condition','Excellent',65000,NULL,'APPROVED'),
(3,4,3,'Landscape Painting','Original signed landscape painting','New',18000,NULL,'APPROVED'),
(4,5,4,'Classic Wristwatch','Automatic stainless steel watch','Used',12000,NULL,'APPROVED'),
(5,6,5,'Wooden Armchair','Handcrafted teak armchair','Excellent',9000,NULL,'APPROVED'),
(6,2,6,'Signed Novel Collection','Three first editions with signatures','Rare',7000,NULL,'APPROVED'),
(7,3,1,'Wireless Headphones','Noise-cancelling headphones','Excellent',8000,NULL,'APPROVED'),
(8,4,7,'Football Memorabilia','Signed official match football','Used',5500,NULL,'APPROVED'),
(9,5,8,'Gold Pendant','22K lightweight gold pendant','New',15000,NULL,'PENDING'),
(10,6,5,'Ceramic Vase Set','Hand-painted ceramic vase set','New',4500,NULL,'APPROVED'),
(11,2,2,'Antique Radio','Fully restored tabletop radio','Vintage',11000,NULL,'APPROVED'),
(12,3,1,'Mirrorless Camera','Professional mirrorless camera kit','Excellent',48000,NULL,'APPROVED'),
(13,4,3,'Abstract Art Print','Limited numbered print','New',6000,NULL,'APPROVED'),
(14,5,4,'Designer Handbag','Authenticated leather handbag','Excellent',22000,NULL,'APPROVED'),
(15,6,5,'Dining Table','Six-seat solid wood dining table','Excellent',35000,NULL,'APPROVED'),
(16,2,6,'Rare Map Collection','Historical world maps','Rare',14000,NULL,'APPROVED'),
(17,3,1,'Mechanical Keyboard','Custom wireless mechanical keyboard','Excellent',6500,NULL,'APPROVED'),
(18,4,7,'Cricket Bat','Signed professional cricket bat','Used',9500,NULL,'APPROVED'),
(19,5,8,'Silver Necklace','Handcrafted silver necklace','New',7500,NULL,'APPROVED'),
(20,6,5,'Floor Lamp','Modern brass floor lamp','New',4000,NULL,'PENDING');

INSERT INTO AUCTIONS (auction_id,product_id,start_time,end_time,minimum_bid_increment,current_highest_bid,status,created_by_admin_id) VALUES
(1,1,NOW()-INTERVAL 2 DAY,NOW()+INTERVAL 2 DAY,500,5000,'ACTIVE',1),
(2,2,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 3 DAY,1000,65000,'ACTIVE',1),
(3,3,NOW()-INTERVAL 3 DAY,NOW()-INTERVAL 1 DAY,500,18000,'CLOSED',1),
(4,4,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 1 DAY,500,12000,'ACTIVE',1),
(5,5,NOW()+INTERVAL 1 DAY,NOW()+INTERVAL 4 DAY,500,9000,'UPCOMING',1),
(6,6,NOW()-INTERVAL 5 DAY,NOW()-INTERVAL 2 DAY,500,7000,'CLOSED',1),
(7,7,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 2 DAY,500,8000,'ACTIVE',1),
(8,8,NOW()-INTERVAL 4 DAY,NOW()-INTERVAL 1 HOUR,500,5500,'CLOSED',1),
(9,10,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 5 DAY,300,4500,'ACTIVE',1),
(10,11,NOW()-INTERVAL 2 DAY,NOW()+INTERVAL 1 DAY,750,11000,'ACTIVE',1),
(11,12,NOW()+INTERVAL 2 DAY,NOW()+INTERVAL 6 DAY,1500,48000,'UPCOMING',1),
(12,13,NOW()-INTERVAL 3 DAY,NOW()-INTERVAL 1 DAY,300,6000,'CLOSED',1),
(13,14,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 3 DAY,1000,22000,'ACTIVE',1),
(14,15,NOW()-INTERVAL 7 DAY,NOW()-INTERVAL 4 DAY,1000,35000,'CLOSED',1),
(15,16,NOW()-INTERVAL 2 DAY,NOW()-INTERVAL 1 HOUR,500,14000,'CLOSED',1);

INSERT INTO BIDS (auction_id,buyer_id,bid_amount,bid_time,bid_status) VALUES
(1,7,5500,NOW()-INTERVAL 20 HOUR,'VALID'),(1,8,6000,NOW()-INTERVAL 18 HOUR,'VALID'),(1,9,6500,NOW()-INTERVAL 12 HOUR,'VALID'),
(2,10,66000,NOW()-INTERVAL 12 HOUR,'VALID'),(2,11,67500,NOW()-INTERVAL 10 HOUR,'VALID'),(2,12,69000,NOW()-INTERVAL 8 HOUR,'VALID'),
(3,7,18500,NOW()-INTERVAL 3 DAY,'VALID'),(3,8,19000,NOW()-INTERVAL 2 DAY,'VALID'),
(4,9,12500,NOW()-INTERVAL 20 HOUR,'VALID'),(4,10,13000,NOW()-INTERVAL 18 HOUR,'VALID'),(4,11,13500,NOW()-INTERVAL 15 HOUR,'VALID'),
(6,12,7500,NOW()-INTERVAL 4 DAY,'VALID'),(6,13,8000,NOW()-INTERVAL 3 DAY,'VALID'),
(7,14,8500,NOW()-INTERVAL 12 HOUR,'VALID'),(7,15,9000,NOW()-INTERVAL 10 HOUR,'VALID'),(7,16,9500,NOW()-INTERVAL 8 HOUR,'VALID'),
(8,7,6000,NOW()-INTERVAL 3 DAY,'VALID'),(8,8,6500,NOW()-INTERVAL 2 DAY,'VALID'),
(9,9,4800,NOW()-INTERVAL 12 HOUR,'VALID'),(9,10,5100,NOW()-INTERVAL 8 HOUR,'VALID'),
(10,11,11750,NOW()-INTERVAL 10 HOUR,'VALID'),(10,12,12500,NOW()-INTERVAL 8 HOUR,'VALID'),
(12,13,6300,NOW()-INTERVAL 2 DAY,'VALID'),(12,14,6600,NOW()-INTERVAL 1 DAY,'VALID'),
(13,15,23000,NOW()-INTERVAL 12 HOUR,'VALID'),(13,16,24000,NOW()-INTERVAL 10 HOUR,'VALID'),
(14,7,36000,NOW()-INTERVAL 6 DAY,'VALID'),(14,8,37500,NOW()-INTERVAL 5 DAY,'VALID'),
(15,9,14500,NOW()-INTERVAL 1 DAY,'VALID'),(15,10,15000,NOW()-INTERVAL 20 HOUR,'VALID'),
(1,10,7000,NOW()-INTERVAL 6 HOUR,'VALID'),(2,13,70500,NOW()-INTERVAL 5 HOUR,'VALID'),
(7,12,10000,NOW()-INTERVAL 4 HOUR,'VALID'),(13,7,25000,NOW()-INTERVAL 3 HOUR,'VALID');

UPDATE AUCTIONS a
SET current_highest_bid = COALESCE((
  SELECT MAX(b.bid_amount) FROM BIDS b WHERE b.auction_id = a.auction_id
), a.current_highest_bid);

UPDATE AUCTIONS a
JOIN (
  SELECT auction_id,
         (SELECT bid_id FROM BIDS b
          WHERE b.auction_id = x.auction_id
          ORDER BY b.bid_amount DESC, b.bid_time ASC, b.bid_id ASC LIMIT 1) AS winning_bid_id
  FROM (SELECT DISTINCT auction_id FROM BIDS) x
) winners ON winners.auction_id = a.auction_id
SET a.winner_bid_id = winners.winning_bid_id
WHERE a.status = 'CLOSED';

INSERT INTO PAYMENTS (auction_id,buyer_id,amount,payment_method,payment_status,payment_date,transaction_reference)
SELECT a.auction_id,b.buyer_id,a.current_highest_bid,'CARD_SIMULATION',
       CASE WHEN a.auction_id IN (3,6,14) THEN 'SUCCESSFUL' ELSE 'PENDING' END,
       CASE WHEN a.auction_id IN (3,6,14) THEN NOW()-INTERVAL 1 DAY ELSE NULL END,
       CASE WHEN a.auction_id IN (3,6,14) THEN CONCAT('SIM-','SAMPLE-',a.auction_id) ELSE NULL END
FROM AUCTIONS a
JOIN BIDS b ON b.bid_id=a.winner_bid_id
WHERE a.status='CLOSED';

INSERT INTO WATCHLISTS (buyer_id,auction_id) VALUES
(7,1),(7,2),(8,4),(9,7),(10,9),(11,10),(12,13),(13,1),(14,2),(15,4);

INSERT INTO NOTIFICATIONS (user_id,message,notification_type,read_status) VALUES
(7,'Your bid is no longer the highest on auction #3.','OUTBID',FALSE),
(8,'You placed a bid successfully.','BID_PLACED',TRUE),
(9,'Auction #12 has closed.','AUCTION_CLOSED',FALSE),
(10,'Payment is pending for your winning auction.','PAYMENT_PENDING',FALSE),
(1,'A new product has been submitted for approval.','ADMIN_APPROVAL',FALSE);

SET @skip_bid_validation = NULL;
