import * as THREE from 'three';
import gsap from 'gsap';

// HDR colours (values above 1 glow through the bloom pass).
export const C = {
  token: 0x38bdf8, // data / tokens read
  out: 0xf59e0b, // tokens written
  weight: 0xa78bfa, // model weights
  kv: 0x34d399, // KV cache
  hard: 0xf87171,
  tool: 0x4ade80,
  dim: 0x1e293b,
};
export const HOT = new THREE.Color(3.2, 1.6, 0.45); // energy orange
export const HOT_KV = new THREE.Color(0.6, 2.6, 1.4);
const FONT = '"Inter", "Segoe UI", system-ui, sans-serif';

/* ------------------------------------------------------------------ labels */

function drawLabel(text, { color, bg, border, weight }) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const size = 56;
  ctx.font = `${weight} ${size}px ${FONT}`;
  const padX = bg ? 30 : 6;
  const padY = bg ? 16 : 4;
  c.width = Math.ceil(ctx.measureText(text).width) + padX * 2;
  c.height = Math.ceil(size * 1.3) + padY * 2;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(2, 2, c.width - 4, c.height - 4, 22);
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: c.width / c.height };
}

/** A text sprite that always faces the camera. Call label.setText('...') to change it. */
export function makeLabel(text, opts = {}) {
  const o = { height: 0.42, color: '#cbd5e1', bg: 'rgba(12,18,34,0.82)', border: 'rgba(148,163,184,0.25)', weight: 600, ...opts };
  const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 10;
  sprite.setText = (t) => {
    const { tex, aspect } = drawLabel(t, o);
    mat.map?.dispose();
    mat.map = tex;
    mat.needsUpdate = true;
    sprite.scale.set(o.height * aspect, o.height, 1);
  };
  sprite.setText(text);
  return sprite;
}

/** Tween a number shown in a label, e.g. a counter. Reversible, so seeking works. */
export function countTo(label, proxy, to, format, vars = {}) {
  return gsap.to(proxy, {
    v: to,
    duration: 0.6,
    ease: 'power1.out',
    ...vars,
    onUpdate: () => label.setText(format(proxy.v)),
  });
}

/* ------------------------------------------------------------------ tokens */

