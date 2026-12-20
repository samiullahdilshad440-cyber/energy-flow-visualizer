import * as THREE from 'three';
import gsap from 'gsap';
import { C, HOT, makeCore, makeLabel, makeStream, countTo, ring, popIn, hidden, v } from '../scene/parts.js';

const PER_CALL = 14; // ≈ 293 J / 21 calls (0.5B model, your benchmark)

export default {
  id: 'loop',
  title: 'One question, many LLM calls',
  kicker: 'Chapter 1 · The agent loop',
  body: [
    'A chatbot answers with one LLM call. An agent works in a loop: it thinks, calls a tool, reads the result, and thinks again until it can answer.',
    'Every "think" is a full LLM call that burns energy. The tool itself (a calculator, a lookup) costs almost nothing in comparison.',
  ],
  watch: [
    'The core lights up only on "Think" and "Answer": those are LLM calls.',
    'The energy meter jumps on every LLM call, and barely moves on the tool call.',
    'At the end, the counter fast-forwards to your real benchmark: 21 LLM calls.',
  ],
  question: {
    q: 'Why is measuring energy "per LLM call" not enough for agents?',
    a: 'Because one user request becomes many calls, and the number of calls changes from task to task. A model that is cheaper per call but needs more steps (or retries) can cost more per task. That is why you report energy per successful task.',
  },
  meters: [{ label: 'Energy for this task', max: 300, unit: 'J', color: '#fb923c' }],

  build({ stage, group, ui }) {
    const tl = gsap.timeline({ paused: true });
    const R = 3.6;
    const core = makeCore(stage, 'LLM (compute)', { radius: 1 });
    group.add(core, ring(R));

    const stations = {
      think: { a: 90, text: 'Think (LLM call)', color: C.token },
      tool: { a: 0, text: 'Act: call tool', color: C.tool },
      observe: { a: -90, text: 'Observe result', color: 0x94a3b8 },
    };
    for (const s of Object.values(stations)) {
      const rad = THREE.MathUtils.degToRad(s.a);
      s.pos = v(Math.cos(rad) * R, Math.sin(rad) * R, 0);
      s.mat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: s.color, emissiveIntensity: 0.35 });
      s.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.25, 32), s.mat);
      s.mesh.rotation.x = Math.PI / 2;
      s.mesh.position.copy(s.pos);
      const label = makeLabel(s.text, { height: 0.36 });
      label.position.copy(s.pos).add(v(s.a === 0 ? 0 : 0, s.a === -90 ? -0.75 : 0.75, 0));
      if (s.a === 0) label.position.add(v(0.2, 0.05, 0));
      group.add(s.mesh, label);
    }
    const flash = (s, k = 2.5) =>
      gsap.fromTo(s.mat, { emissiveIntensity: 0.35 }, { emissiveIntensity: k, duration: 0.25, yoyo: true, repeat: 1, immediateRender: false });

    // Answer box, outside the loop.
    const answerPos = v(-6.2, 2.4, 0);
    const answerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: C.out, emissiveIntensity: 0.3 });
    const answer = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 0.3), answerMat);
    answer.position.copy(answerPos);
    const answerLabel = makeLabel('Final answer', { height: 0.34 });
    answerLabel.position.copy(answerPos).add(v(0, 0.75, 0));
    group.add(answer, answerLabel);

    // The "agent state" orb travelling around the loop.
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.5, 2.1), toneMapped: false }));
    const ang = { a: 90 };
    const placeOrb = () => {
      const r = THREE.MathUtils.degToRad(ang.a);
      orb.position.set(Math.cos(r) * R, Math.sin(r) * R, 0.3);
    };
    placeOrb();
    group.add(orb);

    const thinkStream = makeStream(stations.think.pos, v(0, 0.6, 0), { count: 60, arc: 0.4, color: HOT });
    group.add(thinkStream);

    const counter = makeLabel('LLM calls: 0', { height: 0.46, color: '#fde68a' });
    counter.position.set(-5.4, -1.4, 0);
    group.add(hidden(counter));
    const calls = { v: 0 };
    const callFmt = (n) => `LLM calls: ${Math.round(n)}`;

    let energy = 0;
    let n = 0; // build-time count; the tweens animate the `calls` proxy at play time
    const llmCall = () => {
      energy += PER_CALL;
      n += 1;
      const t = gsap.timeline();
      t.add(flash(stations.think))
        .add(thinkStream.userData.play(0.8), 0)
        .add(core.userData.pulse(1), 0.45)
        .add(countTo(counter, calls, n, callFmt, { duration: 0.2 }), 0.45)
        .add(ui.meter(0, energy, { duration: 0.5 }), 0.45);
      return t;
    };

    const move = (to, duration = 0.9) => gsap.to(ang, { a: to, duration, ease: 'power1.inOut', onUpdate: placeOrb });

    ui.say(tl, 'The agent gets a question: "What is 17 × 23?"');
    tl.add(popIn(orb), 0.2).add(popIn(counter), 0.3);
    tl.to({}, { duration: 0.6 });

    let a = 90;
    for (let loop = 0; loop < 3; loop++) {
      ui.say(tl, loop === 0 ? 'Think: the LLM reads everything so far and decides what to do. That is one full LLM call.' : 'Back to Think: another full LLM call, now with a longer conversation to read.');
      tl.add(llmCall());
      tl.to({}, { duration: 0.4 });
      if (loop === 2) break;
      ui.say(tl, 'Act: it calls a tool (calculator / lookup). The tool costs almost no energy.');
      tl.add(move((a -= 90)));
      tl.add(flash(stations.tool));
      energy += 0.3;
      tl.add(ui.meter(0, energy, { duration: 0.3 }), '<');
      ui.say(tl, 'Observe: the tool result is added to the conversation.');
      tl.add(move((a -= 90)));
      tl.add(flash(stations.observe, 1.4));
      tl.add(move((a -= 180), 1.1));
    }

    ui.say(tl, 'The LLM decides it knows enough and writes the final answer: one more LLM call.');
    tl.to(orb.position, { x: answerPos.x, y: answerPos.y, z: 0.3, duration: 1.1, ease: 'power2.inOut' });
    tl.add(core.userData.pulse(1), '<0.3');
    energy += PER_CALL;
    tl.add(countTo(counter, calls, 4, callFmt, { duration: 0.2 }), '<');
    tl.add(ui.meter(0, energy, { duration: 0.5 }), '<');
    tl.fromTo(answerMat, { emissiveIntensity: 0.3 }, { emissiveIntensity: 2.4, duration: 0.4, immediateRender: false });
    tl.to({}, { duration: 1 });

    ui.say(tl, 'Your benchmark ran 10 small tasks like this: 21 LLM calls in total, ≈293 J on the 0.5B model.');
    tl.add(countTo(counter, calls, 21, callFmt, { duration: 2, ease: 'power2.inOut' }));
    tl.add(ui.meter(0, 293, { duration: 2, ease: 'power2.inOut' }), '<');
    tl.to({}, { duration: 1.5 });
    return tl;
  },
};
