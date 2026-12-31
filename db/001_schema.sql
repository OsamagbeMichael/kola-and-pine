-- One desk is one visitor's light table. The papers themselves are files; only what a visitor does is stored here.
create table desks (
  id uuid primary key default gen_random_uuid(),
  own jsonb,                               -- the visitor's own order and invoice, if they typed one
  created_at timestamptz not null default now()
);

-- How far a shipment has got: 0 = first papers, 1 = first corrected papers, and so on.
create table progress (
  desk_id uuid not null references desks on delete cascade,
  shipment text not null,
  round int not null default 0 check (round between 0 and 5),
  primary key (desk_id, shipment)
);

-- A number the visitor changed on a paper. The paper's own word is never overwritten.
create table changes (
  desk_id uuid not null references desks on delete cascade,
  paper text not null,
  word int not null,
  body text not null check (length(body) <= 20), -- empty for the second half of a number printed in two pieces
  primary key (desk_id, paper, word)
);

-- Tunde's answers to "is this the same food?". Asked once, remembered on every shipment.
create table name_book (
  desk_id uuid not null references desks on delete cascade,
  a text not null,
  b text not null,
  same boolean not null,
  primary key (desk_id, a, b),
  check (a < b)
);

-- Differences Tunde has decided to deal with alone.
create table set_aside (
  desk_id uuid not null references desks on delete cascade,
  shipment text not null,
  check_id text not null,
  primary key (desk_id, shipment, check_id)
);

-- One email per round. The pair is unique, so the same request can't go out twice.
create table emails (
  desk_id uuid not null references desks on delete cascade,
  shipment text not null,
  round int not null,
  body text not null check (length(body) between 1 and 3000),
  approved_at timestamptz not null default now(),
  primary key (desk_id, shipment, round)
);

-- Saved AI answers: the same question is asked once. The key is a fingerprint (hash) of the question.
create table ai_answers (
  key text primary key,
  answer jsonb not null,
  created_at timestamptz not null default now()
);

-- How many times we asked the AI each day, so a busy day can't use up the free limit.
create table ai_days (
  day date primary key,
  calls int not null
);
