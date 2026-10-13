CREATE TYPE public.app_role AS ENUM ('admin','driver','rider');
CREATE TYPE public.doc_type AS ENUM ('Driving License','RC','Insurance','Aadhaar','PAN','Fitness','Permit');

CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id, role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
CREATE POLICY "own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, first_name text NOT NULL DEFAULT '', last_name text NOT NULL DEFAULT '', phone text NOT NULL UNIQUE, emergency_phone text, dob date, gender text, photo_path text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TRIGGER t_profiles BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.driver_profiles (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, vehicle_category text, vehicle_subtype text, vehicle_make text, vehicle_model text, fuel_type text, vehicle_number text, registration_year int, custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb, duty_status text NOT NULL DEFAULT 'offline', is_verified boolean NOT NULL DEFAULT false, is_locked boolean NOT NULL DEFAULT false, lock_reason text, ignored_dispatches int NOT NULL DEFAULT 0, frozen_until timestamptz, latitude double precision, longitude double precision, terms_accepted boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.driver_profiles TO authenticated; GRANT ALL ON public.driver_profiles TO service_role;
ALTER TABLE public.driver_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dp read" ON public.driver_profiles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "dp insert" ON public.driver_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND is_verified = false);
CREATE POLICY "dp admin update" ON public.driver_profiles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER t_dp BEFORE UPDATE ON public.driver_profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- driver-safe self update (duty/location) without touching verification
CREATE OR REPLACE FUNCTION public.set_my_duty(_status text, _lat double precision, _lng double precision) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.driver_profiles;
BEGIN
  SELECT * INTO d FROM public.driver_profiles WHERE user_id = auth.uid();
  IF d IS NULL THEN RAISE EXCEPTION 'Not a driver'; END IF;
  IF _status = 'online' AND (NOT d.is_verified OR d.is_locked OR (d.frozen_until IS NOT NULL AND d.frozen_until > now())) THEN RAISE EXCEPTION 'Cannot go online'; END IF;
  UPDATE public.driver_profiles SET duty_status = _status, latitude = _lat, longitude = _lng WHERE user_id = auth.uid();
END $$;

CREATE TABLE public.driver_documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), driver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, document_type public.doc_type NOT NULL, document_number text, file_url text, status text NOT NULL DEFAULT 'pending', rejection_reason text, expiry_date date, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(driver_id, document_type));
GRANT SELECT, INSERT, UPDATE ON public.driver_documents TO authenticated; GRANT ALL ON public.driver_documents TO service_role;
ALTER TABLE public.driver_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc read" ON public.driver_documents FOR SELECT TO authenticated USING (driver_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "doc insert" ON public.driver_documents FOR INSERT TO authenticated WITH CHECK (driver_id = auth.uid() AND status = 'pending');
CREATE POLICY "doc owner resubmit" ON public.driver_documents FOR UPDATE TO authenticated USING (driver_id = auth.uid()) WITH CHECK (driver_id = auth.uid() AND status = 'pending');
CREATE POLICY "doc admin update" ON public.driver_documents FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER t_docs BEFORE UPDATE ON public.driver_documents FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.form_field_config (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), field_key text NOT NULL UNIQUE, label_en text NOT NULL, label_hi text, field_type text NOT NULL DEFAULT 'text', options jsonb NOT NULL DEFAULT '[]'::jsonb, step text NOT NULL DEFAULT 'personal', is_active boolean NOT NULL DEFAULT true, is_required boolean NOT NULL DEFAULT true, is_custom boolean NOT NULL DEFAULT false, sort_order int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.form_field_config TO anon; GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_field_config TO authenticated; GRANT ALL ON public.form_field_config TO service_role;
ALTER TABLE public.form_field_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fields public read" ON public.form_field_config FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "fields admin write" ON public.form_field_config FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "fields no delete core" ON public.form_field_config AS RESTRICTIVE FOR DELETE TO authenticated USING (is_custom);
CREATE TRIGGER t_fields BEFORE UPDATE ON public.form_field_config FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.form_field_config (field_key,label_en,label_hi,field_type,step,sort_order) VALUES
('full_name','Full Name','पूरा नाम','text','personal',1),
('mobile','Mobile Number','मोबाइल नंबर','tel','personal',2),
('gender','Gender','लिंग','select','personal',3),
('dob','Date of Birth','जन्म तिथि','date','personal',4),
('driver_photo','Driver Photo','ड्राइवर फोटो','file','personal',5),
('vehicle_category','Vehicle Category','वाहन श्रेणी','select','vehicle',6),
('vehicle_make','Vehicle Make','वाहन कंपनी','select','vehicle',7),
('vehicle_model','Vehicle Model','वाहन मॉडल','select','vehicle',8),
('vehicle_number','Vehicle Number','वाहन नंबर','text','vehicle',9),
('registration_year','Registration Year','रजिस्ट्रेशन वर्ष','number','vehicle',10),
('rc_photo','RC Photo','आरसी फोटो','file','documents',11),
('aadhaar_number','Aadhaar Number','आधार नंबर','text','documents',12),
('aadhaar_photo','Aadhaar Photo','आधार फोटो','file','documents',13),
('dl_number','Driving License Number','ड्राइविंग लाइसेंस नंबर','text','documents',14),
('dl_photo','Driving License Photo','ड्राइविंग लाइसेंस फोटो','file','documents',15),
('dl_expiry','DL Expiry Date','लाइसेंस समाप्ति तिथि','date','documents',16),
('insurance_photo','Insurance Photo','बीमा फोटो','file','documents',17),
('insurance_expiry','Insurance Expiry Date','बीमा समाप्ति तिथि','date','documents',18),
('pan_number','PAN Card Number','पैन कार्ड नंबर','text','documents',19),
('pan_photo','PAN Card Photo','पैन कार्ड फोटो','file','documents',20),
('fitness_expiry','Vehicle Fitness Expiry Date','फिटनेस समाप्ति तिथि','date','documents',21),
('permit_expiry','Commercial Permit Expiry Date','परमिट समाप्ति तिथि','date','documents',22);

