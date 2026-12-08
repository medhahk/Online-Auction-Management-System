USE online_auction_system;

ALTER TABLE SELLERS
  ADD COLUMN store_description TEXT NULL,
  ADD COLUMN logo_url VARCHAR(500) NULL;

ALTER TABLE PRODUCTS
  ADD COLUMN brand VARCHAR(100) NULL,
  ADD COLUMN model VARCHAR(100) NULL,
  ADD COLUMN specifications TEXT NULL;

ALTER TABLE AUCTIONS
  ADD COLUMN seller_ending_soon_notified_at DATETIME NULL;

ALTER TABLE PAYMENTS
  ADD COLUMN fulfillment_status ENUM(
    'AWAITING_PAYMENT',
    'PAID',
    'PROCESSING',
    'SHIPPED',
    'DELIVERED'
  ) NOT NULL DEFAULT 'AWAITING_PAYMENT';

UPDATE PAYMENTS
SET fulfillment_status = CASE
  WHEN payment_status = 'SUCCESSFUL' THEN 'PAID'
  ELSE 'AWAITING_PAYMENT'
END;

ALTER TABLE NOTIFICATIONS
  ADD COLUMN related_auction_id INT UNSIGNED NULL,
  ADD COLUMN related_payment_id INT UNSIGNED NULL,
  ADD INDEX idx_notifications_related_auction (related_auction_id),
  ADD INDEX idx_notifications_related_payment (related_payment_id),
  ADD CONSTRAINT fk_notifications_auction
    FOREIGN KEY (related_auction_id) REFERENCES AUCTIONS(auction_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_notifications_payment
    FOREIGN KEY (related_payment_id) REFERENCES PAYMENTS(payment_id) ON DELETE SET NULL;
