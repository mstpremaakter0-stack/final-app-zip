DO $$
DECLARE
  v_deleted int;
BEGIN
  LOOP
    DELETE FROM order_items WHERE id IN (
      SELECT oi.id FROM order_items oi 
      JOIN orders o ON o.id = oi.order_id 
      WHERE o.restaurant_id = 'f50fc793-9f16-4f7e-aab7-9848a61553c3' 
        AND o.customer_name LIKE 'Stress Test%' 
      LIMIT 50000
    );
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    EXIT WHEN v_deleted = 0;
  END LOOP;

  LOOP
    DELETE FROM orders WHERE id IN (
      SELECT id FROM orders 
      WHERE restaurant_id = 'f50fc793-9f16-4f7e-aab7-9848a61553c3' 
        AND customer_name LIKE 'Stress Test%' 
      LIMIT 50000
    );
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    EXIT WHEN v_deleted = 0;
  END LOOP;
END $$;

UPDATE restaurants SET billing_mode = 'credit' WHERE id = 'f50fc793-9f16-4f7e-aab7-9848a61553c3';