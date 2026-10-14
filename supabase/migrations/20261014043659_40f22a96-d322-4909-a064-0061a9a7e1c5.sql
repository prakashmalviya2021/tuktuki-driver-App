CREATE POLICY "ad banners read active" ON storage.objects FOR SELECT TO anon, authenticated
 USING (bucket_id='ad-banners' AND (EXISTS (SELECT 1 FROM public.advertisements a WHERE a.banner_url = name AND a.status='active') OR public.has_role(auth.uid(),'admin')));
CREATE POLICY "ad banners admin upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='ad-banners' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "ad banners admin delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='ad-banners' AND public.has_role(auth.uid(),'admin'));