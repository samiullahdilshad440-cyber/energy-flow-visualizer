import * as THREE from 'three';
import gsap from 'gsap';
import { C, makeCore, makeLabel, makeToken, v } from '../scene/parts.js';

// E = easy LLM step, H = hard LLM step, T = tool call (no LLM)
const STEPS = ['E', 'E', 'T', 'H', 'E', 'T', 'E', 'H'];
const SMALL = 14; // ≈ energy of one call on the small model
const LARGE = 35; // ≈ 2.5× (your measured ratio)
const ROUTER = 1; // the router's own cost

export default {
  id: 'router',
  title: 'Your research idea: send each step to the right-sized model',
  kicker: 'Chapter 6 · Energy-aware routing',
  body: [
    'Not every agent step is hard. Choosing which tool to call or formatting an answer may need only a small model; real reasoning steps may need a large one.',
    'A lightweight router looks at each step and picks the smallest model that can do it. The question your research would answer: how much energy does that save per SUCCESSFUL task, measured on real edge hardware?',
  ],
  watch: [
    'Easy steps (blue) go to the small model, hard steps (red) to the large one, tool calls (green) skip the LLM.',
    'The grey bar shows what the same task costs if every step uses the large model.',
    'The numbers here are illustrative, built from your 2.5× ratio. Measuring them for real is the experiment.',
  ],
  question: {
    q: 'What is the risk of routing to a small model, and how do you measure it fairly?',
    a: 'A small model may get a hard step wrong. The agent then retries or fails, which wastes energy and lowers accuracy. So you cannot just compare joules per call: you report energy per successful task (like the A-LEMS "Energy per Successful Goal" metric) together with task accuracy.',
  },
  meters: [
    { label: 'Always use the large model', max: 230, unit: 'J', color: '#94a3b8' },
    { label: 'With the router', max: 230, unit: 'J', color: '#38bdf8' },
  ],

  build({ stage, group, ui }) {
    const tl = gsap.timeline({ paused: true });
    const routerPos = v(-1.2, 0.3, 0);
    const smallPos = v(3.6, 2.6, 0);
    const largePos = v(3.6, -2.0, 0);
    const toolPos = v(3.6, 0.3, 0);

    const routerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xc084fc, emissiveIntensity: 0.5, flatShading: true });
    const router = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), routerMat);
    router.position.copy(routerPos);
    const rl = makeLabel('Router', { height: 0.36 });
    rl.position.copy(routerPos).add(v(0, -1.15, 0));
    stage.every((t) => (router.rotation.y = t * 0.8));

    const small = makeCore(stage, 'Small model (0.5B)', { radius: 0.55, color: 0x38bdf8 });
    small.position.copy(smallPos);
    const large = makeCore(stage, 'Large model (1.5B)', { radius: 0.95, color: 0xfb923c });
    large.position.copy(largePos);
    const toolMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: C.tool, emissiveIntensity: 0.4 });
    const tool = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), toolMat);
    tool.position.copy(toolPos);
    const tlab = makeLabel('Tool', { height: 0.3 });
    tlab.position.copy(toolPos).add(v(1.0, 0, 0));
    group.add(router, rl, small, large, tool, tlab);

    for (const target of [smallPos, toolPos, largePos]) {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([routerPos, target]),
        new THREE.LineDashedMaterial({ color: 0x475569, dashSize: 0.2, gapSize: 0.15 }),
      );
      line.computeLineDistances();
      group.add(line);
    }

    const colorOf = { E: C.token, H: C.hard, T: C.tool };
    const charOf = { E: 'E', H: 'H', T: 'T' };
    const cubes = STEPS.map((s, i) => {
      const c = makeToken(charOf[s], colorOf[s], 0.48);
      c.position.set(-6.6 + (i % 4) * 0.62, 1.2 - Math.floor(i / 4) * 0.62, 0);
      group.add(c);
      return c;
    });
    const ql = makeLabel('Agent steps', { height: 0.32 });
    ql.position.set(-5.65, 2.05, 0);
    group.add(ql);

    ui.say(tl, 'One task = 8 agent steps: easy (E), hard (H) and tool calls (T).');
    tl.to({}, { duration: 1.3 });
    let always = 0;
    let routed = 0;
    STEPS.forEach((s, i) => {
      if (i === 0) ui.say(tl, 'The router looks at each step and picks the smallest model that can handle it.');
      if (i === 2) ui.say(tl, 'Tool calls don\'t need an LLM at all.');
      if (i === 3) ui.say(tl, 'A hard reasoning step goes to the large model: quality matters more here.');
      if (i === 5) ui.say(tl, 'Grey bar: what the same task would cost if every step used the large model.');
      const c = cubes[i];
      const dest = s === 'E' ? smallPos : s === 'H' ? largePos : toolPos;
      const step = gsap.timeline();
      step.to(c.position, { x: routerPos.x, y: routerPos.y, z: 0.6, duration: 0.5, ease: 'power2.in' });
      step.fromTo(routerMat, { emissiveIntensity: 0.5 }, { emissiveIntensity: 2.5, duration: 0.15, yoyo: true, repeat: 1, immediateRender: false });
      step.to(c.position, { x: dest.x - 0.9, y: dest.y, z: 0.6, duration: 0.5, ease: 'power2.inOut' });
      step.to(c.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.25 }, '>-0.05');
      if (s === 'T') {
        step.fromTo(toolMat, { emissiveIntensity: 0.4 }, { emissiveIntensity: 2.2, duration: 0.2, yoyo: true, repeat: 1, immediateRender: false }, '<');
        routed += ROUTER;
      } else {
        step.add((s === 'E' ? small : large).userData.pulse(s === 'E' ? 0.7 : 1.2), '<');
        always += LARGE;
        routed += ROUTER + (s === 'E' ? SMALL : LARGE);
      }
      step.add(ui.meter(0, always, { duration: 0.4 }), '<');
      step.add(ui.meter(1, routed, { duration: 0.4 }), '<');
      tl.add(step);
      tl.to({}, { duration: 0.15 });
    });
    ui.say(tl, `This made-up task: ${always} J always-large vs ${routed} J routed (${Math.round((1 - routed / always) * 100)}% less). Illustrative numbers only.`);
    tl.to({}, { duration: 2.5 });
    ui.say(tl, 'The catch: if the small model gets a step wrong, the agent retries. So the real metric is energy per SUCCESSFUL task. Measuring that is your experiment.');
    tl.to({}, { duration: 3.5 });
    return tl;
  },
};
