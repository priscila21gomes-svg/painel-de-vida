import { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic, Search, Play, Trophy, Crown, Music, ExternalLink, Loader2, RotateCcw,
  Headphones, Minus, Plus, Square, ChevronLeft, ClipboardPaste, Cloud, HardDrive,
} from "lucide-react";
import { buscarLetras, parseLRC, letraManual, chaveMusica } from "./letras.js";
import { extrairVideoId, carregarApiYouTube, urlBuscaKaraoke, ERROS_YT } from "./youtube.js";
import { detectarFrequencia, rms, freqParaMidi, nomeDaNota } from "./pitch.js";
import { Pontuador, classificacao, feedbackLinha } from "./pontuacao.js";
import { salvarPontuacao, rankingDaMusica, rankingGeral, rankingCantores, rankingNaNuvem } from "./ranking.js";

// mesma paleta do painel
const C = {
  ink: "#2E2A24", inkSoft: "#6B6255", cream: "#FBF6EE", paper: "#FFFFFF", line: "#EAE1D2",
  coral: "#E4694F", sage: "#7E9680", ochre: "#D3A03D", slate: "#6C82A6", rose: "#C4728A",
  stage: "#1F1B2E", stageSoft: "#2C2640",
};
const COR = C.rose;

const RECENTES_KEY = "painel-da-vida:karaoke:recentes";
const JOGADOR_KEY = "painel-da-vida:karaoke:jogador";

function lerJSON(k, padrao) {
  try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch (e) { return padrao; }
}
function gravarJSON(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ }
}

