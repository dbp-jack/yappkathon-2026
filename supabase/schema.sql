create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  session_hash text unique, nickname varchar(10) not null,
  animal smallint not null check (animal between 0 and 11),
  element smallint not null check (element between 0 and 4),
  yin boolean not null, tarot smallint not null check (tarot between 0 and 6),
  eligible boolean not null default false, is_shared boolean not null default false,
  allow_signal boolean not null default false, is_seed boolean not null default false,
  ai_result jsonb, created_at timestamptz not null default now(),
  check (not allow_signal or is_shared), check (not is_shared or eligible)
);
create table public.signals (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles on delete cascade,
  to_id uuid not null references public.profiles on delete cascade,
  status text not null default 'PENDING' check(status in ('PENDING','ACCEPTED','DECLINED')),
  created_at timestamptz not null default now(),responded_at timestamptz,
  couple_course jsonb, check (from_id<>to_id)
);
create unique index one_pair on signals(least(from_id,to_id),greatest(from_id,to_id));
create index on signals(to_id,status);
create index on signals(from_id,created_at);
create index on profiles(created_at desc) where is_shared;
create table public.readings (
  from_id uuid references profiles on delete cascade, to_id uuid references profiles on delete cascade,
  result jsonb not null, primary key(from_id,to_id)
);
create table public.throttle (
  bucket text primary key, n int not null, expires_at timestamptz not null
);
alter table profiles enable row level security;
alter table signals enable row level security;
alter table readings enable row level security;
alter table throttle enable row level security;
revoke all on profiles,signals,readings,throttle from anon,authenticated;
grant all on profiles,signals,readings,throttle to service_role;

create function public.permit(k text,cap int) returns boolean language plpgsql set search_path=public as $$
declare total int;
begin
 delete from throttle where expires_at<now();
 insert into throttle values(k,1,now()+interval '10 minutes')
 on conflict(bucket) do update set n=throttle.n+1 returning n into total;
 return total<=cap;
end $$;

create function public.send_signal(sender uuid,recipient uuid) returns uuid language plpgsql set search_path=public as $$
declare new_id uuid;
begin
 perform id from profiles where id in(sender,recipient) order by id for update;
 if sender=recipient or not exists(select from profiles where id=sender and is_shared and eligible and not is_seed)
 or not exists(select from profiles where id=recipient and allow_signal and is_shared and eligible)
 then raise exception 'unavailable'; end if;
 if (select count(*) from signals where from_id=sender and created_at>=date_trunc('day',now(),'Asia/Seoul'))>=5
 then raise exception 'daily_limit'; end if;
 insert into signals(from_id,to_id) values(sender,recipient) returning id into new_id;
 return new_id;
end $$;

create function public.accept_demo(sender uuid) returns void language sql set search_path=public as $$
 update signals s set status='ACCEPTED',responded_at=now() from profiles p
 where s.from_id=sender and s.to_id=p.id and p.is_seed and s.status='PENDING'
 and s.created_at <= now()-interval '5 seconds';
$$;
revoke execute on function permit(text,int), send_signal(uuid,uuid),accept_demo(uuid) from public,anon,authenticated;
grant execute on function permit(text,int), send_signal(uuid,uuid),accept_demo(uuid) to service_role;

insert into profiles(id,nickname,animal,element,yin,tarot,is_seed,eligible,is_shared,allow_signal)
select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
(array['눈오는밤','밤산책','귤한조각','메리베리','소복소복','하얀파도','밤하늘','노을빵','캐럴수집가','봄편지','달빛유자','첫눈소원'])[i],
 i-1,(i-1)%5,i%2=0,(i+2)%7,true,true,true,true
from generate_series(1,12) i on conflict(id) do nothing;
