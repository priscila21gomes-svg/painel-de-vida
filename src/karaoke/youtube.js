// Player oficial do YouTube (IFrame API).

export function extrairVideoId(entrada) {
  const s = (entrada || "").trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const url = new URL(s);
    if (url.hostname.includes("youtu.be")) return url.pathname.slice(1, 12) || null;
    if (url.searchParams.get("v")) return url.searchParams.get("v").slice(0, 11);
    const m = url.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/);
    if (m) return m[2];
  } catch (e) {
    // não é URL
  }
  return null;
}

let carregando = null;
export function carregarApiYouTube() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (carregando) return carregando;
  carregando = new Promise((resolve, reject) => {
    const anterior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (anterior) anterior();
      resolve(window.YT);
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.onerror = () => {
      carregando = null;
      reject(new Error("Não foi possível carregar o player do YouTube."));
    };
    document.head.appendChild(tag);
  });
  return carregando;
}

export function urlBuscaKaraoke(artista, musica) {
  const q = `${artista || ""} ${musica || ""} karaoke`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

export const ERROS_YT = {
  2: "Link de vídeo inválido.",
  5: "O navegador não conseguiu tocar esse vídeo.",
  100: "Vídeo não encontrado (removido ou privado).",
  101: "O dono desse vídeo não permite tocá-lo fora do YouTube. Escolha outro vídeo.",
  150: "O dono desse vídeo não permite tocá-lo fora do YouTube. Escolha outro vídeo.",
};
