DROP POLICY "ads read" ON public.advertisements;
CREATE POLICY "ads visitor read" ON public.advertisements FOR SELECT TO anon USING (status='active');
CREATE POLICY "ads signed in read" ON public.advertisements FOR SELECT TO authenticated USING (status='active' OR public.has_role(auth.uid(),'admin'));