/** A cube with a character printed on it. */
export function makeToken(char, color = C.token, size = 0.56) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + new THREE.Color(color).getHexString();
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#0b1220';
  ctx.font = `800 78px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char === ' ' ? '␣' : char, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.45 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
  mesh.userData.flash = (strength = 2.2, duration = 0.5) =>
    gsap.fromTo(mat, { emissiveIntensity: 0.55 }, { emissiveIntensity: strength, duration: duration / 2, yoyo: true, repeat: 1, immediateRender: false });
  return mesh;
}

/* ------------------------------------------------------------------ weights */

/**
 * A block of small cubes standing for model weights (InstancedMesh).
 * grid.userData.wave(duration) sweeps a hot band through every weight: one forward pass.
 */
export function makeWeightGrid({ nx, ny, nz, gap = 0.3, size = 0.17, color = C.weight, hot = HOT }) {
  const count = nx * ny * nz;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    count,
  );
  const base = new THREE.Color(color).multiplyScalar(0.55);
  const order = new Float32Array(count);
  const m = new THREE.Matrix4();
  let i = 0;
  for (let x = 0; x < nx; x++)
    for (let y = 0; y < ny; y++)
      for (let z = 0; z < nz; z++) {
        m.makeTranslation((x - (nx - 1) / 2) * gap, (y - (ny - 1) / 2) * gap, (z - (nz - 1) / 2) * gap);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, base);
        order[i] = nx > 1 ? x / (nx - 1) : 0; // the wave travels left to right, layer by layer
        i++;
      }
  const tmp = new THREE.Color();
  const paint = (p, band = 0.22) => {
    for (let k = 0; k < count; k++) {
      const d = Math.abs(order[k] - p);
      const w = Math.max(0, 1 - d / band);
      tmp.copy(base).lerp(hot, w);
      mesh.setColorAt(k, tmp);
    }
    mesh.instanceColor.needsUpdate = true;
  };
  const group = new THREE.Group();
  group.add(mesh);
  const dims = new THREE.Vector3(nx * gap + 0.25, ny * gap + 0.25, nz * gap + 0.25);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(dims.x, dims.y, dims.z)),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45 }),
  );
  group.add(edges);
  group.userData.dims = dims;
  group.userData.count = count;
  group.userData.wave = (duration = 0.7) => {
    const s = { p: -0.3 };
    return gsap.to(s, { p: 1.3, duration, ease: 'none', onUpdate: () => paint(s.p), onComplete: () => paint(-9), onReverseComplete: () => paint(-9) });
  };
  return group;
}

/* ------------------------------------------------------------------ energy streams */

/** Particles flowing from `from` to `to` along an arc. stream.userData.play(duration) returns a tween. */
export function makeStream(from, to, { count = 70, color = HOT, arc = 1.6, spread = 0.3, size = 0.06 } = {}) {
  const a = from.clone();
  const b = to.clone();
  const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, arc, 0));
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(size, 8, 8),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    count,
  );
  mesh.frustumCulled = false;
  const phase = Array.from({ length: count }, () => Math.random());
  const jitter = Array.from({ length: count }, () => new THREE.Vector3().randomDirection().multiplyScalar(Math.random() * spread));
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Vector3(0, 0, 0);
  const state = { p: 0 };
  const update = () => {
    for (let i = 0; i < count; i++) {
      const t = state.p * 1.6 - phase[i] * 0.6;
      if (t <= 0 || t >= 1) {
        m.compose(a, q, zero);
      } else {
        curve.getPoint(t, p).addScaledVector(jitter[i], Math.sin(Math.PI * t));
        m.compose(p, q, one);
      }
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update();
  const curveLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)),
    new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.35 }),
  );
  const group = new THREE.Group();
  group.add(curveLine, mesh);
  group.userData.play = (duration = 0.9) =>
    gsap.fromTo(state, { p: 0 }, { p: 1, duration, ease: 'none', onUpdate: update, immediateRender: false });
  return group;
}

/* ------------------------------------------------------------------ compute core */

/** A glowing core: the CPU/GPU doing the maths. core.userData.pulse(strength) returns a timeline. */
export function makeCore(stage, labelText, { radius = 1, color = 0xfb923c } = {}) {
  const group = new THREE.Group();
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x111827, emissive: color, emissiveIntensity: 0.5, flatShading: true, roughness: 0.6, metalness: 0.2 });
  const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), innerMat);
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(radius * 1.32, 1),
    new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.22 }),
  );
  group.add(inner, shell);
  if (labelText) {
    const label = makeLabel(labelText);
    label.position.y = -radius * 1.32 - 0.45;
    group.add(label);
  }
  stage.every((t) => {
    shell.rotation.y = t * 0.35;
    shell.rotation.x = t * 0.18;
    inner.rotation.y = -t * 0.2;
  });
  group.userData.pulse = (strength = 1, duration = 0.6) => {
    const tl = gsap.timeline();
    tl.fromTo(innerMat, { emissiveIntensity: 0.5 }, { emissiveIntensity: 0.5 + 1.3 * strength, duration: duration * 0.35, ease: 'power2.out', immediateRender: false })
      .to(innerMat, { emissiveIntensity: 0.5, duration: duration * 0.65, ease: 'power2.in' })
      .fromTo(inner.scale, { x: 1, y: 1, z: 1 }, { x: 1 + 0.1 * strength, y: 1 + 0.1 * strength, z: 1 + 0.1 * strength, duration: duration * 0.35, yoyo: true, repeat: 1, immediateRender: false }, 0);
    return tl;
  };
  return group;
}

/* ------------------------------------------------------------------ misc */

/** Pop an object in from scale 0 (reversible). */
export function popIn(obj, vars = {}) {
  const b = obj.userData.baseScale ?? new THREE.Vector3(1, 1, 1);
  return gsap.fromTo(obj.scale, { x: b.x * 0.001, y: b.y * 0.001, z: b.z * 0.001 }, { x: b.x, y: b.y, z: b.z, duration: 0.45, ease: 'back.out(2)', immediateRender: false, ...vars });
}

/** Start an object invisible (scale ≈ 0), remembering its real scale for popIn. */
export function hidden(obj) {
  obj.userData.baseScale = obj.scale.clone();
  obj.scale.multiplyScalar(0.001);
  return obj;
}

export function ring(radius, color = 0x334155, opacity = 0.6) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

export function v(x, y, z = 0) {
  return new THREE.Vector3(x, y, z);
}
