USE online_auction_system;

DROP PROCEDURE IF EXISTS RegisterUser;
DROP PROCEDURE IF EXISTS CreateProduct;
DROP PROCEDURE IF EXISTS CreateAuction;
DROP PROCEDURE IF EXISTS PlaceBid;
DROP PROCEDURE IF EXISTS CloseAuction;
DROP PROCEDURE IF EXISTS ProcessPayment;
DROP PROCEDURE IF EXISTS GetAuctionDetails;
DROP PROCEDURE IF EXISTS GenerateAuctionReport;

DELIMITER //

CREATE PROCEDURE RegisterUser(
  IN p_username VARCHAR(100),
  IN p_email VARCHAR(255),
  IN p_password_hash VARCHAR(255),
  IN p_role VARCHAR(10),
  IN p_phone VARCHAR(30),
  IN p_address VARCHAR(500)
)
BEGIN
  DECLARE v_user_id INT UNSIGNED;

  IF p_role NOT IN ('BUYER','SELLER','ADMIN') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid user role';
  END IF;

  START TRANSACTION;
  INSERT INTO USERS(username,email,password_hash,role,account_status)
  VALUES(p_username,p_email,p_password_hash,p_role,'ACTIVE');

  SET v_user_id=LAST_INSERT_ID();

  IF p_role='BUYER' THEN
    INSERT INTO BUYERS(buyer_id,phone_number,shipping_address)
    VALUES(v_user_id,p_phone,p_address);
  ELSEIF p_role='SELLER' THEN
    INSERT INTO SELLERS(seller_id,phone_number,business_address,verification_status)
    VALUES(v_user_id,p_phone,p_address,'PENDING');
  ELSE
    INSERT INTO ADMINS(admin_id,permission_level)
    VALUES(v_user_id,'STANDARD');
  END IF;

  INSERT INTO AUDIT_LOGS(user_id,action,entity_name,record_id)
  VALUES(v_user_id,'REGISTER','USERS',CAST(v_user_id AS CHAR));
  COMMIT;
END//

