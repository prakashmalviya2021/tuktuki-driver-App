DROP FUNCTION public.add_change_to_rider_wallet(uuid,numeric);
CREATE OR REPLACE FUNCTION public.add_change_to_rider_wallet(_trip_id uuid, _amount numeric, _driver_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.trips;
BEGIN
  IF _amount IS NULL OR _amount <= 0 OR _amount > 500 THEN RAISE EXCEPTION 'Amount must be between 1 and 500'; END IF;
  SELECT * INTO t FROM public.trips WHERE id=_trip_id FOR UPDATE;
  IF t IS NULL OR t.driver_id IS DISTINCT FROM _driver_id THEN RAISE EXCEPTION 'Not your trip'; END IF;
  IF t.payment_mode <> 'cash' THEN RAISE EXCEPTION 'Only for cash trips'; END IF;
  UPDATE public.user_wallets SET balance=balance-_amount, updated_at=now() WHERE user_id=t.driver_id;
  UPDATE public.user_wallets SET balance=balance+_amount, updated_at=now() WHERE user_id=t.rider_id;
  INSERT INTO public.ledger(user_id,trip_id,amount,kind,note) VALUES
   (t.driver_id,t.id,-_amount,'change_adjust','Change added to rider wallet'),
   (t.rider_id,t.id,_amount,'change_adjust','Change received from driver');
END $$;
REVOKE ALL ON FUNCTION public.add_change_to_rider_wallet(uuid,numeric,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_change_to_rider_wallet(uuid,numeric,uuid) TO service_role;