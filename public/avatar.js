// 3D avatar: hem VRM (VRoid) hem GLB (Ready Player Me tarzi, morph target'li) destekler.
// Dudak senkronu, goz kirpma, idle kafa hareketi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

// Harf -> genel agiz sekli sinifi (aa, ee, ih, oh, ou) + agirlik
function charToViseme(ch) {
  const c = ch.toLowerCase();
  if ('aâ'.includes(c)) return { exp: 'aa', w: 0.9 };
  if ('e'.includes(c)) return { exp: 'ee', w: 0.75 };
  if ('iıîy'.includes(c)) return { exp: 'ih', w: 0.7 };
  if ('oö'.includes(c)) return { exp: 'oh', w: 0.9 };
  if ('uüûw'.includes(c)) return { exp: 'ou', w: 0.85 };
  if ('bmp'.includes(c)) return null;                    // dudaklar kapali
  if ('fv'.includes(c)) return { exp: 'ih', w: 0.3 };
  if ('szçşcj'.includes(c)) return { exp: 'ih', w: 0.35 };
  if ('dtnlrkgğhqx'.includes(c)) return { exp: 'aa', w: 0.3 };
  return null; // bosluk, noktalama
}

const MOUTH_CLASSES = ['aa', 'ee', 'ih', 'oh', 'ou'];

// Genel sinif -> GLB (Oculus viseme) morph adi
const GLB_VISEME = { aa: 'viseme_aa', ee: 'viseme_E', ih: 'viseme_I', oh: 'viseme_O', ou: 'viseme_U' };

export class Avatar {
  constructor(canvas) {
    this.canvas = canvas;
    this.mode = null;             // 'vrm' | 'glb'
    this.vrm = null;
    this.morphMeshes = [];
    this.expWeights = {};
    this.speech = null;           // { timeFn, alignment }
    this.blinkTimer = 1.5;
    this.blinkPhase = -1;
    this.clock = new THREE.Clock();
    this.headBone = null;
    this.loaded = false;

    this._setupScene();
  }

