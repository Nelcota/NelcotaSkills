-- Who the person is, in the shape Better Auth reads.
create table "user" (
  id text primary key,
  name text not null,
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  two_factor_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table session (
  id text primary key,
  token text not null unique,
  user_id text not null references "user" (id) on delete cascade,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index session_owner on session (user_id);

create table account (
  id text primary key,
  account_id text not null,
  provider_id text not null,
  user_id text not null references "user" (id) on delete cascade,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);

create index account_owner on account (user_id);

create table verification (
  id text primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index verification_identifier on verification (identifier);

create table two_factor (
  id text primary key,
  user_id text not null references "user" (id) on delete cascade,
  secret text not null,
  backup_codes text not null,
  verified boolean not null default true,
  failed_verification_count integer not null default 0,
  locked_until timestamptz
);

create index two_factor_owner on two_factor (user_id);

-- What the site knows of the person besides how they get in.
create table customer (
  user_id text primary key references "user" (id) on delete cascade,
  name text,
  -- Already masked: the whole number goes only to who charges.
  document text,
  settings jsonb not null default '{}',
  opened_skills text[] not null default '{}',
  favorite_skills text[] not null default '{}',
  skills_updated_at timestamptz
);

create table photo (
  id text primary key,
  user_id text not null unique references "user" (id) on delete cascade,
  bytes bytea not null
);

-- The links of the e-mails. Only the hash is kept: who reads the table cannot open an account.
create table email_link (
  token_hash text primary key,
  purpose text not null check (purpose in ('confirm-account', 'sign-in', 'new-password', 'new-email')),
  email text not null,
  user_id text references "user" (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table rate_limit (
  key text primary key,
  count integer not null,
  resets_at timestamptz not null
);

create table subscription (
  user_id text primary key references "user" (id) on delete cascade,
  status text not null check (status in ('active', 'past-due', 'canceled', 'ended')),
  plan text not null check (plan in ('monthly', 'yearly')),
  price integer not null check (price > 0),
  started_on date not null,
  next_charge_on date not null,
  usable_until date not null,
  refund_until date,
  grace_until date,
  method text not null check (method in ('pix', 'card')),
  card_digits text,
  -- What the payment company gives in place of the card. The number is never kept.
  card_token text,
  next_plan text check (next_plan in ('monthly', 'yearly')),
  reminded_for date
);

create table purchase (
  id text primary key,
  user_id text references "user" (id) on delete set null,
  plan text not null check (plan in ('monthly', 'yearly')),
  name text not null,
  document text not null,
  email text not null,
  coupon_code text,
  discount integer not null default 0,
  total integer not null check (total >= 0),
  method text not null check (method in ('pix', 'card')),
  card_digits text,
  card_token text,
  status text not null default 'waiting' check (status in ('waiting', 'paid', 'refused', 'expired')),
  -- One charge of a renewal per day it was due, however many times the job runs.
  renews_on date,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (user_id, renews_on)
);

create index purchase_owner on purchase (user_id, created_at desc);

-- Each notice of the payment company counts once, even when it is sent again.
create table payment_notice (
  id text primary key,
  purchase_id text not null references purchase (id),
  received_at timestamptz not null default now()
);

create sequence receipt_number start 128;

create table receipt (
  id text primary key,
  -- The receipt outlives the account: the law asks the company to keep it.
  user_id text references "user" (id) on delete set null,
  purchase_id text not null unique references purchase (id),
  paid_on date not null,
  plan text not null,
  total integer not null,
  discount_code text,
  discount integer not null default 0,
  method text not null,
  card_digits text,
  refunded_on date,
  period_ends_on date not null,
  next_charge_on date,
  payer_name text not null,
  payer_document text not null,
  payer_email text not null
);

create index receipt_owner on receipt (user_id, paid_on desc);

-- What was paid never changes. Only a refund, and the account it belonged to.
create function keep_receipt() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'a receipt is never deleted';
  end if;

  if (to_jsonb(new) - array['refunded_on', 'next_charge_on', 'user_id'])
    is distinct from (to_jsonb(old) - array['refunded_on', 'next_charge_on', 'user_id']) then
    raise exception 'a receipt never changes';
  end if;

  return new;
end
$$;

create trigger receipt_stays before update or delete on receipt
  for each row execute function keep_receipt();

create table coupon (
  code text primary key,
  percent integer not null check (percent between 1 and 100),
  is_yearly_only boolean not null default false,
  expires_on date
);

create table device (
  id text primary key,
  user_id text not null references "user" (id) on delete cascade,
  name text not null,
  system text not null,
  kind text not null check (kind in ('laptop', 'desktop')),
  assistants text[] not null,
  is_connected boolean not null default true,
  token_hash text unique,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);

create index device_owner on device (user_id);

-- A computer that ran the command and waits for the person to say yes.
create table device_request (
  id text primary key,
  secret_hash text not null unique,
  code text not null unique,
  name text not null,
  system text not null,
  kind text not null check (kind in ('laptop', 'desktop')),
  assistants text[] not null,
  user_id text references "user" (id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'allowed', 'denied', 'done')),
  device_id text references device (id) on delete cascade,
  expires_at timestamptz not null
);

create index device_request_owner on device_request (user_id);

create sequence ticket_number start 417;

create table help_ticket (
  id text primary key,
  user_id text references "user" (id) on delete set null,
  topic text not null,
  message text not null,
  email text not null,
  answer_by date not null,
  created_at timestamptz not null default now()
);

-- The days whose charges, reminders and endings were already taken care of.
create table billing_day (
  day date primary key,
  done_at timestamptz not null default now()
);

-- Only on a developer's computer: messages that a real site would send, and how far ahead the
-- calendar was moved.
create table local_mail (
  id text primary key,
  sent_to text not null,
  kind text not null,
  subject text not null,
  html text not null,
  created_at timestamptz not null default now()
);

create table local_clock (
  id integer primary key default 1 check (id = 1),
  days_ahead integer not null default 0 check (days_ahead >= 0)
);

insert into local_clock default values;
