-- The Secret Crescent: secure Secret Giver draw
-- Run once in the Supabase SQL Editor as the project database owner.

BEGIN;

-- Each assignment belongs to one exchange. This table was confirmed empty
-- before preparing this migration.
ALTER TABLE public.secret_assignments
  ADD COLUMN exchange_id uuid;

ALTER TABLE public.participants
  ADD CONSTRAINT participants_exchange_id_id_key UNIQUE (exchange_id, id);

ALTER TABLE public.secret_assignments
  DROP CONSTRAINT secret_assignments_pkey,
  DROP CONSTRAINT secret_assignments_recipient_id_key,
  DROP CONSTRAINT secret_assignments_giver_id_fkey,
  DROP CONSTRAINT secret_assignments_recipient_id_fkey;

ALTER TABLE public.secret_assignments
  ALTER COLUMN exchange_id SET NOT NULL,
  ADD CONSTRAINT secret_assignments_pkey PRIMARY KEY (exchange_id, giver_id),
  ADD CONSTRAINT secret_assignments_exchange_id_fkey
    FOREIGN KEY (exchange_id) REFERENCES public.exchanges(id) ON DELETE CASCADE,
  ADD CONSTRAINT secret_assignments_giver_same_exchange_fkey
    FOREIGN KEY (exchange_id, giver_id)
    REFERENCES public.participants(exchange_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT secret_assignments_recipient_same_exchange_fkey
    FOREIGN KEY (exchange_id, recipient_id)
    REFERENCES public.participants(exchange_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT secret_assignments_recipient_per_exchange_key
    UNIQUE (exchange_id, recipient_id);

-- No direct table access for browser users. Access is through narrow RPCs below.
ALTER TABLE public.secret_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.secret_assignments FROM anon, authenticated;

-- Only the exchange organizer may close registration.
CREATE OR REPLACE FUNCTION public.close_exchange_registration(p_exchange_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in.';
  END IF;

  UPDATE public.exchanges
  SET status = 'closed'
  WHERE id = p_exchange_id
    AND organizer_id = auth.uid()
    AND status = 'open';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the organizer can close an open exchange.';
  END IF;
END;
$$;

-- Only the organizer can run the draw, and only after registration is closed.
-- Randomly orders participants and assigns each person the next person in a
-- circular list, guaranteeing no self-assignments and one recipient each.
CREATE OR REPLACE FUNCTION public.run_secret_draw(p_exchange_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_organizer uuid;
  v_ids uuid[];
  v_count integer;
  i integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in.';
  END IF;

  SELECT status, organizer_id
    INTO v_status, v_organizer
  FROM public.exchanges
  WHERE id = p_exchange_id
  FOR UPDATE;

  IF NOT FOUND OR v_organizer IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the exchange organizer can run this draw.';
  END IF;

  IF v_status <> 'closed' THEN
    RAISE EXCEPTION 'Registration must be closed before the draw.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.secret_assignments
    WHERE exchange_id = p_exchange_id
  ) THEN
    RAISE EXCEPTION 'The draw has already been created.';
  END IF;

  SELECT array_agg(id ORDER BY random())
    INTO v_ids
  FROM public.participants
  WHERE exchange_id = p_exchange_id;

  v_count := COALESCE(array_length(v_ids, 1), 0);
  IF v_count < 2 THEN
    RAISE EXCEPTION 'At least two participants are required.';
  END IF;

  FOR i IN 1..v_count LOOP
    INSERT INTO public.secret_assignments (exchange_id, giver_id, recipient_id)
    VALUES (
      p_exchange_id,
      v_ids[i],
      v_ids[CASE WHEN i = v_count THEN 1 ELSE i + 1 END]
    );
  END LOOP;

  UPDATE public.exchanges
  SET status = 'drawn'
  WHERE id = p_exchange_id;
END;
$$;

-- A participant can retrieve only their own recipient's display name.
CREATE OR REPLACE FUNCTION public.get_my_secret_recipient(p_exchange_id uuid)
RETURNS TABLE(recipient_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT recipient.display_name
  FROM public.secret_assignments AS assignment
  JOIN public.participants AS giver
    ON giver.id = assignment.giver_id
   AND giver.exchange_id = assignment.exchange_id
  JOIN public.participants AS recipient
    ON recipient.id = assignment.recipient_id
   AND recipient.exchange_id = assignment.exchange_id
  JOIN public.exchanges AS exchange
    ON exchange.id = assignment.exchange_id
  WHERE assignment.exchange_id = p_exchange_id
    AND giver.user_id = auth.uid()
    AND exchange.status = 'drawn'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.close_exchange_registration(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.run_secret_draw(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_secret_recipient(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.close_exchange_registration(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.run_secret_draw(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_secret_recipient(uuid) TO authenticated;

COMMIT;
