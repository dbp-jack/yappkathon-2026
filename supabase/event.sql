-- 현장 행사 전용. 개인 운세 서비스 테이블과 세션을 공유하지 않는다.
begin;

create table if not exists public.event_rooms (
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  host_hash text not null,
  topic uuid not null default gen_random_uuid(),
  phase text not null default 'lobby' check (phase in ('lobby','matching','game','result','ended')),
  round_no smallint not null default 0 check (round_no between 0 and 5),
  created_at timestamptz not null default now()
);
-- 기존 방은 단계·투표·짝을 보존한다. 처음 이관할 때만 진행 중인 단계에 시간을 준다.
alter table public.event_rooms
  add column if not exists backup_hash text,
  add column if not exists deadline timestamptz,
  add column if not exists fallback_at timestamptz;
update public.event_rooms set fallback_at=clock_timestamp()+interval '30 seconds'
  where phase='matching' and fallback_at is null;
update public.event_rooms set deadline=clock_timestamp()+interval '20 seconds'
  where phase='game' and deadline is null;
create table if not exists public.event_members (
  code text not null references public.event_rooms on delete cascade,
  id uuid not null default gen_random_uuid(),
  session_hash text not null,
  nickname varchar(10) not null,
  animal smallint not null check (animal between 0 and 11),
  element smallint not null check (element between 0 and 4),
  yin boolean not null,
  tarot smallint not null check (tarot between 0 and 6),
  joined_at timestamptz not null default now(),
  primary key(code,id), unique(code,session_hash)
);
create unique index if not exists event_names on public.event_members(code,lower(nickname));

create table if not exists public.event_invites (
  code text not null, sender uuid not null, recipient uuid not null,
  primary key(code,sender,recipient),
  foreign key(code,sender) references public.event_members on delete cascade,
  foreign key(code,recipient) references public.event_members on delete cascade,
  check (sender<>recipient)
);
create unique index if not exists event_invite_pair
  on public.event_invites(code,least(sender,recipient),greatest(sender,recipient));

create table if not exists public.event_matches (
  code text not null, id uuid not null default gen_random_uuid(),
  a uuid not null, b uuid not null, closed_at timestamptz,
  primary key(code,id),
  foreign key(code,a) references public.event_members on delete cascade,
  foreign key(code,b) references public.event_members on delete cascade,
  check (a<>b)
);
create table if not exists public.event_votes (
  code text not null, member_id uuid not null,
  round_no smallint not null check (round_no between 1 and 5),
  choice smallint not null check (choice in (0,1)),
  primary key(code,round_no,member_id),
  foreign key(code,member_id) references public.event_members on delete cascade
);
create table if not exists public.event_messages (
  code text not null, match_id uuid not null,
  id bigint generated always as identity primary key,
  sender uuid not null, body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  foreign key(code,match_id) references public.event_matches on delete cascade,
  foreign key(code,sender) references public.event_members on delete cascade
);
create index if not exists event_recent on public.event_messages(code,match_id,id desc);

alter table public.event_rooms enable row level security;
alter table public.event_members enable row level security;
alter table public.event_invites enable row level security;
alter table public.event_matches enable row level security;
alter table public.event_votes enable row level security;
alter table public.event_messages enable row level security;
revoke all on public.event_rooms, public.event_members, public.event_invites, public.event_matches,
  public.event_votes, public.event_messages from public,anon,authenticated;
grant all on public.event_rooms, public.event_members, public.event_invites, public.event_matches,
  public.event_votes, public.event_messages to service_role;
grant usage on sequence public.event_messages_id_seq to service_role;

-- 세션 식별자, 권한 정보는 화면용 카드에 포함하지 않는다.
create or replace view public.event_cards with (security_invoker=true) as
  select code,id,joined_at,jsonb_build_object('id',id,'nickname',nickname,'animal',animal,
    'element',element,'yin',yin,'tarot',tarot) as card from public.event_members;
