import * as THREE from 'three';
import gsap from 'gsap';
import { C, HOT_KV, makeLabel, countTo } from '../scene/parts.js';

const GQA_SLABS = 4;
const MHA_SLABS = 28; // 7× larger cache

function makeTower(n, x) {
  const slabH = 0.17;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.7, slabH, 1.7),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    n,
  );
  const base = new THREE.Color(C.kv).multiplyScalar(0.55);
  const m = new THREE.Matrix4();
  const shown = { v: 0 };
  const draw = () => {
    for (let i = 0; i < n; i++) {
      const s = THREE.MathUtils.clamp(shown.v * n - i, 0, 1);
      m.makeScale(1, Math.max(s, 0.0001), 1).setPosition(x, -3.6 + i * (slabH + 0.03), 0);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, base);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  };
  draw();
  const top = (frac) => -3.6 + frac * n * (slabH + 0.03);
  // a glowing "read head" that scans the cache once per generated token
  const scan = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 0.05, 1.95),
    new THREE.MeshBasicMaterial({ color: HOT_KV, toneMapped: false, transparent: true, opacity: 0 }),
  );
  scan.position.set(x, -3.6, 0);
  return { mesh, shown, draw, top, scan, n };
}

export default {
  id: 'context',
  title: 'Long conversations make every token more expensive',
  kicker: 'Chapter 5 · Context length & attention design',
  body: [
    'To write each new token, the model must read the K/V cache of every earlier token. As an agent\'s conversation grows from 128 to 4,096 tokens, the cache grows, and so does the cost of every new token.',
    'Attention design decides how big that cache is. Multi-head attention (MHA) stores K/V for every head. Grouped-query attention (GQA, used by Qwen2.5) lets many query heads share K/V heads, so its cache is much smaller: 7× smaller here.',
  ],
  watch: [
    'Both towers are the KV cache. They grow as the context grows.',
    'For every new token, a read-head scans the whole tower. A taller tower takes longer to scan.',
    'Per-token energy rose 17–34% for GQA models, but 47% for the MHA model.',
  ],
  question: {
    q: 'Why does MHA get more expensive than GQA as context grows?',
    a: 'Each decode step must read the entire KV cache from memory. MHA keeps separate K/V for every attention head, so its cache (here 7× larger) means far more memory traffic per token. GQA shares K/V between groups of heads, keeping the cache small. This matches Dr. Danish\'s paper on energy scaling across context lengths and attention architectures.',
  },
  meters: [
    { label: 'GQA: energy per new token', max: 160, unit: '%', color: '#34d399' },
    { label: 'MHA: energy per new token', max: 160, unit: '%', color: '#f87171' },
  ],

  build({ group, ui }) {
    const tl = gsap.timeline({ paused: true });
    const gqa = makeTower(GQA_SLABS, -2.6);
    const mha = makeTower(MHA_SLABS, 2.6);
    group.add(gqa.mesh, gqa.scan, mha.mesh, mha.scan);
    const gl = makeLabel('GQA cache (Qwen2.5)', { height: 0.36, color: '#6ee7b7' });
    gl.position.set(-2.6, -4.15, 0.9);
    const ml = makeLabel('MHA cache (7× larger)', { height: 0.36, color: '#fca5a5' });
    ml.position.set(2.6, -4.15, 0.9);
    const ctx = makeLabel('Context: 0 tokens', { height: 0.5, color: '#fde68a' });
    ctx.position.set(0, 4.3, 0);
    group.add(gl, ml, ctx);
    const ctxProxy = { v: 0 };
    const fmt = (n) => `Context: ${Math.round(n).toLocaleString()} tokens`;

    const scanOnce = (tw, frac, duration) => {
      const t = gsap.timeline();
      t.set(tw.scan.material, { opacity: 0.9 })
        .fromTo(tw.scan.position, { y: -3.6 }, { y: tw.top(frac), duration, ease: 'none', immediateRender: false })
        .set(tw.scan.material, { opacity: 0 });
      return t;
    };

    ui.say(tl, 'The meters start at 100% = the cost of a new token with a short (128-token) context.');
    tl.add(ui.meter(0, 100, { duration: 0.6 }));
    tl.add(ui.meter(1, 100, { duration: 0.6 }), '<');
    tl.to({}, { duration: 1 });

    const stages = [
      { ctx: 128, frac: 0.03, g: 100, m: 100 },
      { ctx: 1024, frac: 0.25, g: 108, m: 112 },
      { ctx: 2048, frac: 0.5, g: 116, m: 124 },
      { ctx: 4096, frac: 1, g: 126, m: 147 },
    ];
    stages.forEach((s, i) => {
      if (i === 1) ui.say(tl, 'The agent keeps adding thoughts and tool results. The KV cache grows with every token.');
      if (i === 2) ui.say(tl, 'Every new token must READ the whole cache. Watch the read-head: the MHA tower takes far longer to scan.');
      tl.add(countTo(ctx, ctxProxy, s.ctx, fmt, { duration: 1 }));
      tl.to(gqa.shown, { v: s.frac, duration: 1, ease: 'power1.inOut', onUpdate: gqa.draw }, '<');
      tl.to(mha.shown, { v: s.frac, duration: 1, ease: 'power1.inOut', onUpdate: mha.draw }, '<');
      const scanDur = 0.35 + s.frac * 1.2;
      tl.add(scanOnce(gqa, s.frac, 0.35 + s.frac * 0.2));
      tl.add(scanOnce(mha, s.frac, scanDur), '<');
      tl.add(ui.meter(0, s.g, { duration: 0.6 }), '<');
      tl.add(ui.meter(1, s.m, { duration: 0.6 }), '<');
      tl.to({}, { duration: 0.5 });
    });
    ui.say(tl, 'At 4,096 tokens: GQA models cost 17–34% more per token, the MHA model 47% more. Same finding as Dr. Danish\'s context-length paper.');
    tl.to({}, { duration: 3.5 });
    return tl;
  },
};