function Card({ children, className = "", style }) {
  return (
    <div className={`rounded-2xl p-4 lg:p-5 ${className}`} style={{ background: C.paper, border: `1px solid ${C.line}`, ...style }}>
      {children}
    </div>
  );
}
function Titulo({ children, color }) {
  return <h3 className="text-sm font-semibold uppercase tracking-wide mb-3" style={{ color: color || C.inkSoft }}>{children}</h3>;
}
function Campo(props) {
  return (
    <input
      {...props}
      className={`text-sm rounded-lg px-3 py-2 outline-none w-full ${props.className || ""}`}
      style={{ border: `1px solid ${C.line}`, color: C.ink, background: C.paper }}
    />
  );
}
function Botao({ children, onClick, disabled, cor = COR, contorno, className = "", title }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-opacity ${disabled ? "opacity-40" : "hover:opacity-90"} ${className}`}
      style={contorno ? { border: `1px solid ${cor}`, color: cor, background: "transparent" } : { background: cor, color: "#fff" }}
    >
      {children}
    </button>
  );
}
function fmtTempo(s) {
  if (!Number.isFinite(s)) return "–";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

// ===================================================================
// Raiz
// ===================================================================

export default function Karaoke() {
  const [fase, setFase] = useState("escolher"); // escolher | cantar | resultado
  const [sessao, setSessao] = useState(null); // { musica, artista, chave, lrc, texto, videoId, offset }
  const [jogador, setJogador] = useState(() => lerJSON(JOGADOR_KEY, ""));
  const [resultado, setResultado] = useState(null);

  useEffect(() => gravarJSON(JOGADOR_KEY, jogador), [jogador]);

  const comecar = (s) => {
    setSessao(s);
    setResultado(null);
    setFase("cantar");
    // guarda nas recentes (com a letra, para cantar de novo sem buscar)
    const recentes = lerJSON(RECENTES_KEY, []).filter((r) => !(r.chave === s.chave && r.videoId === s.videoId));
    gravarJSON(RECENTES_KEY, [s, ...recentes].slice(0, 12));
  };

  const atualizarOffset = (offset) => {
    setSessao((s) => ({ ...s, offset }));
    const recentes = lerJSON(RECENTES_KEY, []);
    gravarJSON(RECENTES_KEY, recentes.map((r) => (r.chave === sessao.chave && r.videoId === sessao.videoId ? { ...r, offset } : r)));
  };

  return (
    <div>
      <div className="flex items-start gap-3 mb-5">
        <div className="flex items-center justify-center rounded-xl w-11 h-11 shrink-0" style={{ background: COR + "22", color: COR }}>
          <Mic size={22} />
        </div>
        <div>
          <h2 className="text-xl font-semibold" style={{ color: C.ink }}>Karaokê</h2>
          <p className="text-sm" style={{ color: C.inkSoft }}>Escolha a música, cante com o vídeo do YouTube e entre pro ranking.</p>
        </div>
      </div>

      {fase === "escolher" && <Escolher jogador={jogador} setJogador={setJogador} onComecar={comecar} />}
      {fase === "cantar" && sessao && (
        <Palco
          sessao={sessao}
          jogador={jogador}
          onOffset={atualizarOffset}
          onVoltar={() => setFase("escolher")}
          onFim={(r) => { setResultado(r); setFase("resultado"); }}
        />
      )}
      {fase === "resultado" && resultado && (
        <Resultado
          sessao={sessao}
          jogador={jogador}
          resultado={resultado}
          onDeNovo={() => { setResultado(null); setFase("cantar"); }}
          onOutra={() => setFase("escolher")}
        />
      )}
    </div>
  );
}

// ===================================================================
// 1) Escolher música + vídeo
// ===================================================================

function Escolher({ jogador, setJogador, onComecar }) {
  const [termo, setTermo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [erroBusca, setErroBusca] = useState("");
  const [resultados, setResultados] = useState(null);
  const [letra, setLetra] = useState(null); // música escolhida
  const [manual, setManual] = useState(false);
  const [manualDados, setManualDados] = useState({ musica: "", artista: "", texto: "" });
  const [link, setLink] = useState("");
  const recentes = lerJSON(RECENTES_KEY, []);

  const buscar = async () => {
    if (!termo.trim()) return;
    setBuscando(true);
    setErroBusca("");
    try {
      const r = await buscarLetras(termo.trim());
      setResultados(r);
    } catch (e) {
      setErroBusca("Não consegui buscar letras agora. Verifique a internet ou cole a letra manualmente.");
      setResultados(null);
    } finally {
      setBuscando(false);
    }
  };

  const usarManual = () => {
    const { musica, artista, texto } = manualDados;
    if (!musica.trim() || !texto.trim()) return;
    setLetra({ id: "manual", musica: musica.trim(), artista: artista.trim(), ...letraManual(texto) });
    setManual(false);
  };

  const videoId = extrairVideoId(link);
  const podeComecar = letra && videoId && jogador.trim();

  const comecar = () => {
    if (!podeComecar) return;
    onComecar({
      musica: letra.musica,
      artista: letra.artista,
      chave: chaveMusica(letra.artista, letra.musica),
      lrc: letra.lrc,
      texto: letra.texto,
      videoId,
      offset: 0,
    });
  };

  return (
    <div className="pv-bento">
      <div className="pv-bento-main">
        {/* passo 1 */}
        <Card>
          <Titulo color={COR}>1 · Escolha a música</Titulo>
          {letra ? (
            <div className="flex items-center justify-between gap-3 rounded-xl p-3" style={{ background: COR + "10" }}>
              <div className="min-w-0">
                <p className="font-semibold truncate" style={{ color: C.ink }}>{letra.musica}</p>
                <p className="text-xs truncate" style={{ color: C.inkSoft }}>
                  {letra.artista || "—"} · {letra.lrc ? "letra sincronizada ✓" : "letra sem tempo (pontuação de ritmo simplificada)"}
                </p>
              </div>
              <button onClick={() => setLetra(null)} className="text-xs underline shrink-0" style={{ color: C.inkSoft }}>trocar</button>
            </div>
          ) : manual ? (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <Campo placeholder="Nome da música" value={manualDados.musica} onChange={(e) => setManualDados({ ...manualDados, musica: e.target.value })} />
                <Campo placeholder="Artista" value={manualDados.artista} onChange={(e) => setManualDados({ ...manualDados, artista: e.target.value })} />
              </div>
              <textarea
                rows={7}
                placeholder={"Cole a letra aqui.\nSe tiver os tempos no formato LRC, melhor ainda:\n[00:12.50] Primeiro verso\n[00:16.20] Segundo verso"}
                value={manualDados.texto}
                onChange={(e) => setManualDados({ ...manualDados, texto: e.target.value })}
                className="text-sm rounded-lg px-3 py-2 outline-none w-full font-mono"
                style={{ border: `1px solid ${C.line}`, color: C.ink }}
              />
              <div className="flex gap-2">
                <Botao onClick={usarManual} disabled={!manualDados.musica.trim() || !manualDados.texto.trim()}>Usar essa letra</Botao>
                <Botao contorno cor={C.inkSoft} onClick={() => setManual(false)}>Cancelar</Botao>
              </div>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <Campo
                  placeholder="Ex.: Evidências Chitãozinho"
                  value={termo}
                  onChange={(e) => setTermo(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && buscar()}
                />
                <Botao onClick={buscar} disabled={buscando || !termo.trim()}>
                  {buscando ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Buscar
                </Botao>
              </div>
              {erroBusca && <p className="text-xs mt-2" style={{ color: C.coral }}>{erroBusca}</p>}
              {resultados && resultados.length === 0 && (
                <p className="text-xs mt-3" style={{ color: C.inkSoft }}>Nenhuma letra encontrada. Tente "música artista" ou cole a letra.</p>
              )}
              {resultados && resultados.length > 0 && (
                <div className="flex flex-col gap-1.5 mt-3 max-h-72 overflow-y-auto">
                  {resultados.map((r) => (
                    <button key={r.id} onClick={() => setLetra(r)} className="text-left rounded-xl px-3 py-2 flex items-center justify-between gap-2" style={{ background: C.cream }}>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate" style={{ color: C.ink }}>{r.musica}</span>
                        <span className="block text-xs truncate" style={{ color: C.inkSoft }}>{r.artista}{r.album ? ` · ${r.album}` : ""}</span>
                      </span>
                      <span className="text-[10px] shrink-0 rounded-full px-2 py-0.5" style={r.lrc ? { background: C.sage + "22", color: C.sage } : { background: C.line, color: C.inkSoft }}>
                        {r.lrc ? "sincronizada" : "sem tempo"} · {fmtTempo(r.duracao)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button onClick={() => setManual(true)} className="text-xs mt-3 inline-flex items-center gap-1" style={{ color: C.inkSoft }}>
                <ClipboardPaste size={12} /> ou colar a letra manualmente
              </button>
            </>
          )}
        </Card>

        {/* passo 2 */}
        <Card style={{ opacity: letra ? 1 : 0.55 }}>
          <Titulo color={COR}>2 · Escolha o vídeo do YouTube</Titulo>
          <p className="text-xs mb-3" style={{ color: C.inkSoft }}>
            Prefira uma <b>versão karaokê</b> (só o instrumental). Abra a busca, copie o link do vídeo e cole aqui.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <a
              href={urlBuscaKaraoke(letra?.artista, letra?.musica)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shrink-0"
              style={{ border: `1px solid ${C.coral}`, color: C.coral }}
            >
              <ExternalLink size={15} /> Buscar no YouTube
            </a>
            <Campo placeholder="Cole o link: https://www.youtube.com/watch?v=..." value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          {link && !videoId && <p className="text-xs mt-2" style={{ color: C.coral }}>Esse link não parece ser de um vídeo do YouTube.</p>}
          {videoId && (
            <div className="flex items-center gap-3 mt-3">
              <img src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} alt="" className="rounded-lg w-28 shrink-0" />
              <p className="text-xs" style={{ color: C.sage }}>Vídeo encontrado ✓</p>
            </div>
          )}
        </Card>

        {/* passo 3 */}
        <Card>
          <Titulo color={COR}>3 · Quem vai cantar?</Titulo>
          <div className="flex flex-col sm:flex-row gap-2">
            <Campo placeholder="Seu nome no ranking" maxLength={40} value={jogador} onChange={(e) => setJogador(e.target.value)} />
            <Botao onClick={comecar} disabled={!podeComecar} className="shrink-0">
              <Mic size={16} /> Ir para o palco
            </Botao>
          </div>
          <p className="text-xs mt-3 flex items-center gap-1.5" style={{ color: C.inkSoft }}>
            <Headphones size={13} /> Use fone de ouvido: sem ele o microfone escuta a música e a nota fica bagunçada.
          </p>
        </Card>

        {recentes.length > 0 && (
          <Card>
            <Titulo>Cantar de novo</Titulo>
            <div className="pv-projetos-grid">
              {recentes.slice(0, 8).map((r) => (
                <button
                  key={`${r.chave}|${r.videoId}`}
                  onClick={() => jogador.trim() ? onComecar(r) : alert("Escreva seu nome no passo 3 primeiro 🙂")}
                  className="text-left rounded-xl overflow-hidden"
                  style={{ background: C.cream }}
                >
                  <img src={`https://i.ytimg.com/vi/${r.videoId}/mqdefault.jpg`} alt="" className="w-full aspect-video object-cover" />
                  <div className="p-2">
                    <p className="text-xs font-semibold truncate" style={{ color: C.ink }}>{r.musica}</p>
                    <p className="text-[11px] truncate" style={{ color: C.inkSoft }}>{r.artista}</p>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="pv-bento-side">
        <PainelRanking />
        <Card>
          <Titulo>Como a nota é calculada</Titulo>
          <ul className="text-xs flex flex-col gap-2" style={{ color: C.inkSoft }}>
            <li><b style={{ color: C.ink }}>Ritmo (30%)</b>: cantar quando a letra aparece e respirar nos intervalos.</li>
            <li><b style={{ color: C.ink }}>Afinação (50%)</b>: suas notas caem em notas musicais certinhas, sem ficar "entre" duas notas.</li>
            <li><b style={{ color: C.ink }}>Estabilidade (20%)</b>: segurar a nota firme, sem tremer.</li>
          </ul>
          <p className="text-[11px] italic mt-3" style={{ color: C.inkSoft }}>
            O YouTube não libera o áudio do vídeo, então a nota não compara com o cantor original. É um "modo festa": premia quem canta afinado e no tempo.
          </p>
        </Card>
      </div>
    </div>
  );
}

