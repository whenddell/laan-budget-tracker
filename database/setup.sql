-- Run in Supabase SQL Editor. Preserves existing rows, which remain unassigned and invisible to users.
BEGIN;
CREATE TABLE IF NOT EXISTS public.transactions (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,type text NOT NULL CHECK(type IN ('income','expense')),description text NOT NULL,category text NOT NULL,amount numeric(12,2) NOT NULL CHECK(amount>0),date date NOT NULL DEFAULT CURRENT_DATE,account text,icon text,created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.budgets (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,amount numeric(12,2) NOT NULL CHECK(amount>0),month integer NOT NULL CHECK(month BETWEEN 1 AND 12),year integer NOT NULL);
CREATE TABLE IF NOT EXISTS public.trips (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,name text NOT NULL,destination text NOT NULL,travel_date text NOT NULL,currency varchar(3) NOT NULL,target_budget_php numeric(12,2) NOT NULL CHECK(target_budget_php>0),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.trip_expenses (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,trip_id bigint NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,category text NOT NULL,description text NOT NULL,amount_local numeric(12,2) NOT NULL CHECK(amount_local>0),created_at timestamptz DEFAULT now());
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS account text, ADD COLUMN IF NOT EXISTS icon text;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.trip_expenses ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_month_year_key;
CREATE UNIQUE INDEX IF NOT EXISTS budgets_user_month_year ON public.budgets(user_id,month,year);
CREATE INDEX IF NOT EXISTS transactions_owner ON public.transactions(user_id,date);
CREATE INDEX IF NOT EXISTS trips_owner ON public.trips(user_id);
CREATE INDEX IF NOT EXISTS expenses_owner ON public.trip_expenses(user_id,trip_id);
-- Replace any existing policies on these four app tables to avoid permissive access.
DO $$ DECLARE t text; p record; BEGIN
 FOREACH t IN ARRAY ARRAY['transactions','budgets','trips','trip_expenses'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename=t LOOP
   EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,t);
  END LOOP;
  EXECUTE format('REVOKE ALL ON public.%I FROM anon',t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated',t);
  IF t='trip_expenses' THEN
   EXECUTE 'CREATE POLICY owner_only ON public.trip_expenses FOR ALL TO authenticated USING (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.trips WHERE trips.id = trip_expenses.trip_id AND trips.user_id = (SELECT auth.uid()))) WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.trips WHERE trips.id = trip_expenses.trip_id AND trips.user_id = (SELECT auth.uid())))';
  ELSE
   EXECUTE format('CREATE POLICY owner_only ON public.%I FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()))',t);
  END IF;
 END LOOP;
END $$;
GRANT USAGE, SELECT ON SEQUENCE public.transactions_id_seq, public.budgets_id_seq, public.trips_id_seq, public.trip_expenses_id_seq TO authenticated;
COMMIT;
