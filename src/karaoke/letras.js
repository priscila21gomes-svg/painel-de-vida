// Letras sincronizadas via LRCLIB (https://lrclib.net), API pública e gratuita.

const API = "https://lrclib.net/api";

export async function buscarLetras(termo) {
  const res = await fetch(`${API}/search?q=${encodeURIComponent(termo)}`);
  if (!res.ok) throw new Error(`LRCLIB respondeu ${res.status}`);
  const lista = await res.json();
  return lista
    .filter((r) => !r.instrumental && (r.syncedLyrics || r.plainLyrics))
    // letras sincronizadas primeiro
    .sort((a, b) => Number(!!b.syncedLyrics) - Number(!!a.syncedLyrics))
    .slice(0, 12)
    .map((r) => ({
      id: `lrclib:${r.id}`,
      musica: r.trackName,
      artista: r.artistName,
      album: r.albumName,
      duracao: r.duration,
      lrc: r.syncedLyrics || null,
      texto: r.plainLyrics || null,
    }));
}

// Converte texto LRC ("[01:23.45] verso") em [{ inicio, fim, texto }].
// Aceita várias marcas de tempo na mesma linha e a tag [offset:±ms].
export function parseLRC(lrc) {
  if (!lrc) return [];
  let offset = 0;
  const linhas = [];
  for (const bruta of lrc.split(/\r?\n/)) {
    const off = bruta.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) {
      offset = Number(off[1]) / 1000;
      continue;
    }
    const marcas = [...bruta.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!marcas.length) continue;
    const texto = bruta.replace(/\[[^\]]*\]/g, "").trim();
    for (const m of marcas) {
      const seg = Number(m[1]) * 60 + Number(m[2].replace(":", "."));
      linhas.push({ inicio: seg - offset, texto });
    }
  }
  linhas.sort((a, b) => a.inicio - b.inicio);
  // fim de cada linha = início da próxima, limitado a 8s (evita "cantar" em solos longos)
  return linhas.map((l, i) => {
    const prox = linhas[i + 1];
    const fim = prox ? Math.min(prox.inicio, l.inicio + 8) : l.inicio + 6;
    return { ...l, fim };
  });
}

// Letra colada manualmente: se tiver marcas de tempo, vira LRC; senão, texto simples.
export function letraManual(texto) {
  const temMarcas = /\[\d{1,3}:\d{1,2}/.test(texto);
  return temMarcas ? { lrc: texto, texto: null } : { lrc: null, texto };
}

export function chaveMusica(artista, musica) {
  const norm = (s) =>
    (s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `${norm(artista)} - ${norm(musica)}`;
}
