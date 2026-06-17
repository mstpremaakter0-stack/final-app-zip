create table public.order_messages (
  id uuid primary key default gen_random_uuid(),
  online_order_id uuid not null references public.online_orders(id) on delete cascade,
  restaurant_id uuid not null,
  sender_role text not null check (sender_role in ('customer','owner','rider')),
  sender_name text,
  message text not null,
  read_by_customer boolean not null default false,
  read_by_owner boolean not null default false,
  read_by_rider boolean not null default false,
  created_at timestamptz not null default now()
);

create index order_messages_order_idx on public.order_messages(online_order_id, created_at);
create index order_messages_restaurant_unread_idx on public.order_messages(restaurant_id, created_at desc) where read_by_owner = false;

alter table public.order_messages enable row level security;

create policy "public read order messages"
  on public.order_messages for select using (true);

create policy "public insert order messages"
  on public.order_messages for insert with check (true);

create policy "public update order messages read flags"
  on public.order_messages for update using (true) with check (true);

alter publication supabase_realtime add table public.order_messages;
alter table public.order_messages replica identity full;