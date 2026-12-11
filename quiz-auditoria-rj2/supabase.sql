-- Banco do Quiz de Auditoria de Processos (SOC-RJ02)
-- Rode no SQL Editor do Supabase. O público só consegue ENVIAR respostas;
-- ler e apagar exige o login e a senha do ADM, conferidos no servidor.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.quiz_auditoria_respostas (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  nome text not null check (char_length(nome) between 3 and 80),
  turno text not null check (turno in ('T1','T2','T3')),
  acertos int not null check (acertos between 0 and 50),
  total int not null check (total between 1 and 50),
  pct int not null check (pct between 0 and 100),
  erros jsonb not null default '[]'::jsonb check (jsonb_typeof(erros)='array' and pg_column_size(erros) < 8000)
);
alter table public.quiz_auditoria_respostas enable row level security;
revoke all on public.quiz_auditoria_respostas from anon, authenticated;
grant insert on public.quiz_auditoria_respostas to anon, authenticated;
create policy quiz_aud_enviar on public.quiz_auditoria_respostas for insert to anon, authenticated with check (true);

create table if not exists public.quiz_auditoria_admin (login text primary key, senha_hash text not null);
alter table public.quiz_auditoria_admin enable row level security;
revoke all on public.quiz_auditoria_admin from anon, authenticated;

create or replace function public.quiz_aud_ok(p_login text, p_senha text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.quiz_auditoria_admin a where a.login = p_login and a.senha_hash = extensions.crypt(p_senha, a.senha_hash));
$$;
revoke all on function public.quiz_aud_ok(text,text) from public, anon, authenticated;

create or replace function public.quiz_aud_listar(p_login text, p_senha text)
returns setof public.quiz_auditoria_respostas
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.quiz_aud_ok(p_login, p_senha) then raise exception 'acesso negado' using errcode = '28000'; end if;
  return query select * from public.quiz_auditoria_respostas order by criado_em desc;
end $$;

create or replace function public.quiz_aud_apagar(p_login text, p_senha text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.quiz_aud_ok(p_login, p_senha) then raise exception 'acesso negado' using errcode = '28000'; end if;
  delete from public.quiz_auditoria_respostas where id = p_id;
end $$;

revoke all on function public.quiz_aud_listar(text,text) from public;
revoke all on function public.quiz_aud_apagar(text,text,uuid) from public;
grant execute on function public.quiz_aud_listar(text,text) to anon, authenticated;
grant execute on function public.quiz_aud_apagar(text,text,uuid) to anon, authenticated;

-- Cadastrar ou trocar a senha do ADM (troque NOVA_SENHA antes de rodar):
-- insert into public.quiz_auditoria_admin(login, senha_hash)
--   values ('admin', extensions.crypt('NOVA_SENHA', extensions.gen_salt('bf')))
--   on conflict (login) do update set senha_hash = excluded.senha_hash;
