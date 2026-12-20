import gsap from 'gsap';
import { C, HOT, makeCore, makeLabel, makeStream, makeToken, makeWeightGrid, popIn, hidden, v } from '../scene/parts.js';

const PROMPT = 'Q: 17×23=?';
const OUTPUT = 'A: 391';

export default {
  id: 'prefill',
  title: 'Reading is cheap, writing is expensive',
  kicker: 'Chapter 2 · Prefill vs decode',
  body: [
    'Prefill: the model reads the whole prompt in one go. All prompt tokens go through the weights together, so the weights are loaded from memory once for the whole batch.',
    'Decode: the model writes one token at a time. For every single new token, all the weights travel from memory to the compute units again. The new token is then fed back in to make the next one.',
  ],
  watch: [
    'Prefill: one energy stream carries the weights for all 10 prompt tokens.',
    'Decode: a full stream for every single output token.',
    'In your runs a generated token cost ≈29× a prompt token, and 89% of all energy went to decoding.',
  ],
  question: {
    q: 'Why does a generated token cost about 29× more than a prompt token?',
    a: 'Prefill is one big matrix multiply over all prompt tokens, so loading the weights is shared across them and the CPU/GPU stays busy (compute-bound). Decode makes one token per pass, so every token pays the full cost of moving all the weights from memory, and the hardware mostly waits on memory (memory-bandwidth-bound).',
  },
  meters: [
    { label: 'Prefill energy (reading 10 tokens)', max: 190, unit: 'units', color: '#38bdf8' },
    { label: 'Decode energy (writing 6 tokens)', max: 190, unit: 'units', color: '#f59e0b' },
  ],

  build({ stage, group, ui }) {
    const tl = gsap.timeline({ paused: true });

    const memory = makeWeightGrid({ nx: 7, ny: 6, nz: 4 });
    memory.position.set(-4.6, 0.6, 0);
    const memLabel = makeLabel('Memory: all model weights');
    memLabel.position.set(-4.6, -1.45, 0);
    const core = makeCore(stage, 'Compute (CPU cores)', { radius: 0.95 });
    core.position.set(1.6, 0.6, 0);
    group.add(memory, memLabel, core);

    const stream = makeStream(v(-3.4, 0.6, 0), v(0.8, 0.6, 0), { count: 90, arc: 1.4, color: HOT, spread: 0.35 });
    group.add(stream);

    // Prompt tokens, bottom row.
    const promptTokens = [...PROMPT].map((ch, i) => {
      const t = makeToken(ch, C.token, 0.5);
      t.position.set(-4.4 + i * 0.62, -3.1, 0);
      t.userData.home = t.position.clone();
      group.add(t);
      return t;
    });
    const promptLabel = makeLabel('Prompt (read)', { height: 0.34, color: '#7dd3fc' });
    promptLabel.position.set(-4.4 + 4.5 * 0.62, -3.85, 0);
    group.add(promptLabel);

    // Output tokens, top row (start hidden inside the core).
    const outTokens = [...OUTPUT].map((ch) => {
      const t = hidden(makeToken(ch, C.out, 0.5));
      t.position.copy(core.position);
      group.add(t);
      return t;
    });
    const outLabel = makeLabel('Generated (written one by one)', { height: 0.34, color: '#fcd34d' });
    outLabel.position.set(3.95, 4.15, 0);
    group.add(hidden(outLabel));

    const feedback = makeStream(v(4.6, 3.1, 0), v(2.2, 1.3, 0), { count: 18, arc: 0.6, color: 0x7dd3fc, size: 0.05, spread: 0.1 });
    group.add(feedback);

    // ---------------- prefill
    ui.say(tl, 'The prompt arrives: 10 tokens to read.');
    tl.to({}, { duration: 1 });
    ui.say(tl, 'PREFILL: all 10 tokens enter together. The weights are streamed from memory once, and shared by every prompt token.');
    tl.add(stream.userData.play(1.4));
    tl.add(memory.userData.wave(1.2), '<');
    promptTokens.forEach((t, i) => {
      tl.to(t.position, { x: core.position.x, y: core.position.y, z: 0, duration: 0.9, ease: 'power2.in' }, `<${i === 0 ? 0.15 : 0.03}`);
      tl.to(t.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 0.9, ease: 'power2.in' }, '<');
    });
    tl.add(core.userData.pulse(1.2, 0.8), '-=0.2');
    tl.add(ui.meter(0, 10, { duration: 0.8 }), '<');
    tl.to({}, { duration: 0.6 });
    ui.say(tl, 'Prefill done: 10 tokens read for ≈10 units of energy (1 unit per prompt token).');
    // put the prompt back so the context stays visible
    promptTokens.forEach((t) => {
      tl.to(t.position, { x: t.userData.home.x, y: t.userData.home.y, duration: 0.6, ease: 'power2.out' }, '<');
      tl.to(t.scale, { x: 1, y: 1, z: 1, duration: 0.6 }, '<');
    });
    tl.to({}, { duration: 1.2 });

    // ---------------- decode
    tl.add(popIn(outLabel));
    let energy = 0;
    outTokens.forEach((t, i) => {
      if (i === 0) ui.say(tl, 'DECODE: now it writes. To produce ONE token, ALL the weights must stream from memory again.');
      if (i === 2) ui.say(tl, 'Every new token pays the full price again. The memory traffic, not the maths, is the bottleneck.');
      if (i === 4) ui.say(tl, 'Each new token is fed back in as input for the next one (blue trail).');
      const dur = i < 2 ? 1.1 : 0.75;
      tl.add(stream.userData.play(dur));
      tl.add(memory.userData.wave(dur * 0.9), '<');
      tl.add(core.userData.pulse(1, dur * 0.8), `<${dur * 0.55}`);
      energy += 29;
      tl.add(ui.meter(1, energy, { duration: 0.5 }), '<');
      tl.add(popIn(t, { duration: 0.3 }), '<0.2');
      tl.to(t.position, { x: 1.8 + i * 0.62, y: 3.3, duration: 0.5, ease: 'power2.out' }, '<');
      if (i >= 4) tl.add(feedback.userData.play(0.6), '>-0.1');
    });
    tl.to({}, { duration: 0.8 });
    ui.say(tl, 'Result: 6 written tokens cost ≈174 units vs ≈10 for 10 read tokens. In your agent trace 89% of the energy was decoding.');
    tl.to({}, { duration: 3 });
    return tl;
  },
};
