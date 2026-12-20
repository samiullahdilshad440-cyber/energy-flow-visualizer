import * as THREE from 'three';
import gsap from 'gsap';
import { C, HOT_KV, makeLabel, makeToken, popIn, hidden } from '../scene/parts.js';

const WORDS = 'Thinking';
const STEP = 10; // energy units for the newest token

export default {
  id: 'kv',
  title: 'The KV cache: don\'t re-read what you already read',
  kicker: 'Chapter 4 · KV cache',
  body: [
    'Attention needs a key (K) and a value (V) for every earlier token. With a KV cache, the model computes K and V once per token, stores them, and only computes the new token each step.',
    'Without the cache, every step re-reads the whole conversation from scratch. Agents keep growing the conversation (thoughts, tool results), so this waste grows with every step.',
  ],
  watch: [
    'Top lane: only the newest token lights up (computed); the stored K/V blocks (green) just blink (read).',
    'Bottom lane: every earlier token lights up again on every step: all recomputed.',
    'In your runs, skipping cache reuse cost 19–23% more energy.',
  ],
  question: {
    q: 'What is the KV cache, and what is its downside?',
    a: 'It stores the attention keys and values of past tokens so they are not recomputed. It saves compute, but it costs memory, and the cache grows with context length. Every new token must still READ the whole cache, which is why long contexts get more expensive per token (next chapter).',
  },
  meters: [
    { label: 'With KV cache', max: 100, unit: 'units', color: '#34d399' },
    { label: 'Without cache (recompute everything)', max: 100, unit: 'units', color: '#f87171' },
  ],

  build({ group, ui }) {
    const tl = gsap.timeline({ paused: true });
    const lanes = [
      { y: 2.0, name: 'WITH KV cache', color: '#6ee7b7' },
      { y: -1.9, name: 'WITHOUT cache', color: '#fca5a5' },
    ];
    const x0 = -4.6;
    const dx = 1.05;
    for (const lane of lanes) {
      const label = makeLabel(lane.name, { height: 0.38, color: lane.color });
      label.position.set(x0 - 0.2 + 1.2, lane.y + (lane.y > 0 ? 1.75 : -1.0), 0);
      group.add(label);
      lane.tokens = [...WORDS].map((ch, i) => {
        const t = hidden(makeToken(ch, C.token, 0.5));
        t.position.set(x0 + i * dx, lane.y, 0);
        group.add(t);
        return t;
      });
    }
    // K/V blocks above the top lane
    const kvMats = [];
    const kvBlocks = lanes[0].tokens.map((tok, i) => {
      const g = new THREE.Group();
      for (let j = 0; j < 2; j++) {
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.kv).multiplyScalar(0.6), toneMapped: false });
        kvMats.push(mat);
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.42), mat);
        b.position.y = 0.55 + j * 0.3;
        g.add(b);
      }
      g.position.copy(tok.position);
      group.add(hidden(g));
      return g;
    });
    const kvLabel = makeLabel('stored K/V', { height: 0.3, color: '#6ee7b7', bg: null });
    kvLabel.position.set(x0 + WORDS.length * dx + 0.45, 2.85, 0);
    group.add(hidden(kvLabel));

    const base = new THREE.Color(C.kv).multiplyScalar(0.6);
    const readKV = () => {
      const s = { k: 0 };
      return gsap.to(s, {
        k: 1, duration: 0.25, yoyo: true, repeat: 1, immediateRender: false,
        onUpdate: () => kvMats.forEach((m) => m.color.copy(base).lerp(HOT_KV, s.k)),
      });
    };

    ui.say(tl, 'The model writes "Thinking", one token per step. Two copies: with and without a KV cache.');
    tl.to({}, { duration: 1.2 });
    let withE = 0;
    let withoutE = 0;
    for (let i = 0; i < WORDS.length; i++) {
      if (i === 1) ui.say(tl, 'Top: compute only the NEW token, store its K/V, and read the stored K/V of older tokens.');
      if (i === 3) ui.say(tl, 'Bottom: no cache, so every step recomputes ALL earlier tokens again (the wave).');
      if (i === 5) ui.say(tl, 'The longer the conversation, the more the bottom lane wastes. Agents have long conversations.');
      const step = gsap.timeline();
      // with cache
      step.add(popIn(lanes[0].tokens[i], { duration: 0.3 }), 0);
      step.add(lanes[0].tokens[i].userData.flash(3, 0.5), 0.15);
      if (i > 0) step.add(readKV(), 0.1);
      step.add(popIn(kvBlocks[i], { duration: 0.3 }), 0.45);
      if (i === 0) step.add(popIn(kvLabel), 0.5);
      // without cache: recompute 0..i
      step.add(popIn(lanes[1].tokens[i], { duration: 0.3 }), 0);
      for (let j = 0; j <= i; j++) step.add(lanes[1].tokens[j].userData.flash(3, 0.45), 0.1 + j * 0.07);
      withE += STEP;
      withoutE += STEP * (1 + 0.06 * i) // ends ≈21% above the cached lane;
      step.add(ui.meter(0, withE, { duration: 0.4 }), 0.3);
      step.add(ui.meter(1, withoutE, { duration: 0.4 }), 0.3);
      tl.add(step);
      tl.to({}, { duration: 0.35 });
    }
    ui.say(tl, 'In your measurements, recomputing instead of reusing the cache cost 19–23% more energy.');
    tl.to({}, { duration: 3 });
    return tl;
  },
};
