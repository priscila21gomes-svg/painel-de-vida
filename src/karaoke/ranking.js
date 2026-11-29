// Ranking do karaokê: Supabase (tabela karaoke_pontuacoes) quando configurado,
// senão fica salvo no localStorage deste navegador.

import { supabase } from "../supabaseClient.js";

const LOCAL_KEY = "painel-da-vida:karaoke:pontuacoes";
const TABELA = "karaoke_pontuacoes";

function lerLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

function gravarLocal(lista) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(lista.slice(-500)));
  } catch (e) {
    // armazenamento cheio/bloqueado
  }
}

export const rankingNaNuvem = !!supabase;

export async function salvarPontuacao(p) {
  const registro = { ...p, criado_em: new Date().toISOString() };
  if (supabase) {
    const { error } = await supabase.from(TABELA).insert(registro);
    if (!error) return { nuvem: true };
  }
  gravarLocal([...lerLocal(), { ...registro, id: `local-${Date.now()}` }]);
  return { nuvem: false };
}

async function listarTudo(filtroChave) {
  if (supabase) {
    let q = supabase.from(TABELA).select("*").order("pontos", { ascending: false }).limit(500);
    if (filtroChave) q = q.eq("chave_musica", filtroChave);
    const { data, error } = await q;
    if (!error && data) return data;
  }
  const local = lerLocal();
  return (filtroChave ? local.filter((r) => r.chave_musica === filtroChave) : local).sort((a, b) => b.pontos - a.pontos);
}

// mantém só a melhor nota de cada (jogador, música) — lista já vem ordenada por pontos
function melhorPorJogadorEMusica(lista) {
  const vistos = new Set();
  return lista.filter((r) => {
    const k = `${r.jogador.trim().toLowerCase()}|${r.chave_musica}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

export async function rankingDaMusica(chave, limite = 10) {
  return melhorPorJogadorEMusica(await listarTudo(chave)).slice(0, limite);
}

export async function rankingGeral(limite = 10) {
  return melhorPorJogadorEMusica(await listarTudo(null)).slice(0, limite);
}

// Cantores: média da melhor nota de cada um em cada música
export async function rankingCantores(limite = 10) {
  const porJogador = new Map();
  for (const r of melhorPorJogadorEMusica(await listarTudo(null))) {
    const id = r.jogador.trim().toLowerCase();
    if (!porJogador.has(id)) porJogador.set(id, { jogador: r.jogador.trim(), notas: [] });
    porJogador.get(id).notas.push(r.pontos);
  }
  return [...porJogador.values()]
    .map(({ jogador, notas }) => ({
      jogador,
      media: Math.round(notas.reduce((a, b) => a + b, 0) / notas.length),
      musicas: notas.length,
    }))
    .sort((a, b) => b.media - a.media || b.musicas - a.musicas)
    .slice(0, limite);
}