CREATE PROCEDURE CreateProduct(
  IN p_seller_id INT UNSIGNED,
  IN p_category_id INT UNSIGNED,
  IN p_product_name VARCHAR(200),
  IN p_description TEXT,
  IN p_condition VARCHAR(100),
  IN p_starting_price DECIMAL(12,2),
  IN p_image_url VARCHAR(500),
  OUT p_product_id INT UNSIGNED
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM SELLERS WHERE seller_id=p_seller_id
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Seller does not exist';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM CATEGORIES WHERE category_id=p_category_id
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Category does not exist';
  END IF;

  INSERT INTO PRODUCTS(
    seller_id,category_id,product_name,description,product_condition,
    starting_price,image_url,approval_status
  ) VALUES(
    p_seller_id,p_category_id,p_product_name,p_description,p_condition,
    p_starting_price,p_image_url,'PENDING'
  );

  SET p_product_id=LAST_INSERT_ID();
  INSERT INTO AUDIT_LOGS(user_id,action,entity_name,record_id)
  VALUES(p_seller_id,'CREATE_PRODUCT','PRODUCTS',CAST(p_product_id AS CHAR));
END//

CREATE PROCEDURE CreateAuction(
  IN p_product_id INT UNSIGNED,
  IN p_start_time DATETIME,
  IN p_end_time DATETIME,
  IN p_increment DECIMAL(12,2),
  IN p_admin_id INT UNSIGNED,
  OUT p_auction_id INT UNSIGNED
)
BEGIN
  DECLARE v_starting_price DECIMAL(12,2);

  IF p_end_time<=p_start_time THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='End time must be after start time';
  END IF;
  IF p_increment<=0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Minimum increment must be positive';
  END IF;

  SELECT starting_price INTO v_starting_price
  FROM PRODUCTS
  WHERE product_id=p_product_id AND approval_status='APPROVED';

  IF v_starting_price IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Approved product not found';
  END IF;

  INSERT INTO AUCTIONS(
    product_id,start_time,end_time,minimum_bid_increment,
    current_highest_bid,status,created_by_admin_id
  ) VALUES(
    p_product_id,p_start_time,p_end_time,p_increment,
    v_starting_price,
    IF(p_start_time<=NOW(),'ACTIVE','UPCOMING'),
    p_admin_id
  );

  SET p_auction_id=LAST_INSERT_ID();
END//

CREATE PROCEDURE PlaceBid(
  IN p_auction_id INT UNSIGNED,
  IN p_buyer_id INT UNSIGNED,
  IN p_amount DECIMAL(12,2),
  OUT p_bid_id INT UNSIGNED
)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE v_start DATETIME;
  DECLARE v_end DATETIME;
  DECLARE v_highest DECIMAL(12,2);
  DECLARE v_increment DECIMAL(12,2);
  DECLARE v_seller_id INT UNSIGNED;
  DECLARE v_account_status VARCHAR(20);
  DECLARE v_role VARCHAR(10);
  DECLARE v_previous_bidder INT UNSIGNED;

  START TRANSACTION;

  SELECT u.account_status,u.role
  INTO v_account_status,v_role
  FROM USERS u
  WHERE u.user_id=p_buyer_id
  FOR UPDATE;

  IF v_role IS NULL THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Buyer account does not exist';
  END IF;
  IF v_role<> 'BUYER' OR v_account_status<> 'ACTIVE' THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Buyer account is not active';
  END IF;

  SELECT a.status,a.start_time,a.end_time,a.current_highest_bid,
         a.minimum_bid_increment,p.seller_id
  INTO v_status,v_start,v_end,v_highest,v_increment,v_seller_id
  FROM AUCTIONS a
  JOIN PRODUCTS p ON p.product_id=a.product_id
  WHERE a.auction_id=p_auction_id
  FOR UPDATE;

  IF v_status IS NULL THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction does not exist';
  END IF;
  IF v_status<> 'ACTIVE' THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction is not active';
  END IF;
  IF v_start>NOW() THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction has not started';
  END IF;
  IF v_end<=NOW() THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction bidding has ended';
  END IF;
  IF v_seller_id=p_buyer_id THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Seller cannot bid on own product';
  END IF;
  IF p_amount< (v_highest+v_increment) THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Bid is below minimum acceptable amount';
  END IF;

  SELECT buyer_id INTO v_previous_bidder
  FROM BIDS
  WHERE auction_id=p_auction_id
  ORDER BY bid_amount DESC,bid_time ASC,bid_id ASC
  LIMIT 1;

  UPDATE BIDS
  SET bid_status='OUTBID'
  WHERE auction_id=p_auction_id AND bid_status='WINNING';

  INSERT INTO BIDS(auction_id,buyer_id,bid_amount,bid_status)
  VALUES(p_auction_id,p_buyer_id,p_amount,'VALID');
  SET p_bid_id=LAST_INSERT_ID();

  UPDATE AUCTIONS
  SET current_highest_bid=p_amount
  WHERE auction_id=p_auction_id;

  IF v_previous_bidder IS NOT NULL AND v_previous_bidder<>p_buyer_id THEN
    INSERT INTO NOTIFICATIONS(user_id,message,notification_type)
    VALUES(v_previous_bidder,
           CONCAT('You have been outbid on auction #',p_auction_id,'.'),
           'OUTBID');
  END IF;

  INSERT INTO AUDIT_LOGS(user_id,action,entity_name,record_id)
  VALUES(p_buyer_id,'PLACE_BID','BIDS',CAST(p_bid_id AS CHAR));

  COMMIT;
END//

CREATE PROCEDURE CloseAuction(IN p_auction_id INT UNSIGNED)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE v_end DATETIME;
  DECLARE v_winner_bid INT UNSIGNED;
  DECLARE v_winner_buyer INT UNSIGNED;
  DECLARE v_winner_amount DECIMAL(12,2);
  DECLARE v_seller_id INT UNSIGNED;

  START TRANSACTION;

  SELECT status,end_time
  INTO v_status,v_end
  FROM AUCTIONS
  WHERE auction_id=p_auction_id
  FOR UPDATE;

  IF v_status IS NULL THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction does not exist';
  END IF;
  IF v_status='CLOSED' THEN
    COMMIT;
  ELSEIF v_status='CANCELLED' THEN
    COMMIT;
  ELSEIF v_end>NOW() THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction has not reached end time';
  ELSE
    SELECT bid_id,buyer_id,bid_amount
    INTO v_winner_bid,v_winner_buyer,v_winner_amount
    FROM BIDS
    WHERE auction_id=p_auction_id AND bid_status<> 'INVALID'
    ORDER BY bid_amount DESC,bid_time ASC,bid_id ASC
    LIMIT 1;

    UPDATE AUCTIONS
    SET status='CLOSED',
        winner_bid_id=v_winner_bid,
        current_highest_bid=COALESCE(v_winner_amount,current_highest_bid)
    WHERE auction_id=p_auction_id;

    IF v_winner_bid IS NOT NULL THEN
      UPDATE BIDS SET bid_status='WINNING'
      WHERE bid_id=v_winner_bid;

      INSERT IGNORE INTO PAYMENTS(
        auction_id,buyer_id,amount,payment_method,payment_status
      ) VALUES(
        p_auction_id,v_winner_buyer,v_winner_amount,
        'CARD_SIMULATION','PENDING'
      );

      INSERT INTO NOTIFICATIONS(user_id,message,notification_type)
      VALUES(v_winner_buyer,
             CONCAT('Congratulations! You won auction #',p_auction_id,'.'),
             'AUCTION_WON');

      SELECT p.seller_id INTO v_seller_id
      FROM AUCTIONS a
      JOIN PRODUCTS p ON p.product_id=a.product_id
      WHERE a.auction_id=p_auction_id;

      INSERT INTO NOTIFICATIONS(user_id,message,notification_type)
      VALUES(v_seller_id,
             CONCAT('Auction #',p_auction_id,' closed with a winning bid.'),
             'AUCTION_CLOSED');
    ELSE
      INSERT INTO NOTIFICATIONS(
        user_id,message,notification_type
      )
      SELECT p.seller_id,
             CONCAT('Auction #',p_auction_id,' closed without bids.'),
             'AUCTION_CLOSED'
      FROM AUCTIONS a
      JOIN PRODUCTS p ON p.product_id=a.product_id
      WHERE a.auction_id=p_auction_id;
    END IF;

    INSERT INTO AUDIT_LOGS(action,entity_name,record_id)
    VALUES('CLOSE_AUCTION','AUCTIONS',CAST(p_auction_id AS CHAR));
    COMMIT;
  END IF;
END//

CREATE PROCEDURE ProcessPayment(
  IN p_auction_id INT UNSIGNED,
  IN p_buyer_id INT UNSIGNED,
  IN p_method VARCHAR(30)
)
BEGIN
  DECLARE v_payment_id INT UNSIGNED;
  DECLARE v_status VARCHAR(20);
  DECLARE v_payment_buyer INT UNSIGNED;

  IF p_method NOT IN (
    'CARD_SIMULATION','UPI_SIMULATION',
    'NETBANKING_SIMULATION','CASH_ON_DELIVERY'
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid simulated payment method';
  END IF;

  START TRANSACTION;

  SELECT payment_id,payment_status,buyer_id
  INTO v_payment_id,v_status,v_payment_buyer
  FROM PAYMENTS
  WHERE auction_id=p_auction_id
  FOR UPDATE;

  IF v_payment_id IS NULL THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Payment record not found';
  END IF;
  IF v_payment_buyer<>p_buyer_id THEN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Payment belongs to another buyer';
  END IF;

  IF v_status<> 'SUCCESSFUL' THEN
    UPDATE PAYMENTS
    SET payment_method=p_method,
        payment_status='SUCCESSFUL',
        payment_date=NOW(),
        transaction_reference=CONCAT(
          'SIM-',UPPER(SUBSTRING(REPLACE(UUID(),'-',''),1,18))
        )
    WHERE payment_id=v_payment_id;

    INSERT INTO NOTIFICATIONS(user_id,message,notification_type)
    VALUES(p_buyer_id,'Your simulated payment was successful.','PAYMENT_SUCCESS');
  END IF;

  COMMIT;
END//

CREATE PROCEDURE GetAuctionDetails(IN p_auction_id INT UNSIGNED)
BEGIN
  SELECT a.*,p.product_name,p.description,p.image_url,p.starting_price,
         c.category_name,s.business_name
  FROM AUCTIONS a
  JOIN PRODUCTS p ON p.product_id=a.product_id
  JOIN CATEGORIES c ON c.category_id=p.category_id
  JOIN SELLERS s ON s.seller_id=p.seller_id
  WHERE a.auction_id=p_auction_id;

  SELECT bid_id,buyer_id,bid_amount,bid_time,bid_status
  FROM BIDS
  WHERE auction_id=p_auction_id
  ORDER BY bid_amount DESC,bid_time ASC,bid_id ASC;
END//

CREATE PROCEDURE GenerateAuctionReport()
BEGIN
  SELECT COUNT(*) AS total_auctions,
         SUM(status='ACTIVE') AS active_auctions,
         SUM(status='CLOSED') AS closed_auctions,
         SUM(status='UPCOMING') AS upcoming_auctions,
         COALESCE(SUM(current_highest_bid),0) AS highest_value_sum
  FROM AUCTIONS;

  SELECT a.auction_id,p.product_name,a.current_highest_bid,
         COUNT(b.bid_id) AS bid_count,
         CASE WHEN a.winner_bid_id IS NULL THEN 'No winner'
              ELSE 'Winner selected' END AS winner_status
  FROM AUCTIONS a
  JOIN PRODUCTS p ON p.product_id=a.product_id
  LEFT JOIN BIDS b ON b.auction_id=a.auction_id
  GROUP BY a.auction_id,p.product_name,a.current_highest_bid,a.winner_bid_id
  ORDER BY a.current_highest_bid DESC;
END//

DELIMITER ;
