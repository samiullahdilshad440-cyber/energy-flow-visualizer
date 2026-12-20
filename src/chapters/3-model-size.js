import gsap from 'gsap';
import { C, makeLabel, makeToken, makeWeightGrid, popIn, hidden } from '../scene/parts.js';

const TOKENS = 'Hello';

export default {
  id: 'size',
  title: 'Bigger model, more energy, but not proportionally',
  kicker: 'Chapter 3 · Model size',
  body: [
    'Each new token has to pass through every weight of the model: about 2 operations per parameter. Qwen2.5-1.5B has 3.1× the parameters of Qwen2.5-0.5B, so it does about 3.1× the maths per token.',
    'Your benchmark measured 2.5×, not 3.1×. The gap is a fixed overhead of ≈0.2 J per token (framework work, sampling, Python, memory management) that every model pays no matter its size.',
  ],
  watch: [
    'Both models write the same 5 tokens. A hot wave passes through every weight for each token.',
    'The big model has 3.1× more weight cubes, and its meter climbs faster.',
    'At the end the striped part of each bar shows the fixed overhead: ≈30% of the small model\'s energy.',
  ],
  question: {
    q: 'Why did the 1.5B model use 2.5× the energy and not 3.1×?',
    a: 'Energy per token = fixed overhead + work proportional to parameters. The overhead (≈0.2 J/token) is the same for both models, so it dilutes the ratio. It is 30% of the small model\'s cost but only about 12% of the large model\'s. For routing, this means switching to a smaller model saves less than its size suggests.',
  },
  meters: [
    { label: 'Qwen2.5-0.5B (same agent trace)', max: 760, unit: 'J', color: '#38bdf8' },
    { label: 'Qwen2.5-1.5B (same agent trace)', max: 760, unit: 'J', color: '#f59e0b' },
  ],

  build({ group, ui }) {
    const tl = gsap.timeline({ paused: true });
    const small = makeWeightGrid({ nx: 6, ny: 6, nz: 3, gap: 0.3 }); // 108 cubes
    const large = makeWeightGrid({ nx: 8, ny: 7, nz: 6, gap: 0.3 }); // 336 cubes ≈ 3.1×
    small.position.set(-3.3, 0.9, 0);
    large.position.set(2.9, 0.9, 0);
    const sl = makeLabel('0.5B parameters · 108 cubes', { height: 0.36 });
    sl.position.set(-3.3, 2.75, 0);
    const ll = makeLabel('1.5B parameters · 336 cubes (3.1×)', { height: 0.36 });
    ll.position.set(2.9, 2.75, 0);
    group.add(small, large, sl, ll);

    const rows = [-3.3, 2.9].map((cx) =>
      [...TOKENS].map((ch, i) => {
        const t = hidden(makeToken(ch, C.out, 0.42));
        t.position.set(cx - 1.0 + i * 0.5, -1.9, 0);
        group.add(t);
        return t;
      }),
    );

    ui.say(tl, 'Two models, same job: write the same 5 tokens.');
    tl.to({}, { duration: 1.2 });
    let es = 0;
    let el = 0;
    for (let i = 0; i < TOKENS.length; i++) {
      if (i === 0) ui.say(tl, 'Each token sweeps through EVERY weight. The big model has 3.1× more weights to sweep.');
      if (i === 2) ui.say(tl, 'More weights → more maths and more memory traffic per token → more energy.');
      tl.add(small.userData.wave(0.8));
      tl.add(large.userData.wave(0.8), '<');
      tl.add(popIn(rows[0][i], { duration: 0.3 }), '>-0.15');
      tl.add(popIn(rows[1][i], { duration: 0.3 }), '<');
      es += 293 / 5;
      el += 726 / 5;
      tl.add(ui.meter(0, es, { duration: 0.5 }), '<');
      tl.add(ui.meter(1, el, { duration: 0.5 }), '<');
      tl.to({}, { duration: 0.25 });
    }
    ui.say(tl, 'Measured: 293 J vs 726 J. That is 2.5×, not the 3.1× you would expect from the size.');
    tl.to({}, { duration: 2.2 });
    ui.say(tl, 'Why? The striped part: ≈0.2 J per token of fixed overhead that both models pay. It is 30% of the small model\'s bill.');
    tl.add(ui.fixed(0, 88, { duration: 1 }));
    tl.add(ui.fixed(1, 88, { duration: 1 }), '<');
    tl.to({}, { duration: 2.2 });
    ui.say(tl, 'Lesson for your router idea: a smaller model saves energy, but less than its parameter count suggests.');
    tl.to({}, { duration: 2.5 });
    return tl;
  },
};
