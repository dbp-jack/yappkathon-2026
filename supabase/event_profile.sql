-- 모임에서 새로 뽑는 운세만 처리한다. 공개 여부와 모임 등록은 별도 동의 후 event API가 담당한다.
begin;
create or replace function public.santa_event_profile(
  p_code text, p_previous text, p_owner text, p_bucket text, p_card jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  own public.profiles%rowtype;
begin
  if p_owner is null or p_owner !~ '^[0-9a-f]{64}$' or p_bucket is null
    or p_bucket !~ '^[0-9a-f]{64}$' then raise exception 'invalid_request'; end if;
  if not exists(select from public.event_rooms where code=p_code and phase<>'ended')
    then raise exception 'no_room'; end if;
  -- 같은 기기에서 카드 선택 요청을 재시도하더라도 운세와 할당량은 한 번만 생성한다.
  perform pg_advisory_xact_lock(hashtextextended(p_owner,0));
  if p_previous is not null and p_previous<>p_owner
    and exists(select from public.profiles where session_hash=p_previous)
    then raise exception 'profile_changed'; end if;
  select * into own from public.profiles where session_hash=p_owner and not is_seed;
  if not found then
    if (p_card->'eligible') is distinct from 'true'::jsonb then raise exception 'age_required'; end if;
    -- 공용 Wi-Fi의 99명 및 여유분을 허용하되 IP별 및 모임별 10분 제한을 모두 적용한다.
    if not public.permit('new'||p_bucket,150) or not public.permit('gather:'||p_code,150)
      then raise exception 'rate_limited'; end if;
    insert into public.profiles(session_hash,nickname,animal,element,yin,tarot,eligible,age_qualified,ai_result)
      values(p_owner,p_card->>'nickname',(p_card->>'animal')::smallint,(p_card->>'element')::smallint,
        (p_card->>'yin')::boolean,(p_card->>'tarot')::smallint,true,true,p_card->'reading')
      returning * into own;
  end if;
  return jsonb_build_object('id',own.id,'nickname',own.nickname,'animal',own.animal,
    'element',own.element,'yin',own.yin,'tarot',own.tarot,'eligible',own.eligible,
    'is_seed',false,'is_shared',own.is_shared,'allow_signal',own.allow_signal,
    'ai_result',own.ai_result,'headline',own.ai_result->>'headline');
end $$;
revoke all on function public.santa_event_profile(text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.santa_event_profile(text,text,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