  _setupScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    this.camera.position.set(0, 1.5, 1.0);
    this.camera.lookAt(0, 1.48, 0);

    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x303550, 1.2);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(0.6, 2.2, 1.5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x7a8cff, 0.7);
    rim.position.set(-1.2, 1.8, -1);
    this.scene.add(rim);

    this._resize();
    window.addEventListener('resize', () => this._resize());
    this.renderer.setAnimationLoop(() => this._tick());
  }

  _resize() {
    const w = this.canvas.clientWidth || this.canvas.parentElement.clientWidth;
    const h = this.canvas.clientHeight || this.canvas.parentElement.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async load(url) {
    const loader = new GLTFLoader();
    loader.register(parser => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(url);
    const vrm = gltf.userData.vrm;

    if (vrm) {
      // ---- VRM (VRoid tarzi) ----
      this.mode = 'vrm';
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      VRMUtils.rotateVRM0(vrm);
      this.vrm = vrm;
      this.scene.add(vrm.scene);
      this.headBone = vrm.humanoid?.getNormalizedBoneNode('head') || null;

      const relax = (side, sign) => {
        const upper = vrm.humanoid?.getNormalizedBoneNode(side + 'UpperArm');
        if (upper) upper.rotation.z = sign * 1.15;
        const lower = vrm.humanoid?.getNormalizedBoneNode(side + 'LowerArm');
        if (lower) lower.rotation.z = sign * 0.15;
      };
      relax('left', 1);
      relax('right', -1);
      this._frameHead(vrm.scene);
    } else {
      // ---- GLB (Ready Player Me tarzi, morph target'li) ----
      this.mode = 'glb';
      this.model = gltf.scene;
      this.scene.add(this.model);
      this.model.traverse(obj => {
        if (obj.isMesh && obj.morphTargetDictionary) this.morphMeshes.push(obj);
        if (obj.isBone && /head$/i.test(obj.name) && !this.headBone) this.headBone = obj;
      });
      if (this.morphMeshes.length === 0) {
        console.warn('Uyari: modelde morph target yok, dudak senkronu calismayacak.');
      }
      this._frameHead(this.model);
    }

    if (this.headBone) this.headBaseRot = this.headBone.rotation.clone();
    this.loaded = true;
  }

  // Kamerayi kafa hizasina otomatik cerceveleme (bas-omuz plani)
  _frameHead(root) {
    root.updateMatrixWorld(true);
    if (this.headBone) {
      const headPos = new THREE.Vector3();
      this.headBone.getWorldPosition(headPos);
      this.camera.position.set(0, headPos.y + 0.04, 0.9);
      this.camera.lookAt(0, headPos.y - 0.01, 0);
    }
  }

  // Agiz sekli uygula: mode'a gore VRM expression ya da GLB morph
  _applyMouth(cls, value) {
    if (this.mode === 'vrm') {
      this.vrm?.expressionManager?.setValue(cls, value);
    } else {
      const name = GLB_VISEME[cls];
      for (const mesh of this.morphMeshes) {
        const idx = mesh.morphTargetDictionary[name];
        if (idx !== undefined) mesh.morphTargetInfluences[idx] = value;
      }
    }
  }

  _applyBlink(value) {
    if (this.mode === 'vrm') {
      this.vrm?.expressionManager?.setValue('blink', value);
    } else {
      for (const mesh of this.morphMeshes) {
        for (const name of ['eyeBlinkLeft', 'eyeBlinkRight', 'eyesClosed']) {
          const idx = mesh.morphTargetDictionary[name];
          if (idx !== undefined) mesh.morphTargetInfluences[idx] = value;
        }
      }
    }
  }

  // Konusma baslat: timeFn = saniye cinsinden calan sesin konumu, alignment = ElevenLabs karakter zamanlamalari
  startSpeech(timeFn, alignment) {
    this.speech = { timeFn, alignment };
  }

  stopSpeech() {
    this.speech = null;
  }

  _currentSpeechViseme() {
    if (!this.speech || !this.speech.alignment) return null;
    const t = this.speech.timeFn();
    const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = this.speech.alignment;
    if (!characters?.length || t < 0 || t > ends[ends.length - 1]) return null;
    let lo = 0, hi = characters.length - 1, idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (t < starts[mid]) hi = mid - 1;
      else if (t > ends[mid]) lo = mid + 1;
      else { idx = mid; break; }
    }
    if (idx === -1) return null;
    return charToViseme(characters[idx]);
  }

  _tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    if (this.loaded) {
      // --- dudak senkronu: hedef agiz sekline yumusak gecis ---
      const target = this._currentSpeechViseme();
      for (const cls of MOUTH_CLASSES) {
        const goal = (target && target.exp === cls) ? target.w : 0;
        const cur = this.expWeights[cls] || 0;
        const next = cur + (goal - cur) * Math.min(1, dt * 22);
        this.expWeights[cls] = next;
        this._applyMouth(cls, next);
      }

      // --- goz kirpma ---
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkPhase < 0) {
        this.blinkPhase = 0;
        this.blinkTimer = 2 + Math.random() * 3.5;
      }
      if (this.blinkPhase >= 0) {
        this.blinkPhase += dt * 7;
        const w = this.blinkPhase < 0.5 ? this.blinkPhase * 2 : Math.max(0, 2 - this.blinkPhase * 2);
        this._applyBlink(Math.min(1, w));
        if (this.blinkPhase >= 1) { this._applyBlink(0); this.blinkPhase = -1; }
      }

      // --- idle: hafif kafa hareketi, konusurken daha canli ---
      if (this.headBone && this.headBaseRot) {
        const speaking = !!this.speech;
        const amp = speaking ? 0.045 : 0.02;
        this.headBone.rotation.x = this.headBaseRot.x + Math.sin(t * 0.9) * amp * 0.6;
        this.headBone.rotation.y = this.headBaseRot.y + Math.sin(t * 0.6 + 1.3) * amp;
        this.headBone.rotation.z = this.headBaseRot.z + Math.sin(t * 0.4 + 0.7) * amp * 0.4;
      }
      // hafif nefes alma
      const root = this.mode === 'vrm' ? this.vrm?.scene : this.model;
      if (root) root.position.y = Math.sin(t * 1.4) * 0.004;

      if (this.mode === 'vrm') this.vrm.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
