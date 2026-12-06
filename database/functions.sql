USE online_auction_system;

DROP FUNCTION IF EXISTS fn_auction_bid_count;
DROP FUNCTION IF EXISTS fn_current_bid;

DELIMITER //

CREATE FUNCTION fn_auction_bid_count(p_auction_id INT UNSIGNED)
RETURNS INT UNSIGNED
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE result_count INT UNSIGNED;
  SELECT COUNT(*) INTO result_count
  FROM BIDS
  WHERE auction_id=p_auction_id;
  RETURN result_count;
END//

CREATE FUNCTION fn_current_bid(p_auction_id INT UNSIGNED)
RETURNS DECIMAL(12,2)
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE result_amount DECIMAL(12,2);
  SELECT COALESCE(MAX(bid_amount),0)
  INTO result_amount
  FROM BIDS
  WHERE auction_id=p_auction_id;
  RETURN result_amount;
END//

DELIMITER ;
