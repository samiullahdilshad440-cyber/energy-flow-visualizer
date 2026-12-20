import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const HOME = new THREE.Vector3(0, 2.2, 15.5);
const TARGET = new THREE.Vector3(0, 0.4, 0);

/** Owns the renderer, camera, lights and render loop. Chapters draw into `stage.group`. */
export class Stage {
  constructor(container) {
    this.container = container;

    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: true }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x060a13);
    scene.fog = new THREE.Fog(0x060a13, 20, 42);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.copy(HOME);

    const controls = (this.controls = new OrbitControls(this.camera, renderer.domElement));
    controls.target.copy(TARGET);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 30;

    scene.add(new THREE.AmbientLight(0x8ea2c8, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(5, 8, 10);
    scene.add(key);
    const rim = new THREE.PointLight(0x6d5dfc, 40, 30);
    rim.position.set(-8, 4, -6);
    scene.add(rim);

    const grid = new THREE.GridHelper(60, 60, 0x1b2540, 0x0e1526);
    grid.position.y = -4.4;
    scene.add(grid);
    scene.add(makeDust());

    this.root = new THREE.Group();
    scene.add(this.root);
    this.group = new THREE.Group();
    this.root.add(this.group);

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.4, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.updaters = new Set();
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this.resize();

    this.tick = (time) => {
      for (const fn of this.updaters) fn(time);
      controls.update();
      this.composer.render();
    };
    gsap.ticker.add(this.tick);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Keep the scene clear of the text panel on wide screens.
    this.root.position.x = w > 900 ? 3.4 : 0;
    this.root.scale.setScalar(w / h < 1.1 ? 0.7 : 1);
  }

  /** Remove the previous chapter's objects and give the next chapter an empty group. */
  reset() {
    this.updaters.clear();
    this.root.remove(this.group);
    disposeTree(this.group);
    this.group = new THREE.Group();
    this.root.add(this.group);
    gsap.to(this.camera.position, { x: HOME.x, y: HOME.y, z: HOME.z, duration: 1.2, ease: 'power2.inOut' });
    gsap.to(this.controls.target, { x: TARGET.x, y: TARGET.y, z: TARGET.z, duration: 1.2, ease: 'power2.inOut' });
    return this.group;
  }

  /** Run fn(time) every frame until the chapter changes. */
  every(fn) {
    this.updaters.add(fn);
  }

  dispose() {
    gsap.ticker.remove(this.tick);
    window.removeEventListener('resize', this.resize);
    disposeTree(this.scene);
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function makeDust() {
  const n = 600;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 60;
    pos[i * 3 + 1] = (Math.random() - 0.3) * 30;
    pos[i * 3 + 2] = -8 - Math.random() * 25;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x3b4a6b, size: 0.06 }));
}

export function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.dispose();
    }
  });
}