CREATE TABLE public.vehicle_catalog (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL, subtype text NOT NULL, make text NOT NULL, model text NOT NULL, UNIQUE(category, subtype, make, model));
GRANT SELECT ON public.vehicle_catalog TO anon, authenticated; GRANT INSERT, UPDATE, DELETE ON public.vehicle_catalog TO authenticated; GRANT ALL ON public.vehicle_catalog TO service_role;
ALTER TABLE public.vehicle_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "catalog read" ON public.vehicle_catalog FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "catalog admin" ON public.vehicle_catalog FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

INSERT INTO public.vehicle_catalog (category,subtype,make,model)
SELECT 'bike','two_wheeler',v.make,m FROM (VALUES
 ('Hero', ARRAY['Splendor Plus','HF Deluxe','Passion Pro','Glamour','Super Splendor','Xpulse 200','Destini','Pleasure Plus','Zoom','Vida V1']),
 ('Bajaj', ARRAY['Pulsar 150','Pulsar NS200','Platina 100','Platina 110','CT 101','CT 110X','Avenger Cruise','Discover','Chetak EV','Dominar']),
 ('Honda', ARRAY['Activa 6G','Activa 125','Shine 100','Shine 125','SP 125','Unicorn','Hornet','Dio','Hness CB350']),
 ('TVS', ARRAY['Apache RTR 160','Apache RTR 200','Jupiter','Raider 125','XL 100 Heavy Duty','XL 100 Comfort','Ntorq','Sport','Star City Plus','iQube EV']),
 ('Yamaha', ARRAY['FZ','R15','MT-15']),
 ('Suzuki', ARRAY['Access 125','Burgman']),
 ('Royal Enfield', ARRAY['Classic 350','Bullet 350','Hunter 350']),
 ('Ola', ARRAY['S1 X','S1 Pro']),
 ('Ather', ARRAY['Ather 450X','Rizta'])
) v(make, models), unnest(v.models) m;

INSERT INTO public.vehicle_catalog (category,subtype,make,model) VALUES
('3w','cargo','Bajaj','Maxima C'),('3w','cargo','Piaggio','Ape Xtra LDX'),('3w','cargo','Mahindra','Treo Zor'),('3w','cargo','Mahindra','Alfa Load'),('3w','cargo','TVS','King Kargo'),
('3w','passenger','Bajaj','RE Optima'),('3w','passenger','Bajaj','RE E-Tec'),('3w','passenger','Piaggio','Ape City+'),('3w','passenger','Piaggio','Ape E-City FX'),('3w','passenger','Mahindra','Treo Yaari'),('3w','passenger','TVS','King Duramax'),
('4w','cargo','Tata','Ace Gold (Chota Hathi)'),('4w','cargo','Tata','Ace EV'),('4w','cargo','Tata','Intra V10'),('4w','cargo','Tata','Intra V20'),('4w','cargo','Tata','Intra V30'),('4w','cargo','Tata','Intra V50'),('4w','cargo','Tata','407 Gold SFC'),
('4w','cargo','Mahindra','Jeeto Strong'),('4w','cargo','Mahindra','Zeo EV'),('4w','cargo','Mahindra','Bolero Pik-Up FB'),('4w','cargo','Mahindra','Bolero Maxx Pik-Up'),('4w','cargo','Ashok Leyland','DOST Lite'),('4w','cargo','Ashok Leyland','BADA DOST'),
('4w','passenger','Maruti Suzuki','Alto K9'),('4w','passenger','Maruti Suzuki','WagonR'),('4w','passenger','Maruti Suzuki','Celerio'),('4w','passenger','Maruti Suzuki','Swift'),('4w','passenger','Maruti Suzuki','Dzire Tour S'),
('4w','passenger','Tata','Tiago EV'),('4w','passenger','Tata','Tigor EV'),('4w','passenger','Hyundai','i20'),('4w','passenger','Hyundai','Aura'),('4w','passenger','Hyundai','Creta'),
('4w','passenger','Toyota','Innova Crysta'),('4w','passenger','Mahindra','Bolero Neo'),('4w','passenger','Mahindra','Scorpio-N'),('4w','passenger','Force Motors','Trax Toofan');

