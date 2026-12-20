'use client';

import { useEffect, useRef, useState } from 'react';
import { shouldFollowStream } from '@/lib/tactile-physics';

const TOKENS = [
  'Lendo o recorte de validação. ',
  'Comparando com o baseline uniforme. ',
  'Sem alegação preditiva: o instrumento só descreve o histórico. ',
  'Pronto para a próxima hipótese pré-registrada.',
];

export default function AiStreamPanel() {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [running, setRunning] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const timerRef = useRef(0);
  const audioRef = useRef<AudioContext | null>(null);

  const beep = () => {
    if (!audioOn) return;
    const ctx = audioRef.current ?? new AudioContext();
    audioRef.current = ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.value = 0.03;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  };

  const start = () => {
    if (running) return;
    setRunning(true);
    setText('');
    let index = 0;
    const step = () => {
      if (index >= TOKENS.length) {
        setRunning(false);
        if (typeof navigator.vibrate === 'function') navigator.vibrate(12);
        beep();
        return;
      }
      setText((current) => current + TOKENS[index]);
      index += 1;
      const node = scrollerRef.current;
      if (node) {
        const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
        if (shouldFollowStream(distance)) {
          node.scrollTop = node.scrollHeight;
        }
      }
      timerRef.current = window.setTimeout(step, 420);
    };
    timerRef.current = window.setTimeout(step, 200);
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
      void audioRef.current?.close();
    };
  }, []);

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <button type="button" className="tactile-btn tactile-focusable" onClick={start} disabled={running}>
          Iniciar raciocínio
        </button>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
          <input type="checkbox" checked={audioOn} onChange={(event) => setAudioOn(event.target.checked)} />
          Áudio opt-in
        </label>
      </div>
      {running ? <p className="tactile-ai-shimmer">Raciocinando…</p> : null}
      <div
        ref={scrollerRef}
        className="tactile-card"
        style={{ maxHeight: 120, overflow: 'auto' }}
        aria-live="polite"
      >
        {text || 'O fluxo só acompanha o fundo se a distância for menor que 48 px.'}
      </div>
    </div>
  );
}
