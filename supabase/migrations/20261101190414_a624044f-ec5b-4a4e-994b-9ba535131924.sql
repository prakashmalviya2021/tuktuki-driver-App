CREATE OR REPLACE FUNCTION public.complete_cash_trip(_trip_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t trips; pct numeric; fee numeric;
BEGIN
 UPDATE trips SET status='completed', payment_status=CASE WHEN payment_mode='cash' THEN 'paid' ELSE payment_status END, updated_at=now()
  WHERE id=_trip_id AND driver_id=auth.uid() AND status='in_progress' RETURNING * INTO t;
 IF NOT FOUND THEN RAISE EXCEPTION 'ride not in progress'; END IF;
 SELECT commission_pct INTO pct FROM fare_settings WHERE category=t.vehicle_category;
 fee := round(coalesce(t.fare,0)*coalesce(pct,0)/100, 2);
 IF fee > 0 THEN
  UPDATE user_wallets SET balance=balance-fee, updated_at=now() WHERE user_id=t.driver_id;
  INSERT INTO ledger(user_id,trip_id,amount,kind,note) VALUES (t.driver_id,t.id,-fee,'commission','Commission '||pct||'%');
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_topup_wallet(_admin uuid, _phone text, _amount numeric) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid; bal numeric;
BEGIN
 IF NOT has_role(_admin,'admin') THEN RAISE EXCEPTION 'not admin'; END IF;
 IF _amount IS NULL OR _amount <= 0 OR _amount > 50000 THEN RAISE EXCEPTION 'invalid amount'; END IF;
 SELECT id INTO uid FROM profiles WHERE phone=_phone;
 IF uid IS NULL THEN RAISE EXCEPTION 'user not found'; END IF;
 UPDATE user_wallets SET balance=balance+_amount, updated_at=now() WHERE user_id=uid RETURNING balance INTO bal;
 INSERT INTO ledger(user_id,amount,kind,note) VALUES (uid,_amount,'topup','Wallet recharge by admin');
 RETURN bal;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_topup_wallet(uuid,text,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_wallet(uuid,text,numeric) TO service_role;

DO $$ BEGIN
 BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_wallets; EXCEPTION WHEN others THEN NULL; END;
 BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.trips; EXCEPTION WHEN others THEN NULL; END;
END $$;