-- The Secret Crescent — Stage 1
-- Run once in Supabase SQL Editor after reviewing this file.
-- Uses the existing exchanges and participants tables; does not expose the service-role key.

create or replace function public.create_exchange(p_title text)
returns table (exchange_id uuid, join_code text, exchange_title text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_code text;
  v_title text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.' using errcode = '28000';
  end if;
  v_title := nullif(trim(p_title), '');
  if v_title is null or length(v_title) > 80 then
    raise exception 'Please enter an exchange name (up to 80 characters).';
  end if;

  -- Retry in the extremely unlikely event that a generated code already exists.
  loop
    v_code := upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 8));
    exit when not exists (select 1 from public.exchanges e where e.code = v_code);
  end loop;

  insert into public.exchanges (title, code, organizer_id, status)
  values (v_title, v_code, auth.uid(), 'open')
  returning id into v_id;

  return query select v_id, v_code, v_title;
end;
$$;

create or replace function public.join_exchange(p_code text, p_display_name text)
returns table (exchange_id uuid, exchange_title text, participant_id uuid, participant_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exchange public.exchanges%rowtype;
  v_participant_id uuid;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.' using errcode = '28000';
  end if;
  v_name := nullif(trim(p_display_name), '');
  if v_name is null or length(v_name) > 40 then
    raise exception 'Please enter a display name (up to 40 characters).';
  end if;

  select * into v_exchange
  from public.exchanges e
  where upper(e.code) = upper(trim(p_code))
  limit 1;

  if v_exchange.id is null then
    raise exception 'That join code was not found.';
  end if;
  if v_exchange.status <> 'open' then
    raise exception 'This exchange is no longer accepting participants.';
  end if;

  -- A user may join an exchange only once. Return their existing membership if present.
  select p.id into v_participant_id
  from public.participants p
  where p.exchange_id = v_exchange.id and p.user_id = auth.uid();

  if v_participant_id is null then
    insert into public.participants (exchange_id, user_id, display_name)
    values (v_exchange.id, auth.uid(), v_name)
    returning id into v_participant_id;
  else
    update public.participants p
      set display_name = v_name
      where p.id = v_participant_id;
  end if;

  return query select v_exchange.id, v_exchange.title, v_participant_id, v_name;
end;
$$;

revoke all on function public.create_exchange(text) from public;
revoke all on function public.join_exchange(text, text) from public;
grant execute on function public.create_exchange(text) to authenticated;
grant execute on function public.join_exchange(text, text) to authenticated;

-- Read policies already exist in the project. These RPCs perform inserts safely
-- without granting broad direct INSERT access to the underlying tables.
