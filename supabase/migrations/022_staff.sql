begin;
create or replace function public.staff_directory() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.team_members where user_id=auth.uid() and role='admin') then raise exception 'Apenas administração'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'role',m.role,'self',u.id=auth.uid()) order by u.email),'[]') from auth.users u left join public.team_members m on m.user_id=u.id where u.email is not null and u.deleted_at is null);
end $$;
create or replace function public.staff_change(p_user uuid,p_before text,p_role text) returns void language plpgsql security definer set search_path='' as $$
declare old_role text;
begin
 if not exists(select from public.team_members where user_id=auth.uid() and role='admin') then raise exception 'Apenas administração'; end if;
 lock table public.team_members in share row exclusive mode;
 if p_user=auth.uid() or not exists(select from public.team_members where user_id=auth.uid() and role='admin') then raise exception 'Alteração proibida'; end if;
 select role into old_role from public.team_members where user_id=p_user;
 if old_role is distinct from p_before or old_role is not distinct from p_role then raise exception 'Atualize a lista e confira o perfil'; end if;
 if p_role is null then
  delete from public.team_members where user_id=p_user;
 else
  if p_role not in ('admin','entrada','caixa','cozinha','alimentos','cartelas') or not exists(select from auth.users where id=p_user and email_confirmed_at is not null and deleted_at is null) then raise exception 'Confira o perfil e a confirmação do e-mail'; end if;
  insert into public.team_members(user_id,role) values(p_user,p_role) on conflict(user_id) do update set role=excluded.role;
 end if;
 insert into public.audit_log(actor,action,details) values(auth.uid(),'staff_change',jsonb_build_object('user_id',p_user,'before',old_role,'after',p_role));
end $$;
revoke all on function public.staff_directory(),public.staff_change(uuid,text,text) from public,anon;
grant execute on function public.staff_directory(),public.staff_change(uuid,text,text) to authenticated;
commit;
