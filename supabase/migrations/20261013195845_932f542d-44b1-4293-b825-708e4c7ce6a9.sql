CREATE OR REPLACE FUNCTION public.submit_driver_onboarding(payload jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); f record; v jsonb := payload->'values'; d jsonb; yr integer; field text; path text;
BEGIN
 IF uid IS NULL OR NOT public.has_role(uid,'driver') THEN RAISE EXCEPTION 'Driver account required'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.driver_profiles WHERE user_id=uid AND terms_accepted=false) THEN RAISE EXCEPTION 'Signup already submitted'; END IF;
 FOR f IN SELECT * FROM public.form_field_config WHERE is_active LOOP
  IF f.is_required AND coalesce(v->>f.field_key,'') = '' THEN RAISE EXCEPTION 'Required field: %',f.label_en; END IF;
  IF f.field_type='file' AND coalesce(v->>f.field_key,'') <> '' THEN
   path := v->>f.field_key;
   IF split_part(path,'/',1) <> uid::text OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE name=path AND bucket_id=CASE WHEN f.field_key='driver_photo' THEN 'profile-photos' ELSE 'driver-documents' END) THEN RAISE EXCEPTION 'Invalid uploaded file'; END IF;
  END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM public.form_field_config WHERE field_key='registration_year' AND is_active) AND coalesce(v->>'registration_year','')<>'' THEN
  yr := (v->>'registration_year')::integer;
  IF yr < extract(year from current_date)::integer-10 OR yr > extract(year from current_date)::integer THEN RAISE EXCEPTION 'Vehicle must be at most 10 years old'; END IF;
 END IF;
 IF EXISTS (SELECT 1 FROM public.form_field_config WHERE field_key='mobile' AND is_active) AND v->>'mobile' <> (SELECT phone FROM public.profiles WHERE id=uid) THEN RAISE EXCEPTION 'Use your account mobile number'; END IF;
 IF NOT coalesce((payload->>'terms')::boolean,false) THEN RAISE EXCEPTION 'Please accept the declaration'; END IF;
 IF coalesce(v->>'vehicle_category','')<>'' AND NOT EXISTS (SELECT 1 FROM public.vehicle_catalog WHERE category=v->>'vehicle_category' AND subtype=v->>'vehicle_subtype' AND make=v->>'vehicle_make' AND model=v->>'vehicle_model') THEN RAISE EXCEPTION 'Select a valid vehicle'; END IF;
 UPDATE public.profiles SET first_name=coalesce(nullif(split_part(v->>'full_name',' ',1),''),first_name),last_name=CASE WHEN coalesce(v->>'full_name','')<>'' THEN trim(substr(v->>'full_name',length(split_part(v->>'full_name',' ',1))+1)) ELSE last_name END, gender=nullif(v->>'gender',''),dob=nullif(v->>'dob','')::date, photo_path=nullif(v->>'driver_photo',''), emergency_phone=nullif(v->>'emergency_phone','') WHERE id=uid;
 UPDATE public.driver_profiles SET vehicle_category=nullif(v->>'vehicle_category',''),vehicle_subtype=nullif(v->>'vehicle_subtype',''),vehicle_make=nullif(v->>'vehicle_make',''),vehicle_model=nullif(v->>'vehicle_model',''),vehicle_number=nullif(v->>'vehicle_number',''),fuel_type=nullif(v->>'fuel_type',''),registration_year=yr,custom_fields=coalesce(v,'{}'::jsonb),terms_accepted=true,is_verified=false,duty_status='offline' WHERE user_id=uid;
 FOR d IN SELECT value FROM jsonb_array_elements(coalesce(payload->'documents','[]'::jsonb)) LOOP
  IF coalesce(d->>'file_url','')<>'' AND (split_part(d->>'file_url','/',1)<>uid::text OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE name=d->>'file_url' AND bucket_id='driver-documents')) THEN RAISE EXCEPTION 'Invalid document file'; END IF;
  INSERT INTO public.driver_documents(driver_id,document_type,document_number,file_url,expiry_date,status) VALUES(uid,(d->>'document_type')::public.doc_type,nullif(d->>'document_number',''),nullif(d->>'file_url',''),nullif(d->>'expiry_date','')::date,'pending') ON CONFLICT(driver_id,document_type) DO UPDATE SET document_number=excluded.document_number,file_url=excluded.file_url,expiry_date=excluded.expiry_date,status='pending',rejection_reason=null;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.submit_driver_onboarding(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_driver_onboarding(jsonb) TO authenticated;