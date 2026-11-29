// Motor de pontuação do karaokê.
//
// O YouTube não deixa o site acessar o áudio do vídeo, então não dá pra
// comparar com a melodia original. A nota combina três critérios:
//   • Ritmo (30%)        — canta quando a letra pede, silencia nos intervalos
//   • Afinação (50%)     — as notas sustentadas caem em notas musicais de verdade
//                          (medido relativo à própria "afinação base" do cantor,
//                          então quem canta um pouco acima/abaixo do Lá 440
//                          de forma consistente não perde ponto)
//   • Estabilidade (20%) — segura as notas sem oscilar
//
// A soma ponderada passa por uma curva (x^1.5) para separar melhor
// quem canta bem de quem só acompanha.
//
// Uso: registrar() a cada quadro de análise (~25x/s), resultado() no fim.

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Desvio (em cents) da nota inteira mais próxima, dada uma afinação base.
function desvioCents(midi, base) {
  let f = midi - base;
  f = f - Math.round(f);
  return f * 100; // -50..50
}

export function notaAfinacao(absCents) {
  // até 6 cents = perfeito; 26+ cents = desafinado
  return clamp01(1 - (absCents - 6) / 20);
}

export function notaEstabilidade(saltoCents) {
  // deriva da nota (já sem vibrato) entre quadros: até 3 cents = firme; 25+ = tremido
  return clamp01(1 - (saltoCents - 3) / 22);
}

export class Pontuador {
  // linhas: [{ inicio, fim, texto }] em segundos (letra sincronizada) ou null
  constructor(linhas) {
    this.linhas = (linhas || []).filter((l) => l.texto.trim());
    this.temLetraSincronizada = this.linhas.length > 0;
    this.tempoCantar = 0; // tempo em que a letra pedia voz
    this.tempoCantando = 0; // ...e havia voz
    this.tempoPausa = 0; // tempo de intervalo (sem letra)
    this.tempoPausaSilencio = 0; // ...e estava em silêncio
    this.tempoTotal = 0;
    this.tempoVozTotal = 0;
    this.somaAfin = 0;
    this.pesoAfin = 0;
    this.somaEstab = 0;
    this.pesoEstab = 0;
    // média circular da fração de semitom → afinação base do cantor
    this.baseSin = 0;
    this.baseCos = 0;
    this.midiAnterior = null;
    this.janela = []; // últimas notas do trecho atual (média ≈ 200ms tira o vibrato)
    this.suaveAnterior = null;
    this.porLinha = new Map(); // índice → { cantar, cantando, afin, peso }
  }

  indiceLinha(t) {
    // busca linear é suficiente (letras têm < 200 linhas)
    for (let i = 0; i < this.linhas.length; i++) {
      const l = this.linhas[i];
      if (t >= l.inicio && t < l.fim) return i;
    }
    return -1;
  }

  baseAtual() {
    if (this.baseSin === 0 && this.baseCos === 0) return 0;
    return Math.atan2(this.baseSin, this.baseCos) / (2 * Math.PI);
  }