revoke all on public.event_cards from public,anon,authenticated;
grant select on public.event_cards to service_role;

-- 주최자 전환, 매칭, 단계 변경은 배타 잠금으로 처리한다.
-- 같은 라운드의 투표끼리는 동시에 처리하고 중복은 기본키로 차단한다.
create or replace function public.event_action(
  p_code text, p_action text, p_host text, p_session text, p_data jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.event_rooms%rowtype;
  link public.event_matches%rowtype;
  is_host boolean := p_action in ('host','matching','game','reveal','next','end','backup','restore');
  writing boolean := p_action not in ('host','state','summary','chat');
  -- 기존 앱은 투표 결과로도 전체 상태를 기대하므로 명시한 요청에만 요약 응답을 준다.
  partial_state boolean := p_action='summary' or (p_action='vote' and p_data @> '{"summary":true}');
  actor uuid;
  peer uuid;
  target_id uuid := (p_data->>'target')::uuid;
  match_id_arg uuid := (p_data->>'matchId')::uuid;
  n integer;
  paired integer;
  vote_a integer;
  vote_b integer;
  payload jsonb;
  participant jsonb;
begin
  if writing and p_action<>'vote' then
    select * into r from public.event_rooms where code=p_code for update;
  else
    select * into r from public.event_rooms where code=p_code for share;
  end if;
  if r.code is null then raise exception 'no_room'; end if;
  if is_host and p_action<>'restore' and p_host is distinct from r.host_hash
    then raise exception 'host_only'; end if;
  if writing and r.phase='ended' then raise exception 'ended'; end if;

  -- 토큰 원문은 API 경계 밖으로 보내지 않는다. 복구와 동시에 이전 권한과 백업을 폐기한다.
  if p_action='backup' then
    if coalesce(p_data->>'backup_hash','') !~ '^[0-9a-f]{64}$' then raise exception 'invalid_backup'; end if;
    update public.event_rooms set backup_hash=p_data->>'backup_hash' where code=p_code;
    return jsonb_build_object('code',p_code);
  elsif p_action='restore' then
    if r.backup_hash is null or (p_data->>'backup_hash') is distinct from r.backup_hash
      or coalesce(p_data->>'host_hash','') !~ '^[0-9a-f]{64}$' then raise exception 'invalid_backup'; end if;
    update public.event_rooms set host_hash=p_data->>'host_hash',backup_hash=null where code=p_code;
    return jsonb_build_object('code',p_code,'topic','event:'||r.topic::text);
  end if;

  if is_host and writing then
    if p_action in ('game','reveal','next') and p_data ? 'round' and (p_data->>'round')::int is distinct from r.round_no
      then raise exception 'stale_round'; end if;
    if p_action='matching' and r.phase='lobby' then
      if (select count(*) from public.event_members where code=p_code)<2
        then raise exception 'need_people'; end if;
      r.phase:='matching';
    elsif p_action='game' and r.phase='matching' then
      if not exists(select 1 from public.event_matches where code=p_code and closed_at is null)
        and (r.fallback_at is null or clock_timestamp()<r.fallback_at
          or (p_data->'unpaired') is distinct from 'true'::jsonb or (p_data->>'round')::int is distinct from 0)
        then raise exception 'need_pair'; end if;
      r.phase:='game'; r.round_no:=1;
    elsif p_action='reveal' and r.phase='game' then
      if (p_data->'early') is distinct from 'true'::jsonb and clock_timestamp()<r.deadline
        and (select count(*) from public.event_votes where code=p_code and round_no=r.round_no)
          < (select count(*) from public.event_members where code=p_code)
        then raise exception 'wait_for_votes'; end if;
      r.phase:='result';
    elsif p_action='next' and r.phase='result' and r.round_no<5 then
      r.phase:='game'; r.round_no:=r.round_no+1;
    elsif p_action='end' then
      r.phase:='ended';
    else raise exception 'wrong_phase'; end if;
    r.fallback_at:=case when r.phase='matching' then clock_timestamp()+interval '30 seconds' end;
    r.deadline:=case when r.phase='game' then clock_timestamp()+interval '20 seconds' end;
    update public.event_rooms set phase=r.phase,round_no=r.round_no,
      deadline=r.deadline,fallback_at=r.fallback_at,
      backup_hash=case when r.phase='ended' then null else r.backup_hash end
      where code=p_code;
  elsif not is_host then
    select id into actor from public.event_members where code=p_code and session_hash=p_session;
    if p_action='join' and actor is null then
      if p_session is null then raise exception 'join_first'; end if;
      if exists(select 1 from public.event_members where code=p_code and lower(nickname)=lower(p_data->>'nickname'))
        then raise exception 'name_taken'; end if;
      insert into public.event_members(code,session_hash,nickname,animal,element,yin,tarot)
        values(p_code,p_session,p_data->>'nickname',(p_data->>'animal')::smallint,
          (p_data->>'element')::smallint,(p_data->>'yin')::boolean,(p_data->>'tarot')::smallint)
        returning id into actor;
    elsif p_action not in ('state','summary') and actor is null then raise exception 'join_first'; end if;

    if p_action in ('invite','accept','decline','cancel') then
      if r.phase='lobby' then raise exception 'wrong_phase'; end if;
      if target_id=actor or not exists(select 1 from public.event_members where code=p_code and id=target_id)
        then raise exception 'no_target'; end if;
      if exists(select 1 from public.event_matches where code=p_code and closed_at is null
        and (a in(actor,target_id) or b in(actor,target_id))) then raise exception 'taken'; end if;
      if p_action='invite' then
        insert into public.event_invites(code,sender,recipient) values(p_code,actor,target_id)
          on conflict do nothing;
        if not found then raise exception 'duplicate_invite'; end if;
      elsif p_action='cancel' then
        delete from public.event_invites where code=p_code and sender=actor and recipient=target_id;
        if not found then raise exception 'no_invite'; end if;
      else
        delete from public.event_invites where code=p_code and sender=target_id and recipient=actor;
        if not found then raise exception 'no_invite'; end if;
        if p_action='accept' then
          insert into public.event_matches(code,a,b) values(p_code,target_id,actor);
          delete from public.event_invites where code=p_code
            and (sender in(actor,target_id) or recipient in(actor,target_id));
        end if;
      end if;
    elsif p_action='vote' then
      if r.phase<>'game' or (p_data->>'round')::int is distinct from r.round_no
        then raise exception 'stale_round'; end if;
      if r.deadline is null or clock_timestamp()>=r.deadline then raise exception 'time_up'; end if;
      insert into public.event_votes(code,member_id,round_no,choice)
        values(p_code,actor,r.round_no,(p_data->>'choice')::smallint) on conflict do nothing;
      if not found then raise exception 'already_voted'; end if;
    elsif p_action in ('leave','chat','message') then
      if r.phase='ended' or not exists(select 1 from public.event_matches
        where code=p_code and id=match_id_arg and closed_at is null and actor in(a,b))
        then raise exception 'no_chat'; end if;
      if p_action='leave' then
        update public.event_matches set closed_at=now() where code=p_code and id=match_id_arg;
      elsif p_action='message' then
        if (select count(*) from public.event_messages where code=p_code and match_id=match_id_arg
          and sender=actor and created_at>now()-interval '10 seconds')>=15
          then raise exception 'too_fast'; end if;
        insert into public.event_messages(code,match_id,sender,body)
          values(p_code,match_id_arg,actor,p_data->>'body');
      end if;
    elsif p_action not in ('state','summary','join') then raise exception 'wrong_phase'; end if;
  end if;

  -- 실시간 갱신 신호는 커밋 성공 후 API에서 한 번만 전송한다.
  if p_action in ('chat','message') then
    return jsonb_build_object('topic','event-chat:'||match_id_arg::text,'messages',(
      select coalesce(jsonb_agg(jsonb_build_object('id',m.id::text,'mine',m.sender=actor,
        'body',m.body,'created_at',m.created_at) order by m.id),'[]'::jsonb)
      from (select id,sender,body,created_at from public.event_messages
        where code=p_code and match_id=match_id_arg order by id desc limit 100) m
    ));
  end if;

  select count(*) into n from public.event_members where code=p_code;
  select count(*) into paired from public.event_matches where code=p_code and closed_at is null;
  select count(*) filter(where choice=0),count(*) filter(where choice=1) into vote_a,vote_b
    from public.event_votes where code=p_code and round_no=r.round_no;
  payload:=jsonb_build_object('code',p_code,'phase',r.phase,'round',r.round_no,
    'count',n,'pairs',paired,'votes',vote_a+vote_b,
    'serverNow',floor(extract(epoch from clock_timestamp())*1000)::bigint,
    'deadline',floor(extract(epoch from r.deadline)*1000)::bigint,
    'fallbackAt',floor(extract(epoch from r.fallback_at)*1000)::bigint);
  if r.phase='result' then payload:=payload||jsonb_build_object('totals',jsonb_build_array(vote_a,vote_b)); end if;
  if partial_state then payload:=payload||jsonb_build_object('partial',true); end if;
  if not is_host and actor is null then return payload; end if;
  payload:=payload||jsonb_build_object('topic','event:'||r.topic::text);
  if is_host then return payload||jsonb_build_object('host',true); end if;

  participant:='{}'::jsonb;
  if r.phase in ('game','result') then
    participant:=jsonb_build_object('vote',(
      select choice from public.event_votes where code=p_code and round_no=r.round_no and member_id=actor
    ));
    if r.phase='result' then
      participant:=participant||jsonb_build_object('partnerVote',(
        select v.choice from public.event_matches m join public.event_votes v
          on v.code=m.code and v.round_no=r.round_no and v.member_id=case when m.a=actor then m.b else m.a end
        where m.code=p_code and actor in(m.a,m.b) and m.closed_at is null
      ));
    end if;
  end if;
  if partial_state then return payload||jsonb_build_object('member',jsonb_strip_nulls(participant)); end if;

  participant:=participant||jsonb_build_object(
    'me',(select card from public.event_cards where code=p_code and id=actor),
    'people','[]'::jsonb,'incoming','[]'::jsonb,'sent','[]'::jsonb);
  if r.phase not in ('lobby','ended') then
    participant:=participant||jsonb_build_object(
      'incoming',(select coalesce(jsonb_agg(sender),'[]'::jsonb) from public.event_invites where code=p_code and recipient=actor),
      'sent',(select coalesce(jsonb_agg(recipient),'[]'::jsonb) from public.event_invites where code=p_code and sender=actor)
    );
    select * into link from public.event_matches where code=p_code and actor in(a,b) and closed_at is null;
    if found then
      peer:=case when actor=link.a then link.b else link.a end;
      participant:=participant||jsonb_build_object('match',jsonb_build_object(
        'id',link.id,'first',actor=link.a,'other',(select card from public.event_cards where code=p_code and id=peer)
      ));
    else
      participant:=participant||jsonb_build_object('people',(
        select coalesce(jsonb_agg(c.card order by c.joined_at,c.id),'[]'::jsonb)
        from public.event_cards c where c.code=p_code and c.id<>actor
        and not exists(select 1 from public.event_matches m where m.code=p_code
          and m.closed_at is null and c.id in(m.a,m.b))
      ));
    end if;
  end if;
  return payload||jsonb_build_object('member',jsonb_strip_nulls(participant));
end $$;
revoke execute on function public.event_action(text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.event_action(text,text,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
