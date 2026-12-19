-- schema.sql을 먼저 적용한 전용 Supabase 프로젝트에 추가한다.
begin;

alter table public.profiles add column if not exists inbox_key uuid not null default gen_random_uuid();
alter table public.signals drop constraint if exists signals_status_check;
alter table public.signals add constraint signals_status_check
  check (status in ('PENDING','ACCEPTED','DECLINED','CLOSED'));
alter table public.signals add column if not exists closed_at timestamptz;

-- 발신·수신 방향이 바뀌어도 한 사람이 활성 대화 두 개에 동시에 들어갈 수 없다.
create table if not exists public.chat_members (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  signal_id uuid not null references public.signals(id) on delete cascade
);
create index if not exists chat_members_signal on public.chat_members(signal_id);
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  signal_id uuid not null references public.signals(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists chat_messages_recent on public.chat_messages(signal_id,id desc);
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_members,public.chat_messages from public,anon,authenticated;
grant select,insert,delete on public.chat_members,public.chat_messages to service_role;
grant usage on sequence public.chat_messages_id_seq to service_role;

-- 구 버전의 자동 수락 호출은 무시한다. 예시 계정·과거 신호 원문은 삭제하지 않는다.
create or replace function public.accept_demo(sender uuid) returns void
language plpgsql set search_path = public as $$
begin return; end $$;

drop trigger if exists santa_signal_changed on public.signals;
-- 기존 실사용자 사이에 중복 수락이 있었다면 가장 최근의 유효한 조합부터 유지한다.
do $$
declare s record;
begin
  for s in
    select sig.id,sig.from_id,sig.to_id
    from public.signals sig
    join public.profiles a on a.id=sig.from_id and not a.is_seed
    join public.profiles b on b.id=sig.to_id and not b.is_seed
    where sig.status='ACCEPTED'
    order by sig.responded_at desc nulls last,sig.created_at desc,sig.id
  loop
    if exists(select 1 from public.chat_members where profile_id in(s.from_id,s.to_id) and signal_id<>s.id) then
      update public.signals set status='CLOSED',closed_at=now() where id=s.id;
    else
      insert into public.chat_members(profile_id,signal_id)
      values (s.from_id,s.id),(s.to_id,s.id) on conflict do nothing;
    end if;
  end loop;
  update public.signals sig set status='DECLINED',responded_at=now()
  where sig.status='PENDING' and exists(
    select 1 from public.chat_members where profile_id in(sig.from_id,sig.to_id)
  );
end $$;

-- 실시간 채널에는 갱신 신호만 보낸다. 대화 내용은 세션을 확인하는 API로만 읽는다.
create or replace function public.santa_refresh(first_id uuid,second_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare person record;
begin
  for person in
    select inbox_key from public.profiles where id in(first_id,second_id) and not is_seed
  loop
    perform realtime.send('{}'::jsonb,'refresh','santa:'||person.inbox_key::text,false);
  end loop;
end $$;

create or replace function public.santa_signal_changed() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.santa_refresh(old.from_id,old.to_id);
    return null;
  end if;
  if tg_op='UPDATE' and new.status=old.status then return null; end if;
  if new.status='ACCEPTED' then
    -- 구 버전의 직접 UPDATE도 자동 수락 및 다중 매칭을 만들 수 없게 한다.
    perform id from profiles where id in(new.from_id,new.to_id) order by id for update;
    if not exists(select 1 from profiles where id=new.to_id and is_shared and eligible and allow_signal and not is_seed)
      or not exists(select 1 from profiles where id=new.from_id and is_shared and eligible and not is_seed)
    then raise exception 'unavailable'; end if;
    insert into public.chat_members(profile_id,signal_id)
      values (least(new.from_id,new.to_id),new.id),(greatest(new.from_id,new.to_id),new.id);
    update signals set status='DECLINED',responded_at=now() where status='PENDING'
      and (from_id in(new.from_id,new.to_id) or to_id in(new.from_id,new.to_id));
  elsif tg_op='UPDATE' and old.status='ACCEPTED' then
    delete from public.chat_members where signal_id=new.id;
  end if;
  perform public.santa_refresh(new.from_id,new.to_id);
  return null;
end $$;
create trigger santa_signal_changed after insert or update of status or delete on public.signals
  for each row execute function public.santa_signal_changed();

create or replace function public.send_signal(sender uuid,recipient uuid) returns uuid
language plpgsql set search_path = public as $$
declare new_id uuid;
begin
  perform id from profiles where id in(sender,recipient) order by id for update;
  if sender=recipient
    or not exists(select 1 from profiles where id=sender and is_shared and eligible and not is_seed)
    or not exists(select 1 from profiles where id=recipient and is_shared and eligible and allow_signal and not is_seed)
  then raise exception 'unavailable'; end if;
  if exists(select 1 from chat_members where profile_id in(sender,recipient))
  then raise exception 'already_matched'; end if;
  if (select count(*) from signals where from_id=sender and created_at>=date_trunc('day',now(),'Asia/Seoul'))>=5
  then raise exception 'daily_limit'; end if;
  insert into signals(from_id,to_id) values(sender,recipient) returning id into new_id;
  return new_id;
end $$;

-- 신호 발송과 같은 순서로 두 프로필을 잠근 뒤, 수락과 나머지 거절을 한 번에 처리한다.
create or replace function public.respond_signal(actor uuid,request_id uuid,approved boolean) returns boolean
language plpgsql set search_path = public as $$
declare sender uuid;
begin
  select from_id into sender from signals where id=request_id and to_id=actor and status='PENDING';
  if not found then return false; end if;
  perform id from profiles where id in(sender,actor) order by id for update;
  if approved then
    if exists(select 1 from chat_members where profile_id in(sender,actor))
      or not exists(select 1 from profiles where id=actor and is_shared and eligible and allow_signal and not is_seed)
      or not exists(select 1 from profiles where id=sender and is_shared and eligible and not is_seed)
    then return false; end if;
    perform id from signals where status='PENDING'
      and (from_id in(sender,actor) or to_id in(sender,actor)) order by id for update;
  end if;
  update signals set status=case when approved then 'ACCEPTED' else 'DECLINED' end,responded_at=now()
    where id=request_id and to_id=actor and status='PENDING';
  if not found then return false; end if;
  return true;
end $$;

-- 읽기와 보내기, 나가기는 같은 행을 잠가 종료되었거나 다른 사람의 방에 접근할 수 없도록 한다.
create or replace function public.room_messages(actor uuid,room uuid,content text) returns jsonb
language plpgsql set search_path = public as $$
declare s signals%rowtype;
begin
  select * into s from signals where id=room and status='ACCEPTED' and actor in(from_id,to_id) for update;
  if not found or not exists(select 1 from chat_members where profile_id=actor and signal_id=room)
    then return null; end if;
  if content is not null then
    insert into chat_messages(signal_id,sender_id,body) values(room,actor,content);
    perform public.santa_refresh(s.from_id,s.to_id);
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id::text,'mine',m.sender_id=actor,'body',m.body,'created_at',m.created_at
    ) order by m.id),'[]'::jsonb)
    from (select id,sender_id,body,created_at from chat_messages
      where signal_id=room order by id desc limit 100) m
  );