CREATE TABLE public.fare_settings (category text PRIMARY KEY, label text NOT NULL, base_fare numeric NOT NULL, per_km numeric NOT NULL, commission_pct numeric NOT NULL DEFAULT 10, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.fare_settings TO anon, authenticated; GRANT UPDATE, INSERT ON public.fare_settings TO authenticated; GRANT ALL ON public.fare_settings TO service_role;
ALTER TABLE public.fare_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fare read" ON public.fare_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "fare admin" ON public.fare_settings FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.fare_settings VALUES ('bike','Bike',20,7,10,now()),('auto','Auto / E-Rickshaw',25,10,10,now()),('car','Taxi Car',40,14,12,now()),('loading','Chota Hathi',80,18,12,now());

CREATE TABLE public.user_wallets (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, balance numeric NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.user_wallets TO authenticated; GRANT ALL ON public.user_wallets TO service_role;
ALTER TABLE public.user_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wallet read" ON public.user_wallets FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.bank_details (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, bank_name text NOT NULL, holder_name text NOT NULL, account_number text NOT NULL, ifsc text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.bank_details TO authenticated; GRANT ALL ON public.bank_details TO service_role;
ALTER TABLE public.bank_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bank read" ON public.bank_details FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "bank insert" ON public.bank_details FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "bank update" ON public.bank_details FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE TRIGGER t_bank BEFORE UPDATE ON public.bank_details FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.trips (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), rider_id uuid NOT NULL REFERENCES public.profiles(id), driver_id uuid REFERENCES public.profiles(id), vehicle_category text NOT NULL, pickup_address text NOT NULL, pickup_lat double precision, pickup_lng double precision, drop_address text NOT NULL, drop_lat double precision, drop_lng double precision, distance_km numeric NOT NULL DEFAULT 0, fare numeric NOT NULL, payment_mode text NOT NULL DEFAULT 'cash', payment_status text NOT NULL DEFAULT 'pending', status text NOT NULL DEFAULT 'requested', otp text NOT NULL DEFAULT lpad((floor(random()*10000))::int::text,4,'0'), driver_travelled_km numeric NOT NULL DEFAULT 0, drop_changes jsonb NOT NULL DEFAULT '[]'::jsonb, sos_triggered boolean NOT NULL DEFAULT false, sos_lat double precision, sos_lng double precision, sos_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.trips TO authenticated; GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "trip read" ON public.trips FOR SELECT TO authenticated USING (rider_id = auth.uid() OR driver_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR (status='requested' AND public.has_role(auth.uid(),'driver')));
CREATE POLICY "trip create" ON public.trips FOR INSERT TO authenticated WITH CHECK (rider_id = auth.uid() AND driver_id IS NULL AND status='requested');
CREATE TRIGGER t_trips BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.ledger (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES public.profiles(id), trip_id uuid REFERENCES public.trips(id), account text NOT NULL DEFAULT 'user', amount numeric NOT NULL, kind text NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.ledger TO authenticated; GRANT SELECT, INSERT ON public.ledger TO service_role;
ALTER TABLE public.ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ledger read" ON public.ledger FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

-- signup trigger: profile + role (rider/driver only) + wallet
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r text := coalesce(NEW.raw_user_meta_data->>'role','rider');
BEGIN
  IF r NOT IN ('rider','driver') THEN r := 'rider'; END IF;
  INSERT INTO public.profiles (id, first_name, last_name, phone, emergency_phone)
  VALUES (NEW.id, coalesce(NEW.raw_user_meta_data->>'first_name',''), coalesce(NEW.raw_user_meta_data->>'last_name',''),
          coalesce(NEW.raw_user_meta_data->>'phone', split_part(NEW.email,'@',1)), NEW.raw_user_meta_data->>'emergency_phone');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, r::public.app_role);
  INSERT INTO public.user_wallets (user_id) VALUES (NEW.id);
  IF r = 'driver' THEN INSERT INTO public.driver_profiles (user_id) VALUES (NEW.id); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- legacy tables: lock down
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "legacy admin drivers" ON public.drivers FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "legacy admin users" ON public.users FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "legacy admin rides" ON public.rides FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "legacy admin wallets" ON public.wallets FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
GRANT SELECT ON public.advertisements TO anon, authenticated; GRANT INSERT, UPDATE, DELETE ON public.advertisements TO authenticated;
CREATE POLICY "ads read" ON public.advertisements FOR SELECT TO anon, authenticated USING (status = 'active' OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "ads admin" ON public.advertisements FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- storage: files under <user_id>/...
CREATE POLICY "docs owner upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id IN ('driver-documents','profile-photos') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "docs owner update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id IN ('driver-documents','profile-photos') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "docs owner or admin read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id IN ('driver-documents','profile-photos') AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(),'admin')));