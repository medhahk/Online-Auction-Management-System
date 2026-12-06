USE online_auction_system;

CREATE INDEX idx_users_email_status ON USERS(email, account_status);
CREATE INDEX idx_products_approval_category ON PRODUCTS(approval_status, category_id);
CREATE INDEX idx_auctions_status_time ON AUCTIONS(status, start_time, end_time);
CREATE INDEX idx_bids_auction_amount_time ON BIDS(auction_id, bid_amount DESC, bid_time ASC);
CREATE INDEX idx_payments_status_buyer ON PAYMENTS(payment_status, buyer_id);
CREATE INDEX idx_notifications_user_created ON NOTIFICATIONS(user_id, created_at DESC);