end $$;

create or replace view public.santa_inbox with (security_invoker=true) as
  select s.id,s.from_id,s.to_id,s.status,s.created_at,m.body as last_message,
    coalesce(m.created_at,s.closed_at,s.responded_at,s.created_at) as last_at
  from public.signals s left join lateral (
    select body,created_at from public.chat_messages
    where signal_id=s.id and s.status='ACCEPTED' order by id desc limit 1
  ) m on true;
create or replace view public.santa_feed with (security_invoker=true) as
  select p.id,p.nickname,p.animal,p.element,p.yin,p.tarot,p.is_seed,p.is_shared,p.allow_signal,p.ai_result,p.created_at
  from public.profiles p where p.is_shared and p.eligible and not p.is_seed
  and not exists(select 1 from public.chat_members where profile_id=p.id);
revoke all on public.santa_inbox,public.santa_feed from public,anon,authenticated;
grant select on public.santa_inbox,public.santa_feed to service_role;

revoke execute on function public.accept_demo(uuid),public.send_signal(uuid,uuid),
  public.santa_refresh(uuid,uuid),public.santa_signal_changed(),
  public.respond_signal(uuid,uuid,boolean),public.room_messages(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.accept_demo(uuid),public.send_signal(uuid,uuid),
  public.santa_refresh(uuid,uuid),public.respond_signal(uuid,uuid,boolean),
  public.room_messages(uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
