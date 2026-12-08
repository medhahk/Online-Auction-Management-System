CREATE DATABASE IF NOT EXISTS online_auction_system
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE online_auction_system;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TRIGGER IF EXISTS trg_bid_audit_after_insert;
DROP TRIGGER IF EXISTS trg_validate_bid_before_insert;
DROP TRIGGER IF EXISTS trg_admins_validate_role;
DROP TRIGGER IF EXISTS trg_sellers_validate_role;
DROP TRIGGER IF EXISTS trg_buyers_validate_role;

DROP TABLE IF EXISTS PAYMENTS;
DROP TABLE IF EXISTS WATCHLISTS;
DROP TABLE IF EXISTS NOTIFICATIONS;
DROP TABLE IF EXISTS AUDIT_LOGS;
DROP TABLE IF EXISTS BIDS;
DROP TABLE IF EXISTS AUCTIONS;
DROP TABLE IF EXISTS PRODUCTS;
DROP TABLE IF EXISTS CATEGORIES;
DROP TABLE IF EXISTS ADMINS;
DROP TABLE IF EXISTS SELLERS;
DROP TABLE IF EXISTS BUYERS;
DROP TABLE IF EXISTS USERS;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE USERS (
  user_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('BUYER','SELLER','ADMIN') NOT NULL,
  account_status ENUM('ACTIVE','SUSPENDED','DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_role_status (role, account_status)
) ENGINE=InnoDB;

CREATE TABLE BUYERS (
  buyer_id INT UNSIGNED NOT NULL,
  phone_number VARCHAR(30) NULL,
  shipping_address VARCHAR(500) NULL,
  PRIMARY KEY (buyer_id),
  CONSTRAINT fk_buyers_user FOREIGN KEY (buyer_id) REFERENCES USERS(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE SELLERS (
  seller_id INT UNSIGNED NOT NULL,
  business_name VARCHAR(200) NULL,
  store_description TEXT NULL,
  logo_url VARCHAR(500) NULL,
  phone_number VARCHAR(30) NULL,
  business_address VARCHAR(500) NULL,
  verification_status ENUM('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING',
  PRIMARY KEY (seller_id),
  CONSTRAINT fk_sellers_user FOREIGN KEY (seller_id) REFERENCES USERS(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE ADMINS (
  admin_id INT UNSIGNED NOT NULL,
  permission_level ENUM('SUPER','STANDARD') NOT NULL DEFAULT 'STANDARD',
  PRIMARY KEY (admin_id),
  CONSTRAINT fk_admins_user FOREIGN KEY (admin_id) REFERENCES USERS(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE CATEGORIES (
  category_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_categories_name (category_name)
) ENGINE=InnoDB;

CREATE TABLE PRODUCTS (
  product_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  seller_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  description TEXT NULL,
  product_condition VARCHAR(100) NOT NULL,
  brand VARCHAR(100) NULL,
  model VARCHAR(100) NULL,
  specifications TEXT NULL,
  starting_price DECIMAL(12,2) NOT NULL,
  image_url VARCHAR(500) NULL,
  approval_status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id),
  INDEX idx_products_seller (seller_id),
  INDEX idx_products_category_status (category_id, approval_status),
  INDEX idx_products_name (product_name),
  CONSTRAINT chk_product_start_price CHECK (starting_price >= 0),
  CONSTRAINT fk_products_seller FOREIGN KEY (seller_id) REFERENCES SELLERS(seller_id) ON DELETE RESTRICT,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES CATEGORIES(category_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE AUCTIONS (
  auction_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id INT UNSIGNED NOT NULL,
  start_time DATETIME NOT NULL,
  end_time DATETIME NOT NULL,
  minimum_bid_increment DECIMAL(12,2) NOT NULL DEFAULT 100.00,
  current_highest_bid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  winner_bid_id INT UNSIGNED NULL,
  status ENUM('UPCOMING','ACTIVE','CLOSED','CANCELLED') NOT NULL DEFAULT 'UPCOMING',
  seller_ending_soon_notified_at DATETIME NULL,
  created_by_admin_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (auction_id),
  UNIQUE KEY uq_auctions_product (product_id),
  INDEX idx_auctions_status_end (status, end_time),
  INDEX idx_auctions_created_admin (created_by_admin_id),
  CONSTRAINT chk_auction_times CHECK (end_time > start_time),
  CONSTRAINT chk_auction_increment CHECK (minimum_bid_increment > 0),
  CONSTRAINT chk_auction_highest CHECK (current_highest_bid >= 0),
  CONSTRAINT fk_auctions_product FOREIGN KEY (product_id) REFERENCES PRODUCTS(product_id) ON DELETE RESTRICT,
  CONSTRAINT fk_auctions_admin FOREIGN KEY (created_by_admin_id) REFERENCES ADMINS(admin_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE BIDS (
  bid_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  auction_id INT UNSIGNED NOT NULL,
  buyer_id INT UNSIGNED NOT NULL,
  bid_amount DECIMAL(12,2) NOT NULL,
  bid_time DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  bid_status ENUM('VALID','INVALID','OUTBID','WINNING') NOT NULL DEFAULT 'VALID',
  PRIMARY KEY (bid_id),
  UNIQUE KEY uq_bid_in_auction (bid_id, auction_id),
  INDEX idx_bids_auction_time (auction_id, bid_time),
  INDEX idx_bids_buyer (buyer_id),
  INDEX idx_bids_auction_amount (auction_id, bid_amount),
  CONSTRAINT chk_bid_amount CHECK (bid_amount > 0),
  CONSTRAINT fk_bids_auction FOREIGN KEY (auction_id) REFERENCES AUCTIONS(auction_id) ON DELETE CASCADE,
  CONSTRAINT fk_bids_buyer FOREIGN KEY (buyer_id) REFERENCES BUYERS(buyer_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

ALTER TABLE AUCTIONS
  ADD CONSTRAINT fk_auctions_winner_bid
  FOREIGN KEY (winner_bid_id, auction_id)
  REFERENCES BIDS(bid_id, auction_id)
  ON DELETE RESTRICT;

CREATE TABLE PAYMENTS (
  payment_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  auction_id INT UNSIGNED NOT NULL,
  buyer_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  payment_method ENUM('CARD_SIMULATION','UPI_SIMULATION','NETBANKING_SIMULATION','WALLET_SIMULATION','CASH_ON_DELIVERY') NOT NULL,
  payment_status ENUM('PENDING','SUCCESSFUL','FAILED') NOT NULL DEFAULT 'PENDING',
  fulfillment_status ENUM('AWAITING_PAYMENT','PAID','PROCESSING','SHIPPED','DELIVERED') NOT NULL DEFAULT 'AWAITING_PAYMENT',
  payment_date DATETIME NULL,
  transaction_reference VARCHAR(100) NULL,
  PRIMARY KEY (payment_id),
  UNIQUE KEY uq_payments_auction (auction_id),
  UNIQUE KEY uq_payments_reference (transaction_reference),
  INDEX idx_payments_buyer_status (buyer_id, payment_status),
  CONSTRAINT chk_payment_amount CHECK (amount >= 0),
  CONSTRAINT fk_payments_auction FOREIGN KEY (auction_id) REFERENCES AUCTIONS(auction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_buyer FOREIGN KEY (buyer_id) REFERENCES BUYERS(buyer_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE WATCHLISTS (
  watchlist_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  buyer_id INT UNSIGNED NOT NULL,
  auction_id INT UNSIGNED NOT NULL,
  added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (watchlist_id),
  UNIQUE KEY uq_watchlist_buyer_auction (buyer_id, auction_id),
  INDEX idx_watchlists_auction (auction_id),
  CONSTRAINT fk_watchlists_buyer FOREIGN KEY (buyer_id) REFERENCES BUYERS(buyer_id) ON DELETE CASCADE,
  CONSTRAINT fk_watchlists_auction FOREIGN KEY (auction_id) REFERENCES AUCTIONS(auction_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE NOTIFICATIONS (
  notification_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  message VARCHAR(1000) NOT NULL,
  notification_type VARCHAR(50) NOT NULL,
  read_status BOOLEAN NOT NULL DEFAULT FALSE,
  related_auction_id INT UNSIGNED NULL,
  related_payment_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  INDEX idx_notifications_user_read (user_id, read_status),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES USERS(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_auction FOREIGN KEY (related_auction_id) REFERENCES AUCTIONS(auction_id) ON DELETE SET NULL,
  CONSTRAINT fk_notifications_payment FOREIGN KEY (related_payment_id) REFERENCES PAYMENTS(payment_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE AUDIT_LOGS (
  log_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  action VARCHAR(100) NOT NULL,
  entity_name VARCHAR(100) NOT NULL,
  record_id VARCHAR(100) NULL,
  action_timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (log_id),
  INDEX idx_audit_entity_record (entity_name, record_id),
  INDEX idx_audit_timestamp (action_timestamp),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES USERS(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

DELIMITER //

CREATE TRIGGER trg_buyers_validate_role
BEFORE INSERT ON BUYERS
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM USERS
    WHERE user_id = NEW.buyer_id AND role = 'BUYER'
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Buyer subtype must reference a BUYER role';
  END IF;
END//

CREATE TRIGGER trg_sellers_validate_role
BEFORE INSERT ON SELLERS
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM USERS
    WHERE user_id = NEW.seller_id AND role = 'SELLER'
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Seller subtype must reference a SELLER role';
  END IF;
END//

CREATE TRIGGER trg_admins_validate_role
BEFORE INSERT ON ADMINS
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM USERS
    WHERE user_id = NEW.admin_id AND role = 'ADMIN'
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Admin subtype must reference an ADMIN role';
  END IF;
END//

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

  IF COALESCE(@skip_bid_validation, 0) = 0 THEN
    SELECT a.status, a.start_time, a.end_time, a.current_highest_bid, a.minimum_bid_increment, p.seller_id
    INTO auction_status_value, auction_start, auction_end, highest, increment_value, seller_user
    FROM AUCTIONS a
    JOIN PRODUCTS p ON p.product_id = a.product_id
    WHERE a.auction_id = NEW.auction_id;

    IF auction_status_value IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Auction does not exist';
    END IF;
    IF auction_status_value <> 'ACTIVE' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Auction is not active';
    END IF;
    IF auction_start > NOW() THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Auction has not started';
    END IF;
    IF auction_end <= NOW() THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Auction bidding has ended';
    END IF;
    IF seller_user = NEW.buyer_id THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Seller cannot bid on own product';
    END IF;
    IF NEW.bid_amount < highest + increment_value THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bid is below the minimum acceptable amount';
    END IF;
  END IF;
END//

CREATE TRIGGER trg_bid_audit_after_insert
AFTER INSERT ON BIDS
FOR EACH ROW
BEGIN
  INSERT INTO AUDIT_LOGS (user_id, action, entity_name, record_id)
  VALUES (NEW.buyer_id, 'PLACE_BID', 'BIDS', CAST(NEW.bid_id AS CHAR));
END//

DELIMITER ;
