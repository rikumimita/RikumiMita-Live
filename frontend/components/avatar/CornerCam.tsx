"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { useStore } from "@/lib/store/useStore";

/**
 * Streamer-style corner inset cam — a small (240×180) facecam-style box in the
 * bottom-right of the screen. Renders a SECOND VRMAvatar scene locked to the
 * "corner" preset so chat can always see Rikumi's face close-up, even when the
 * main cam is on full-body.
 *
 * The inset only renders when:
 *   - The main cam is NOT already on "corner" (no double-render)
 *   - Free-cam is OFF
 *   - She's not dancing (dances need the full screen)
 *
 * The inset cam shares gaze + emotion state with the main avatar but renders its
 * own three.js scene + animation loop. This is more GPU-expensive than compositing
 * a single scene, but it gives us independent framing + lighting + zoom for the
 * facecam, which is the streamer-cam pattern popular VTubers use.
 */
export default function CornerCam() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const vrmUrl = useStore((s) => s.vrmUrl);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 4 / 3, 0.1, 50);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x665577, 1.0));
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(1, 2, 2.5);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0xff7eb6, 0.4);
    rim.position.set(-2, 1, -2);
    scene.add(rim);

    const clock = new THREE.Clock();
    const _e = new THREE.Euler();
    const lookTarget = new THREE.Object3D();
    scene.add(lookTarget);

    let vrm: VRM | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let aaCur = 0;
    let blinkW = 0;
    let nextBlink = 2 + Math.random() * 3;
    let blinkPhase = 0;
    const sacc = { x: 0, y: 0, tx: 0, ty: 0, next: 0 };

    function resize() {
      const w = container!.clientWidth || 1;
      const h = container!.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    async function loadVrm(url: string) {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(url);
      const newVrm = gltf.userData.vrm as VRM;
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      VRMUtils.rotateVRM0(newVrm);
      newVrm.scene.traverse((o) => (o.frustumCulled = false));
      if (newVrm.lookAt) newVrm.lookAt.target = lookTarget;
      if (vrm) {
        scene.remove(vrm.scene);
        VRMUtils.deepDispose(vrm.scene);
      }
      vrm = newVrm;
      mixer = new THREE.AnimationMixer(vrm.scene);
      scene.add(vrm.scene);
      // Position camera CENTERED on her head/shoulders — no horizontal offset.
      const head = vrm.humanoid?.getNormalizedBoneNode("head");
      const headY = head ? head.getWorldPosition(new THREE.Vector3()).y : 1.4;
      camera.position.set(0, headY - 0.05, 1.15);
      camera.lookAt(0, headY - 0.05, 0);
    }

    void loadVrm(vrmUrl).catch((e) => {
      console.error("CornerCam VRM load failed", e);
      setFailed(true);
    });

    const setBone = (name: string, x: number, y: number, z: number) => {
      const n = vrm?.humanoid?.getNormalizedBoneNode(name as never);
      if (n) n.quaternion.setFromEuler(_e.set(x, y, z));
    };

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const delta = clock.getDelta();
      const t = clock.elapsedTime;
      const st = useStore.getState();
      if (mixer) mixer.update(delta);

      if (vrm) {
        // Procedural idle pose for the inset (head + shoulders only — body is off-frame).
        const breath = Math.sin(t * 1.5);
        const sway = Math.sin(t * 0.6);
        setBone("spine", 0, deg(sway * 0.8), 0);
        setBone("chest", deg(breath * 0.4), 0, 0);
        setBone("neck", deg(-1 + breath * 0.4), deg(sway * 0.9), 0);
        setBone("head", deg(breath * 0.5), deg(sway * 1.1), deg(sway * 0.5));

        const em = vrm.expressionManager;
        if (em) {
          const w = EMOTION_MAP[st.emotion] ?? {};
          const damp = st.speaking ? 0.45 : 1;
          em.setValue("happy", (w.happy ?? 0) * damp);
          em.setValue("angry", w.angry ?? 0);
          em.setValue("sad", w.sad ?? 0);
          em.setValue("surprised", w.surprised ?? 0);
          em.setValue("relaxed", 0);
          const aaTarget = st.speaking ? (st.viseme === 2 ? 0.9 : st.viseme === 1 ? 0.5 : 0.06) : 0;
          aaCur += (aaTarget - aaCur) * 0.4;
          em.setValue("aa", aaCur);
          if (t > nextBlink && blinkPhase === 0) blinkPhase = 1;
          if (blinkPhase > 0) {
            blinkPhase += delta * 9;
            blinkW = Math.sin(Math.min(Math.PI, (blinkPhase - 1) * Math.PI));
            if (blinkPhase >= 2) {
              blinkPhase = 0;
              blinkW = 0;
              nextBlink = t + 2 + Math.random() * 4;
            }
          }
          em.setValue("blink", blinkW);
        }

        // Gaze target tracks the cursor (so the inset cam also makes eye contact).
        if (t > sacc.next) {
          sacc.tx = (Math.random() - 0.5) * 0.5;
          sacc.ty = (Math.random() - 0.5) * 0.3;
          sacc.next = t + 0.7 + Math.random() * 2.2;
        }
        sacc.x += (sacc.tx - sacc.x) * 0.12;
        sacc.y += (sacc.ty - sacc.y) * 0.12;
        const gx = Math.max(-1.2, Math.min(1.2, st.gaze.x + sacc.x));
        const gy = Math.max(-1, Math.min(1, st.gaze.y + sacc.y));
        lookTarget.position.set(camera.position.x + gx * 0.4, camera.position.y - gy * 0.3, camera.position.z);

        vrm.update(delta);
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [vrmUrl]);

  if (failed) return null;

  return (
    <div className="pointer-events-none absolute bottom-4 right-4 z-30">
      <div className="glass overflow-hidden rounded-2xl shadow-2xl ring-1 ring-ui-pink/30">
        {/* Header strip — streamer facecam label */}
        <div className="flex items-center justify-between bg-ui-pink/15 px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide text-ui-pink">
          <span>● Rikumi Cam</span>
        </div>
        <div ref={containerRef} className="h-[180px] w-[240px]" />
      </div>
    </div>
  );
}

const deg = THREE.MathUtils.degToRad;

// Subset of the emotion→expression map; same values as the main VRMAvatar.
const EMOTION_MAP: Record<string, { happy?: number; angry?: number; sad?: number; surprised?: number }> = {
  happy: { happy: 1 },
  excited: { happy: 1, surprised: 0.15 },
  grateful: { happy: 0.45 },
  tender: {},
  shy: { happy: 0.25 },
  thinking: {},
  sad: { sad: 0.9 },
  goth: { angry: 0.35 },
  surprised: { surprised: 1 },
  playful: { happy: 0.8 },
};