  // t: segundo atual da música; dt: duração do quadro (s);
  // vozAtiva: há som de voz acima do ruído; midi: nota detectada ou null
  registrar(t, dt, vozAtiva, midi) {
    if (!(dt > 0) || dt > 0.5) return;
    this.tempoTotal += dt;
    if (vozAtiva) this.tempoVozTotal += dt;

    const idx = this.temLetraSincronizada ? this.indiceLinha(t) : -1;
    if (this.temLetraSincronizada) {
      if (idx >= 0) {
        this.tempoCantar += dt;
        if (vozAtiva) this.tempoCantando += dt;
      } else {
        this.tempoPausa += dt;
        if (!vozAtiva) this.tempoPausaSilencio += dt;
      }
    }

    let linha = null;
    if (idx >= 0) {
      linha = this.porLinha.get(idx) || { cantar: 0, cantando: 0, afin: 0, peso: 0 };
      linha.cantar += dt;
      if (vozAtiva) linha.cantando += dt;
      this.porLinha.set(idx, linha);
    }

    if (midi == null || !vozAtiva) {
      this.reiniciarTrecho();
      return;
    }

    const salto = this.midiAnterior == null ? null : Math.abs(midi - this.midiAnterior);
    this.midiAnterior = midi;
    if (salto == null || salto > 1) {
      // começo de nota ou troca de nota
      this.janela = [midi];
      this.suaveAnterior = null;
      return;
    }
    this.janela.push(midi);
    if (this.janela.length > 5) this.janela.shift();
    if (this.janela.length < 3) return;
    const suave = this.janela.reduce((a, b) => a + b, 0) / this.janela.length;
    const deriva = this.suaveAnterior == null ? null : Math.abs(suave - this.suaveAnterior);
    this.suaveAnterior = suave;
    if (deriva == null) return;

    // com letra sincronizada, só avalia a voz dentro dos versos
    if (this.temLetraSincronizada && idx < 0) return;

    this.somaEstab += notaEstabilidade(deriva * 100) * dt;
    this.pesoEstab += dt;

    // afinação só em trechos sustentados (ignora deslizes entre notas)
    if (deriva < 0.15) {
      const midi = suave;
      const frac = midi - Math.floor(midi);
      this.baseSin += Math.sin(2 * Math.PI * frac) * dt;
      this.baseCos += Math.cos(2 * Math.PI * frac) * dt;
      const nota = notaAfinacao(Math.abs(desvioCents(midi, this.baseAtual())));
      this.somaAfin += nota * dt;
      this.pesoAfin += dt;
      if (linha) {
        linha.afin += nota * dt;
        linha.peso += dt;
      }
    }
  }

  reiniciarTrecho() {
    this.midiAnterior = null;
    this.janela = [];
    this.suaveAnterior = null;
  }

  // Nota de 0 a 100 de uma linha já cantada (para o feedback "Perfeito!")
  notaDaLinha(idx) {
    const l = this.porLinha.get(idx);
    if (!l || l.cantar < 0.3) return null;
    const presenca = clamp01(l.cantando / l.cantar / 0.7);
    const afin = l.peso > 0.2 ? l.afin / l.peso : 0;
    return Math.round(100 * presenca * (0.4 + 0.6 * afin));
  }

  resultado() {
    let ritmo;
    if (this.temLetraSincronizada && this.tempoCantar > 0) {
      // ninguém canta 100% do tempo (respiração), então 70% de presença já é nota cheia
      const presenca = clamp01(this.tempoCantar ? this.tempoCantando / this.tempoCantar / 0.7 : 0);
      const silencio = this.tempoPausa > 1 ? this.tempoPausaSilencio / this.tempoPausa : 1;
      ritmo = 0.7 * presenca + 0.3 * silencio * Math.min(1, presenca * 2);
    } else {
      ritmo = clamp01(this.tempoTotal ? this.tempoVozTotal / this.tempoTotal / 0.5 : 0);
    }

    const cantouOSuficiente = this.pesoAfin >= 1; // pelo menos 1s de notas sustentadas
    // afinação/estabilidade só valem por inteiro se a pessoa cantou boa parte da música
    const participacao = Math.min(1, ritmo / 0.6);
    const afinacao = cantouOSuficiente ? (this.somaAfin / this.pesoAfin) * participacao : 0;
    const estabilidade = cantouOSuficiente && this.pesoEstab > 0 ? (this.somaEstab / this.pesoEstab) * participacao : 0;

    const composta = 0.3 * ritmo + 0.5 * afinacao + 0.2 * estabilidade;
    const pontos = Math.round(100 * Math.pow(composta, 1.5));
    return {
      pontos,
      ritmo: Math.round(100 * ritmo),
      afinacao: Math.round(100 * afinacao),
      estabilidade: Math.round(100 * estabilidade),
      segundosCantados: Math.round(this.tempoVozTotal),
    };
  }
}

export function classificacao(pontos) {
  if (pontos >= 90) return { titulo: "Estrela do palco!", emoji: "🌟" };
  if (pontos >= 75) return { titulo: "Arrasou!", emoji: "🎤" };
  if (pontos >= 60) return { titulo: "Mandou bem!", emoji: "👏" };
  if (pontos >= 40) return { titulo: "Tá no caminho!", emoji: "🎶" };
  return { titulo: "Bora treinar mais um pouco!", emoji: "💪" };
}

export function feedbackLinha(nota) {
  if (nota == null) return null;
  if (nota >= 85) return "Perfeito!";
  if (nota >= 65) return "Ótimo!";
  if (nota >= 45) return "Bom!";
  if (nota >= 20) return "Quase!";
  return null;
}
