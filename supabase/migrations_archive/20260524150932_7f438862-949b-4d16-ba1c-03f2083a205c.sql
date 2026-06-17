create or replace function public.resolve_my_customer_phone()
returns text language plpgsql security definer set search_path=public as $$
declare _uid uuid := auth.uid(); _email text; _phone text;
begin
  if _uid is null then return null; end if;
  select phone, email into _phone, _email
    from customer_user_profiles where user_id = _uid;
  if _phone is not null and _phone <> '' then return _phone; end if;
  if _email is null then
    select email into _email from auth.users where id = _uid;
  end if;
  if _email is null then return null; end if;
  select customer_phone into _phone from online_orders
    where lower(customer_email) = lower(_email)
      and customer_phone is not null and customer_phone <> ''
    order by created_at desc limit 1;
  if _phone is null then
    begin
      select phone into _phone from customer_accounts
        where lower(email) = lower(_email)
          and phone is not null and phone <> ''
        order by created_at desc limit 1;
    exception when undefined_table or undefined_column then _phone := null;
    end;
  end if;
  if _phone is not null then
    insert into customer_user_profiles (user_id, email, phone)
      values (_uid, _email, _phone)
      on conflict (user_id) do update
        set phone = excluded.phone
        where customer_user_profiles.phone is null
           or customer_user_profiles.phone = '';
  end if;
  return _phone;
end $$;

grant execute on function public.resolve_my_customer_phone() to authenticated;