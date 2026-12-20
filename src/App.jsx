import { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';
import { Stage } from './scene/Stage.js';
import { chapters } from './chapters/index.js';

const SPEEDS = [0.5, 1, 1.5];

// Optional deep link: ?chapter=3&at=0.8 opens chapter 3 paused at 80% of its timeline.
const params = new URLSearchParams(window.location.search);
const START_CHAPTER = Math.max(0, Math.min(5, (parseInt(params.get('chapter'), 10) || 1) - 1));
const START_AT = params.has('at') ? Math.max(0, Math.min(1, parseFloat(params.get('at')))) : null;
const START_T = params.has('t') ? Math.max(0, parseFloat(params.get('t'))) : null; // seconds
let startAtUsed = false;

function formatValue(value, unit) {
  const n = Math.round(value);
  if (unit === '%') return `${n}%`;
  if (unit === 'J') return `≈${n} J`;
  return `${n} ${unit}`;
}

export default function App() {
  const mountRef = useRef(null);
  const stageRef = useRef(null);
  const tlRef = useRef(null);
  const captionsRef = useRef([]);
  const meterVals = useRef([]);
  const meterEls = useRef([]);
  const progressRef = useRef(null);
  const captionRef = useRef(null);
  const speedRef = useRef(1);

  const [index, setIndex] = useState(START_CHAPTER);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [caption, setCaption] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const chapter = chapters[index];

  // ---- 3D stage (once)
  useEffect(() => {
    const stage = new Stage(mountRef.current);
    stageRef.current = stage;
    return () => stage.dispose();
  }, []);

  const writeMeter = useCallback((i) => {
    const el = meterEls.current[i];
    const val = meterVals.current[i];
    const cfg = chapters[index].meters[i];
    if (!el?.fill || !el.fixed || !el.value || !val || !cfg) return;
    el.fill.style.width = `${Math.min(100, (val.v / cfg.max) * 100)}%`;
    el.fixed.style.width = `${Math.min(100, (val.f / cfg.max) * 100)}%`;
    el.value.textContent = formatValue(val.v, cfg.unit);
  }, [index]);

  const syncUi = useCallback(() => {
    const tl = tlRef.current;
    if (!tl) return;
    if (progressRef.current) progressRef.current.style.width = `${tl.progress() * 100}%`;
    const t = tl.time() + 0.001;
    let text = captionsRef.current[0]?.text ?? '';
    for (const c of captionsRef.current) if (c.t <= t) text = c.text;
    setCaption(text);
  }, []);

  // ---- build the chapter's timeline whenever the chapter changes
  useEffect(() => {
    const stage = stageRef.current;
    const group = stage.reset();
    const ch = chapters[index];
    meterVals.current = ch.meters.map(() => ({ v: 0, f: 0 }));
    ch.meters.forEach((_, i) => writeMeter(i));
    captionsRef.current = [];
    setShowAnswer(false);

    const ui = {
      say: (tl, text, at) => captionsRef.current.push({ t: at ?? tl.duration(), text }),
      meter: (i, to, vars = {}) =>
        gsap.to(meterVals.current[i], { v: to, duration: 0.6, ease: 'power2.out', ...vars, onUpdate: () => writeMeter(i) }),
      fixed: (i, to, vars = {}) =>
        gsap.to(meterVals.current[i], { f: to, duration: 0.6, ease: 'power2.out', ...vars, onUpdate: () => writeMeter(i) }),
    };

    const tl = ch.build({ stage, group, ui });
    tl.timeScale(speedRef.current);
    tl.eventCallback('onUpdate', syncUi);
    tl.eventCallback('onComplete', () => {
      setPlaying(false);
      setDone(true);
    });
    tlRef.current = tl;
    setDone(false);
    if ((START_AT !== null || START_T !== null) && !startAtUsed) {
      startAtUsed = true;
      if (START_T !== null) tl.time(Math.min(START_T, tl.duration()));
      else tl.progress(START_AT);
      tl.pause();
      setDone(tl.progress() >= 1);
      syncUi();
      setPlaying(false);
      return () => tl.kill();
    }
    syncUi();
    setPlaying(true);
    const start = gsap.delayedCall(0.9, () => tl.play());
    return () => {
      start.kill();
      tl.kill();
    };
  }, [index, writeMeter, syncUi]);

  // ---- animate the caption box when its text changes
  useEffect(() => {
    if (captionRef.current) gsap.fromTo(captionRef.current, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' });
  }, [caption]);

  // ---- controls
  const togglePlay = useCallback(() => {
    const tl = tlRef.current;
    if (!tl) return;
    if (tl.progress() >= 1) {
      tl.restart();
      setDone(false);
      setPlaying(true);
    } else if (tl.paused() || !tl.isActive()) {
      tl.play();
      setPlaying(true);
    } else {
      tl.pause();
      setPlaying(false);
    }
  }, []);

  const replay = () => {
    tlRef.current?.restart();
    setDone(false);
    setPlaying(true);
  };

  const go = useCallback((i) => setIndex(Math.max(0, Math.min(chapters.length - 1, i))), []);

  const changeSpeed = (s) => {
    speedRef.current = s;
    setSpeed(s);
    tlRef.current?.timeScale(s);
  };

  const seek = (e) => {
    const tl = tlRef.current;
    if (!tl) return;
    const r = e.currentTarget.getBoundingClientRect();
    tl.progress(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
    setDone(tl.progress() >= 1);
    syncUi();
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') go(index + 1);
      else if (e.code === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, go, togglePlay]);

  return (
    <div className="app">
      <div className="canvas" ref={mountRef} />

      <aside className="panel">
        <div className="brand">
          <span className="dot" /> Where does an AI agent's energy go?
        </div>
        <div className="kicker">{chapter.kicker}</div>
        <h1>{chapter.title}</h1>
        {chapter.body.map((p) => (
          <p key={p}>{p}</p>
        ))}

        <div className="caption" ref={captionRef} aria-live="polite">
          <span className="caption-tag">Now</span>
          {caption}
        </div>

        <div className="meters">
          {chapter.meters.map((m, i) => (
            <div className="meter" key={`${chapter.id}-${i}`}>
              <div className="meter-head">
                <span>{m.label}</span>
                <span className="meter-value" ref={(el) => { meterEls.current[i] = { ...(meterEls.current[i] || {}), value: el }; }}>0</span>
              </div>
              <div className="meter-track">
                <div className="meter-fill" style={{ background: m.color, boxShadow: `0 0 14px ${m.color}88` }} ref={(el) => { meterEls.current[i] = { ...(meterEls.current[i] || {}), fill: el }; }} />
                <div className="meter-fixed" ref={(el) => { meterEls.current[i] = { ...(meterEls.current[i] || {}), fixed: el }; }} />
              </div>
            </div>
          ))}
        </div>

        <h2>What to watch for</h2>
        <ul>
          {chapter.watch.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>

        <div className="question">
          <div className="q-label">A professor might ask</div>
          <div className="q">{chapter.question.q}</div>
          {showAnswer ? (
            <div className="a">{chapter.question.a}</div>
          ) : (
            <button className="link" onClick={() => setShowAnswer(true)}>
              Answer it out loud first, then reveal →
            </button>
          )}
        </div>

        <p className="note">
          Numbers come from your Agent Energy Profiler runs: CPU-time <em>estimates</em> with randomly initialised Qwen2.5 sizes. The ratios are meaningful; exact joules are approximate. Chapter 6 is illustrative.
        </p>
      </aside>

      <nav className="chapters">
        {chapters.map((c, i) => (
          <button key={c.id} className={i === index ? 'active' : ''} onClick={() => go(i)} title={c.title}>
            <span>{i + 1}</span>
            <em>{c.kicker.split('· ')[1]}</em>
          </button>
        ))}
      </nav>

      <div className="controls">
        <button onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous chapter">‹</button>
        <button className="primary" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <button onClick={replay} aria-label="Replay chapter">↺</button>
        <div className="progress" onClick={seek} title="Click to jump">
          <div className="progress-fill" ref={progressRef} />
        </div>
        <div className="speeds">
          {SPEEDS.map((s) => (
            <button key={s} className={s === speed ? 'on' : ''} onClick={() => changeSpeed(s)}>
              {s}×
            </button>
          ))}
        </div>
        {done && index < chapters.length - 1 ? (
          <button className="next-cta" onClick={() => go(index + 1)}>
            Next: {chapters[index + 1].kicker.split('· ')[1]} →
          </button>
        ) : (
          <button onClick={() => go(index + 1)} disabled={index === chapters.length - 1} aria-label="Next chapter">›</button>
        )}
      </div>

      <div className="hint">Drag to rotate · scroll to zoom · Space play/pause · ← → chapters</div>
    </div>
  );
}
