create table if not exists public.birthday_state (
  path text primary key check (length(path) between 1 and 200),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  check (
    path not like 'audio/%'
    or (jsonb_typeof(value) = 'string' and length(value #>> '{}') < 1500000)
  )
);

alter table public.birthday_state enable row level security;
grant select, insert, update, delete on public.birthday_state to authenticated;

drop policy if exists "Approved birthday accounts can access state" on public.birthday_state;
create policy "Approved birthday accounts can access state"
on public.birthday_state
for all
to authenticated
using (
  lower(auth.jwt() ->> 'email') in (
    'ansari124463@gmail.com',
    'imanyounas52@gmail.com',
    'zeeshan06042003@gmail.com'
  )
)
with check (
  lower(auth.jwt() ->> 'email') in (
    'ansari124463@gmail.com',
    'imanyounas52@gmail.com',
    'zeeshan06042003@gmail.com'
  )
);
