USE online_auction_system;

DROP TRIGGER IF EXISTS trg_validate_bid_before_insert;
DELIMITER //
CREATE TRIGGER trg_validate_bid_before_insert
BEFORE INSERT ON BIDS
FOR EACH ROW
BEGIN
  DECLARE auction_status_value VARCHAR(20);
  DECLARE auction_end DATETIME;
  DECLARE auction_start DATETIME;
  DECLARE highest DECIMAL(12,2);
  DECLARE increment_value DECIMAL(12,2);
  DECLARE seller_user INT UNSIGNED;

  IF COALESCE(@skip_bid_validation,0)=0 THEN
    SELECT a.status,a.start_time,a.end_time,a.current_highest_bid,a.minimum_bid_increment,p.seller_id
    INTO auction_status_value,auction_start,auction_end,highest,increment_value,seller_user
    FROM AUCTIONS a JOIN PRODUCTS p ON p.product_id=a.product_id
    WHERE a.auction_id=NEW.auction_id;
    IF auction_status_value IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction does not exist'; END IF;
    IF auction_status_value <> 'ACTIVE' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction is not active'; END IF;
    IF auction_start > NOW() THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction has not started'; END IF;
    IF auction_end <= NOW() THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auction bidding has ended'; END IF;
    IF seller_user=NEW.buyer_id THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Seller cannot bid on own product'; END IF;
    IF NEW.bid_amount < highest+increment_value THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Bid is below minimum amount'; END IF;
  END IF;
END//
DELIMITER ;

DELIMITER //

DROP TRIGGER IF EXISTS trg_users_prevent_invalid_role_change//
CREATE TRIGGER trg_users_prevent_invalid_role_change
BEFORE UPDATE ON USERS
FOR EACH ROW
BEGIN
  IF NEW.role<>OLD.role THEN
    IF EXISTS(SELECT 1 FROM BUYERS WHERE buyer_id=OLD.user_id)
       OR EXISTS(SELECT 1 FROM SELLERS WHERE seller_id=OLD.user_id)
       OR EXISTS(SELECT 1 FROM ADMINS WHERE admin_id=OLD.user_id) THEN
      SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT='Role cannot change while a subtype record exists';
    END IF;
  END IF;
END//

DROP TRIGGER IF EXISTS trg_payment_audit//
CREATE TRIGGER trg_payment_audit
AFTER UPDATE ON PAYMENTS
FOR EACH ROW
BEGIN
  IF NEW.payment_status<>OLD.payment_status THEN
    INSERT INTO AUDIT_LOGS(user_id,action,entity_name,record_id)
    VALUES(NEW.buyer_id,
           CONCAT('PAYMENT_',NEW.payment_status),
           'PAYMENTS',
           CAST(NEW.payment_id AS CHAR));
  END IF;
END//

DROP TRIGGER IF EXISTS trg_payment_notification//
CREATE TRIGGER trg_payment_notification
AFTER UPDATE ON PAYMENTS
FOR EACH ROW
BEGIN
  IF OLD.payment_status='PENDING' AND NEW.payment_status='SUCCESSFUL' THEN
    INSERT INTO NOTIFICATIONS(user_id,message,notification_type)
    VALUES(NEW.buyer_id,
           CONCAT('Payment for auction #',NEW.auction_id,' was successful.'),
           'PAYMENT_SUCCESS');
  ELSEIF OLD.payment_status<> 'FAILED' AND NEW.payment_status='FAILED' THEN
    INSERT INTO NOTIFICATIONS(user_id,message,notification_type)
    VALUES(NEW.buyer_id,
           CONCAT('Payment for auction #',NEW.auction_id,' failed.'),
           'PAYMENT_FAILED');
  END IF;
END//

DELIMITER ;
