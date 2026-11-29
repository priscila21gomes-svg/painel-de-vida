-- Karaokê — tabela do ranking
-- Se você já rodou o schema.sql antes, rode só este arquivo no SQL Editor
-- (Project → SQL Editor → New query → colar → Run).

create table if not exists karaoke_pontuacoes (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  jogador text not null check (char_length(jogador) between 1 and 40),
  musica text not null,
  artista text,
  chave_musica text not null,
  video_id text,
  pontos int not null check (pontos between 0 and 100),
  ritmo int,
  afinacao int,
  estabilidade int,
  segundos_cantados int
);

create index if not exists karaoke_musica_pontos_idx on karaoke_pontuacoes (chave_musica, pontos desc);
create index if not exists karaoke_pontos_idx on karaoke_pontuacoes (pontos desc);

alter table karaoke_pontuacoes enable row level security;

-- Qualquer um com a chave anon pode ver o ranking e registrar uma nota,
-- mas ninguém consegue editar ou apagar notas pelo app.
drop policy if exists "leitura publica karaoke" on karaoke_pontuacoes;
create policy "leitura publica karaoke" on karaoke_pontuacoes for select using (true);
drop policy if exists "registro publico karaoke" on karaoke_pontuacoes;
create policy "registro publico karaoke" on karaoke_pontuacoes for insert with check (true);