// ===================================================================
// Ranking
// ===================================================================

function ListaRanking({ itens, destaque, renderValor, renderSub }) {
  if (!itens) return <div className="flex justify-center py-4"><Loader2 className="animate-spin" size={18} color={C.inkSoft} /></div>;
  if (itens.length === 0) return <p className="text-xs italic py-2" style={{ color: C.inkSoft }}>Ninguém cantou ainda. Seja a primeira pessoa!</p>;
  const medalhas = ["🥇", "🥈", "🥉"];
  return (
    <ol className="flex flex-col gap-1">
      {itens.map((r, i) => {
        const ehDestaque = destaque && destaque(r);
        return (
          <li key={r.id || `${r.jogador}-${i}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5" style={{ background: ehDestaque ? COR + "18" : i < 3 ? C.cream : "transparent" }}>
            <span className="w-6 text-center text-sm shrink-0" style={{ color: C.inkSoft }}>{medalhas[i] || `${i + 1}º`}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate" style={{ color: C.ink }}>{r.jogador}</span>
              {renderSub && <span className="block text-[11px] truncate" style={{ color: C.inkSoft }}>{renderSub(r)}</span>}
            </span>
            <span className="text-sm font-bold shrink-0" style={{ color: i === 0 ? C.ochre : C.ink }}>{renderValor(r)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function PainelRanking() {
  const [aba, setAba] = useState("geral");
  const [dados, setDados] = useState({ geral: null, cantores: null });

  useEffect(() => {
    let vivo = true;
    Promise.all([rankingGeral(10), rankingCantores(10)])
      .then(([geral, cantores]) => vivo && setDados({ geral, cantores }))
      .catch(() => vivo && setDados({ geral: [], cantores: [] }));
    return () => { vivo = false; };
  }, []);

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: C.ochre }}>
          <Trophy size={15} /> Ranking
        </h3>
        <span className="text-[10px] flex items-center gap-1" style={{ color: C.inkSoft }} title={rankingNaNuvem ? "Salvo no Supabase" : "Salvo só neste navegador"}>
          {rankingNaNuvem ? <Cloud size={11} /> : <HardDrive size={11} />} {rankingNaNuvem ? "nuvem" : "neste aparelho"}
        </span>
      </div>
      <div className="flex gap-1 mb-3 rounded-lg p-0.5" style={{ background: C.cream }}>
        {[["geral", "Melhores notas"], ["cantores", "Cantores"]].map(([id, label]) => (
          <button key={id} onClick={() => setAba(id)} className="flex-1 text-xs rounded-md py-1.5 font-medium" style={aba === id ? { background: C.paper, color: C.ink, boxShadow: "0 1px 2px rgba(0,0,0,.06)" } : { color: C.inkSoft }}>
            {label}
          </button>
        ))}
      </div>
      {aba === "geral" ? (
        <ListaRanking itens={dados.geral} renderValor={(r) => r.pontos} renderSub={(r) => `${r.musica}${r.artista ? ` · ${r.artista}` : ""}`} />
      ) : (
        <ListaRanking itens={dados.cantores} renderValor={(r) => r.media} renderSub={(r) => `média de ${r.musicas} música${r.musicas > 1 ? "s" : ""}`} />
      )}
    </Card>
  );
}

// ===================================================================
// 2) Palco — vídeo, letra, microfone e pontuação ao vivo
// ===================================================================

const INTERVALO_ANALISE_MS = 40;
const HISTORICO_TRILHA_S = 6;

function Palco({ sessao, jogador, onOffset, onVoltar, onFim }) {
  const linhas = useRef(parseLRC(sessao.lrc)).current;
  const sincronizada = linhas.length > 0;

  const caixaPlayer = useRef(null);
  const player = useRef(null);
  const tempoRef = useRef({ valor: 0, em: 0, tocando: false, duracao: 0 });
  const offsetRef = useRef(sessao.offset || 0);
  const pontuador = useRef(null);
  const audio = useRef(null); // { ctx, stream, analyser, buf }
  const pisoRuido = useRef(0.004);
  const trilha = useRef([]); // [{ t, midi }]
  const canvasRef = useRef(null);
  const terminou = useRef(false);
  const linhaAnterior = useRef(-1);

  const [pronto, setPronto] = useState(false);
  const [erroVideo, setErroVideo] = useState("");
  const [mic, setMic] = useState("desligado"); // desligado | pedindo | ligado | negado
  const [nivel, setNivel] = useState(0);
  const [estado, setEstado] = useState("parado"); // parado | tocando | pausado
  const [vivo, setVivo] = useState({ t: 0, nota: null, cents: 0, linha: -1 });
  const [feedback, setFeedback] = useState(null);
  const [offset, setOffsetState] = useState(sessao.offset || 0);

  const setOffset = (v) => {
    const r = Math.round(v * 10) / 10;
    offsetRef.current = r;
    setOffsetState(r);
    onOffset(r);
  };

  // ---------- player do YouTube ----------
  useEffect(() => {
    let destruido = false;
    pontuador.current = new Pontuador(linhas);
    terminou.current = false;
    carregarApiYouTube()
      .then((YT) => {
        if (destruido) return;
        const alvo = document.createElement("div");
        caixaPlayer.current.appendChild(alvo);
        player.current = new YT.Player(alvo, {
          videoId: sessao.videoId,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, controls: 1 },
          events: {
            onReady: () => !destruido && setPronto(true),
            onError: (e) => setErroVideo(ERROS_YT[e.data] || "Não foi possível tocar esse vídeo."),
            onStateChange: (e) => {
              const S = YT.PlayerState;
              const tr = tempoRef.current;
              tr.valor = player.current.getCurrentTime();
              tr.em = performance.now();
              tr.duracao = player.current.getDuration();
              tr.tocando = e.data === S.PLAYING;
              if (e.data === S.PLAYING) setEstado("tocando");
              else if (e.data === S.PAUSED) setEstado("pausado");
              else if (e.data === S.ENDED) finalizar();
            },
          },
        });
      })
      .catch((e) => setErroVideo(e.message));
    return () => {
      destruido = true;
      try { player.current && player.current.destroy(); } catch (e) { /* já removido */ }
      player.current = null;
      if (caixaPlayer.current) caixaPlayer.current.innerHTML = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao.videoId]);

  // desliga o microfone ao sair
  useEffect(() => () => {
    const a = audio.current;
    if (a) {
      a.stream.getTracks().forEach((t) => t.stop());
      a.ctx.close().catch(() => {});
    }
  }, []);

  // tempo atual do vídeo, interpolado entre as atualizações do player
  const tempoVideo = () => {
    const p = player.current;
    const tr = tempoRef.current;
    if (p && p.getCurrentTime) {
      const t = p.getCurrentTime();
      if (t !== tr.valor) { tr.valor = t; tr.em = performance.now(); }
    }
    if (!tr.tocando) return tr.valor;
    return tr.valor + Math.min(1, (performance.now() - tr.em) / 1000);
  };

  const finalizar = useCallback(() => {
    if (terminou.current) return;
    terminou.current = true;
    try { player.current && player.current.pauseVideo(); } catch (e) { /* ok */ }
    onFim(pontuador.current.resultado());
  }, [onFim]);

  // ---------- microfone ----------
  const ligarMic = async () => {
    setMic("pedindo");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audio.current = { ctx, stream, analyser, buf: new Float32Array(analyser.fftSize) };
      setMic("ligado");
    } catch (e) {
      setMic("negado");
    }
  };

  // ---------- laço de análise (25x por segundo) ----------
  useEffect(() => {
    if (mic !== "ligado") return;
    let ultimo = performance.now();
    let ultimoRender = 0;
    const id = setInterval(() => {
      const a = audio.current;
      if (!a) return;
      const agora = performance.now();
      const dt = (agora - ultimo) / 1000;
      ultimo = agora;

      a.analyser.getFloatTimeDomainData(a.buf);
      const r = rms(a.buf);
      // piso de ruído adaptativo: desce rápido, sobe devagar
      const piso = pisoRuido.current;
      pisoRuido.current = r < piso ? piso + (r - piso) * 0.2 : piso + (r - piso) * 0.003;
      const vozAtiva = r > Math.max(0.012, pisoRuido.current * 3);

      let midi = null;
      if (vozAtiva) {
        const f = detectarFrequencia(a.buf, a.ctx.sampleRate);
        if (f && f.clareza > 0.8) midi = freqParaMidi(f.freq);
      }

      const tv = tempoVideo();
      const tLetra = tv - offsetRef.current;
      const tocando = tempoRef.current.tocando && !terminou.current;
      if (tocando) pontuador.current.registrar(tLetra, dt, vozAtiva, midi);

      trilha.current.push({ t: agora, midi });
      const corte = agora - HISTORICO_TRILHA_S * 1000;
      while (trilha.current.length && trilha.current[0].t < corte) trilha.current.shift();

      if (agora - ultimoRender > 80) {
        ultimoRender = agora;
        const idx = sincronizada ? linhaAtual(linhas, tLetra) : -1;
        if (tocando && idx !== linhaAnterior.current) {
          const fb = feedbackLinha(pontuador.current.notaDaLinha(linhaAnterior.current));
          if (fb) setFeedback({ texto: fb, id: agora });
          linhaAnterior.current = idx;
        }
        setNivel(Math.min(1, r / 0.15));
        setVivo({
          t: tLetra,
          nota: midi,
          cents: midi == null ? 0 : Math.round((midi - Math.round(midi)) * 100),
          linha: idx,
        });
      }
    }, INTERVALO_ANALISE_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mic]);

  // some com o "Perfeito!" depois de um tempinho
  useEffect(() => {
    if (!feedback) return;
    const id = setTimeout(() => setFeedback(null), 1400);
    return () => clearTimeout(id);
  }, [feedback]);

  // ---------- trilha de afinação (canvas) ----------
  useEffect(() => {
    let raf;
    const desenhar = () => {
      raf = requestAnimationFrame(desenhar);
      const cv = canvasRef.current;
      if (!cv) return;
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      const g = cv.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);

      const pts = trilha.current;
      const notas = pts.filter((p) => p.midi != null).map((p) => p.midi);
      const centro = notas.length ? notas.slice().sort((a, b) => a - b)[Math.floor(notas.length / 2)] : 60;
      const faixa = 12; // ± semitons visíveis
      const y = (m) => h / 2 - ((m - centro) / faixa) * (h / 2);

      // linhas das notas
      for (let n = Math.ceil(centro - faixa); n <= centro + faixa; n++) {
        const yy = y(n);
        g.strokeStyle = n % 12 === 0 ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.06)";
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke();
      }

      const agora = performance.now();
      const x = (t) => w - ((agora - t) / (HISTORICO_TRILHA_S * 1000)) * w;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (a.midi == null || b.midi == null || Math.abs(a.midi - b.midi) > 2) continue;
        const desvio = Math.abs(b.midi - Math.round(b.midi));
        g.strokeStyle = desvio < 0.12 ? "#8FD19E" : desvio < 0.28 ? "#F0C35A" : "#F08A72";
        g.lineWidth = 4;
        g.lineCap = "round";
        g.beginPath(); g.moveTo(x(a.t), y(a.midi)); g.lineTo(x(b.t), y(b.midi)); g.stroke();
      }
    };
    desenhar();
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---------- controles ----------
  const comecarMusica = () => {
    // chamado direto no clique (navegadores exigem gesto do usuário para tocar com som)
    try { player.current.playVideo(); } catch (e) { /* player ainda carregando */ }
  };
  const sincronizarAgora = () => {
    // "o primeiro verso começou agora"
    const prox = linhas.find((l) => l.texto.trim());
    if (prox) setOffset(tempoVideo() - prox.inicio);
  };

  const parcial = pontuador.current ? pontuador.current.resultado().pontos : 0;
  const primeiroVerso = linhas.find((l) => l.texto.trim());
  const mostrarSync = sincronizada && primeiroVerso && vivo.t < primeiroVerso.inicio + 15;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <button onClick={onVoltar} className="text-sm inline-flex items-center gap-1" style={{ color: C.inkSoft }}>
          <ChevronLeft size={16} /> Voltar
        </button>
        <p className="text-sm truncate" style={{ color: C.inkSoft }}>
          <b style={{ color: C.ink }}>{sessao.musica}</b>{sessao.artista ? ` · ${sessao.artista}` : ""} · 🎤 {jogador}
        </p>
      </div>

      <div className="rounded-3xl overflow-hidden" style={{ background: C.stage }}>
        <div className="karaoke-palco">
          {/* vídeo */}
          <div className="relative w-full" style={{ aspectRatio: "16 / 9", background: "#000" }}>
            <div ref={caixaPlayer} className="absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full" />
            {!pronto && !erroVideo && (
              <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="animate-spin" color="#fff" /></div>
            )}
            {erroVideo && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center" style={{ background: "rgba(0,0,0,.85)" }}>
                <p className="text-sm text-white">{erroVideo}</p>
                <Botao onClick={onVoltar} cor={C.coral}>Escolher outro vídeo</Botao>
              </div>
            )}
          </div>

          {/* placar e afinação */}
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: "rgba(255,255,255,.5)" }}>Pontos</p>
                <p className="text-4xl font-bold tabular-nums text-white">{parcial}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-widest" style={{ color: "rgba(255,255,255,.5)" }}>Nota</p>
                <p className="text-xl font-semibold text-white tabular-nums">{vivo.nota != null ? nomeDaNota(vivo.nota) : "—"}</p>
                <p className="text-[11px] tabular-nums" style={{ color: Math.abs(vivo.cents) < 12 ? "#8FD19E" : Math.abs(vivo.cents) < 28 ? "#F0C35A" : "#F08A72" }}>
                  {vivo.nota != null ? (Math.abs(vivo.cents) < 12 ? "afinado" : vivo.cents > 0 ? "um pouco alto" : "um pouco baixo") : " "}
                </p>
              </div>
            </div>
            <canvas ref={canvasRef} className="w-full rounded-xl" style={{ height: 120, background: C.stageSoft }} />
            <div className="flex items-center gap-2">
              <Mic size={14} color="rgba(255,255,255,.6)" />
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,.1)" }}>
                <div className="h-full rounded-full transition-[width] duration-75" style={{ width: `${nivel * 100}%`, background: nivel > 0.85 ? C.coral : "#8FD19E" }} />
              </div>
            </div>
          </div>
        </div>

        {/* letra */}
        <div className="relative px-5 py-6 lg:py-8 text-center" style={{ minHeight: 190, borderTop: "1px solid rgba(255,255,255,.08)" }}>
          {feedback && (
            <div key={feedback.id} className="karaoke-feedback absolute left-1/2 top-2 text-sm font-bold rounded-full px-3 py-1" style={{ background: C.ochre, color: C.stage }}>
              {feedback.texto}
            </div>
          )}
          {sincronizada ? <LetraSincronizada linhas={linhas} t={vivo.t} idx={vivo.linha} /> : <LetraSimples texto={sessao.texto} progresso={tempoRef.current.duracao ? vivo.t / tempoRef.current.duracao : 0} />}
        </div>
      </div>

      {/* controles */}
      <Card>
        {mic !== "ligado" ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <Botao onClick={ligarMic} disabled={mic === "pedindo"}>
              {mic === "pedindo" ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} />} 1 · Ativar microfone
            </Botao>
            <p className="text-xs" style={{ color: mic === "negado" ? C.coral : C.inkSoft }}>
              {mic === "negado"
                ? "Não consegui acessar o microfone. Libere o acesso nas permissões do navegador (ícone de cadeado ao lado do endereço) e tente de novo."
                : "O navegador vai pedir permissão. O áudio é analisado só aqui no seu aparelho, nada é gravado."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {estado !== "tocando" ? (
                <Botao onClick={comecarMusica} disabled={!pronto || !!erroVideo}>
                  <Play size={16} /> {estado === "parado" ? "2 · Começar a cantar" : "Continuar"}
                </Botao>
              ) : (
                <Botao contorno onClick={() => player.current.pauseVideo()}>Pausar</Botao>
              )}
              <Botao contorno cor={C.slate} onClick={finalizar} disabled={estado === "parado"}>
                <Square size={14} /> Terminar e ver nota
              </Botao>
              <span className="text-xs ml-auto" style={{ color: C.inkSoft }}>Microfone ligado ✓</span>
            </div>
            {sincronizada && (
              <div className="flex flex-wrap items-center gap-2 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
                <span className="text-xs" style={{ color: C.inkSoft }}>Letra adiantada ou atrasada?</span>
                <button onClick={() => setOffset(offset - 0.5)} className="rounded-lg w-7 h-7 flex items-center justify-center" style={{ border: `1px solid ${C.line}` }} title="Letra aparece mais cedo"><Minus size={13} /></button>
                <span className="text-xs tabular-nums w-14 text-center" style={{ color: C.ink }}>{offset > 0 ? "+" : ""}{offset.toFixed(1)}s</span>
                <button onClick={() => setOffset(offset + 0.5)} className="rounded-lg w-7 h-7 flex items-center justify-center" style={{ border: `1px solid ${C.line}` }} title="Letra aparece mais tarde"><Plus size={13} /></button>
                {mostrarSync && estado === "tocando" && (
                  <button onClick={sincronizarAgora} className="text-xs rounded-lg px-3 py-1.5 font-semibold" style={{ background: C.ochre + "22", color: C.ochre }}>
                    Toque quando começar o 1º verso
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      <style>{`
        .karaoke-palco { display: grid; grid-template-columns: 1fr; }
        @media (min-width: 900px) { .karaoke-palco { grid-template-columns: 1.7fr 1fr; } }
        .karaoke-feedback { transform: translateX(-50%); animation: karaoke-pop 1.4s ease-out forwards; }
        @keyframes karaoke-pop {
          0% { opacity: 0; transform: translate(-50%, 8px) scale(.8); }
          15% { opacity: 1; transform: translate(-50%, 0) scale(1.08); }
          30% { transform: translate(-50%, 0) scale(1); }
          80% { opacity: 1; }
          100% { opacity: 0; transform: translate(-50%, -10px); }
        }
      `}</style>
    </div>
  );
}

function linhaAtual(linhas, t) {
  let idx = -1;
  for (let i = 0; i < linhas.length; i++) {
    if (linhas[i].inicio <= t) idx = i;
    else break;
  }
  if (idx >= 0 && t >= linhas[idx].fim) return -1; // intervalo
  return idx;
}

function LetraSincronizada({ linhas, t, idx }) {
  // próxima linha com texto (para mostrar durante intervalos)
  let base = idx;
  if (base < 0) {
    base = linhas.findIndex((l) => l.inicio > t);
    if (base < 0) return <p className="text-lg" style={{ color: "rgba(255,255,255,.5)" }}>🎶 fim 🎶</p>;
  }
  const atual = idx >= 0 ? linhas[idx] : null;
  const progresso = atual ? Math.max(0, Math.min(1, (t - atual.inicio) / Math.max(0.5, atual.fim - atual.inicio))) : 0;
  const anterior = idx > 0 ? linhas[idx - 1] : null;
  const proximas = linhas.slice(atual ? idx + 1 : base, (atual ? idx + 1 : base) + 2);
  const faltam = !atual && linhas[base] ? linhas[base].inicio - t : null;

  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-sm min-h-[1.25rem]" style={{ color: "rgba(255,255,255,.35)" }}>{anterior?.texto || " "}</p>
      {atual ? (
        <p
          className="text-2xl lg:text-3xl font-bold leading-snug"
          style={{
            backgroundImage: `linear-gradient(90deg, ${C.ochre} ${progresso * 100}%, #fff ${progresso * 100}%)`,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {atual.texto || "♪"}
        </p>
      ) : (
        <p className="text-2xl lg:text-3xl font-bold" style={{ color: "rgba(255,255,255,.5)" }}>
          {faltam != null && faltam < 3.5 ? "●".repeat(Math.max(1, Math.ceil(faltam))) : "♪ ♪ ♪"}
        </p>
      )}
      {proximas.map((l, i) => (
        <p key={i} className={i === 0 ? "text-lg" : "text-base"} style={{ color: `rgba(255,255,255,${i === 0 ? 0.7 : 0.4})` }}>
          {l.texto || "♪"}
        </p>
      ))}
    </div>
  );
}

function LetraSimples({ texto, progresso }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = Math.max(0, progresso * (el.scrollHeight - el.clientHeight));
  }, [progresso]);
  return (
    <div ref={ref} className="max-h-60 overflow-y-auto whitespace-pre-line text-lg leading-relaxed text-white/80" style={{ scrollBehavior: "smooth" }}>
      {texto || "Sem letra."}
    </div>
  );
}

// ===================================================================
// 3) Resultado
// ===================================================================

function Resultado({ sessao, jogador, resultado, onDeNovo, onOutra }) {
  const [salvo, setSalvo] = useState(null); // null | { nuvem }
  const [ranking, setRanking] = useState(null);
  const jaSalvou = useRef(false);
  const cls = classificacao(resultado.pontos);
  const valido = resultado.segundosCantados >= 10;

  useEffect(() => {
    if (jaSalvou.current) return;
    jaSalvou.current = true;
    (async () => {
      if (valido) {
        const r = await salvarPontuacao({
          jogador: jogador.trim().slice(0, 40),
          musica: sessao.musica,
          artista: sessao.artista || null,
          chave_musica: sessao.chave,
          video_id: sessao.videoId,
          pontos: resultado.pontos,
          ritmo: resultado.ritmo,
          afinacao: resultado.afinacao,
          estabilidade: resultado.estabilidade,
          segundos_cantados: resultado.segundosCantados,
        }).catch(() => ({ nuvem: false }));
        setSalvo(r);
      }
      setRanking(await rankingDaMusica(sessao.chave, 10).catch(() => []));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const posicao = ranking ? ranking.findIndex((r) => r.jogador.trim().toLowerCase() === jogador.trim().toLowerCase() && r.pontos === resultado.pontos) : -1;

  const Barra = ({ label, valor, cor }) => (
    <div>
      <div className="flex justify-between text-xs mb-1"><span style={{ color: C.inkSoft }}>{label}</span><b style={{ color: C.ink }}>{valor}</b></div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: C.cream }}>
        <div className="h-full rounded-full" style={{ width: `${valor}%`, background: cor }} />
      </div>
    </div>
  );

  return (
    <div className="pv-bento">
      <div className="pv-bento-main">
        <div className="rounded-3xl p-6 lg:p-8 text-center text-white" style={{ background: `linear-gradient(135deg, ${C.stage}, #3B2E55)` }}>
          <p className="text-5xl mb-2">{cls.emoji}</p>
          <p className="text-sm uppercase tracking-widest opacity-60">{jogador} · {sessao.musica}</p>
          <p className="text-7xl font-bold my-2 tabular-nums">{resultado.pontos}</p>
          <p className="text-xl font-semibold">{cls.titulo}</p>
          {posicao === 0 && ranking.length > 1 && <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold rounded-full px-3 py-1" style={{ background: C.ochre, color: C.stage }}><Crown size={14} /> Novo recorde dessa música!</p>}
          {posicao > 0 && <p className="mt-3 text-sm opacity-80">Você ficou em {posicao + 1}º lugar nessa música</p>}
        </div>

        <Card>
          <Titulo>Detalhes</Titulo>
          <div className="flex flex-col gap-3">
            <Barra label="Ritmo" valor={resultado.ritmo} cor={C.coral} />
            <Barra label="Afinação" valor={resultado.afinacao} cor={C.sage} />
            <Barra label="Estabilidade" valor={resultado.estabilidade} cor={C.slate} />
          </div>
          <p className="text-xs mt-4" style={{ color: C.inkSoft }}>
            {!valido
              ? "Você cantou muito pouco tempo, então essa nota não entrou no ranking."
              : salvo
              ? salvo.nuvem ? "Nota salva no ranking ✓" : "Nota salva no ranking deste aparelho ✓ (configure o Supabase para um ranking compartilhado)"
              : "Salvando no ranking..."}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Botao onClick={onDeNovo}><RotateCcw size={15} /> Cantar de novo</Botao>
            <Botao contorno onClick={onOutra}><Music size={15} /> Outra música</Botao>
          </div>
        </Card>
      </div>

      <div className="pv-bento-side">
        <Card>
          <h3 className="text-sm font-semibold uppercase tracking-wide mb-3 flex items-center gap-1.5" style={{ color: C.ochre }}>
            <Trophy size={15} /> Top 10 · {sessao.musica}
          </h3>
          <ListaRanking
            itens={ranking}
            destaque={(r, i) => r.jogador.trim().toLowerCase() === jogador.trim().toLowerCase() && r.pontos === resultado.pontos}
            renderValor={(r) => r.pontos}
            renderSub={(r) => new Date(r.criado_em).toLocaleDateString("pt-BR")}
          />
        </Card>
        {/* recarrega depois que a nota foi salva */}
        {(salvo || !valido) && <PainelRanking key={salvo ? "salvo" : "nao"} />}
      </div>
    </div>
  );
}
