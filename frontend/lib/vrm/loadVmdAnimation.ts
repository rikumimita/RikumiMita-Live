import * as THREE from "three";
import { Parser } from "mmd-parser";
import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import { mmdVRMRigMap } from "./mmdVRMRigMap";

/**
 * Loads an MMD .vmd motion and retargets it onto a VRM humanoid.
 *
 * Approach:
 * 1. MMD→three.js handedness: negate X and Y of each quaternion.
 *    (Standard conversion used by three.js MMDLoader + XR Animator)
 * 2. Delta-from-rest: MMD bones rest in an A-pose (~35° arms down), VRM
 *    normalized humanoid rests in T-pose (identity). We extract the MOTION
 *    (delta from MMD rest) and apply it onto the VRM rest (identity).
 *    delta = mmdRest⁻¹ × keyframeQ; finalQ = identity × delta = delta.
 * 3. All bones (including legs) use FK retargeting. The VMD includes FK
 *    rotation data for leg bones (左足, 右足, 左ひざ, 右ひざ, 左足首, 右足首)
 *    in addition to IK targets. We use FK directly — simpler and more
 *    reliable than solving IK across coordinate systems.
 * 4. Center bone (センター) position drives the hips Y (crouch/jump).
 */
export async function loadVmdAnimation(url: string, vrm: VRM): Promise<THREE.AnimationClip> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch VMD: ${url}`);
  const buffer = await res.arrayBuffer();
  const vmd = new Parser().parseVmd(buffer);

  const byBone = new Map<string, { t: number; q: [number, number, number, number]; p?: [number, number, number] }[]>();
  for (const m of vmd.motions) {
    const arr = byBone.get(m.boneName) ?? [];
    arr.push({
      t: m.frameNum / 30,
      q: m.rotation as [number, number, number, number],
      p: m.position ? (m.position as [number, number, number]) : undefined,
    });
    byBone.set(m.boneName, arr);
  }

  // No handedness conversion needed — mmd-parser returns quaternions in
  // three.js convention (right-handed). VRM normalized humanoid bones are
  // also right-handed. Both use (x,y,z,w) with w as scalar.
  // The MMD model's rest pose is captured in frame-0 and subtracted via delta.
  const mmdToThree = (q: THREE.Quaternion) => { return q; }; // no-op

  const tracks: THREE.KeyframeTrack[] = [];
  const _q = new THREE.Quaternion();
  const _delta = new THREE.Quaternion();

  // VRM normalized humanoid bones are identity (T-pose) at rest. But the VRM
  // T-pose has arms straight out at 90° — the dance motion looks better if we
  // use a natural rest pose (arms at sides, ~70° down) as the VRM rest.
  // This way the delta is applied starting from a natural arm position.
  const _eo = new THREE.Euler();
  const vrmRestPerBone: Record<string, THREE.Quaternion> = {
    leftUpperArm: new THREE.Quaternion().setFromEuler(_eo.set(0, 0, THREE.MathUtils.degToRad(70))),
    rightUpperArm: new THREE.Quaternion().setFromEuler(_eo.set(0, 0, THREE.MathUtils.degToRad(-70))),
    leftLowerArm: new THREE.Quaternion().setFromEuler(_eo.set(THREE.MathUtils.degToRad(-8), 0, 0)),
    rightLowerArm: new THREE.Quaternion().setFromEuler(_eo.set(THREE.MathUtils.degToRad(-8), 0, 0)),
  };

  const debugBones = new Set<string>(); // empty = no debug
  let debugLogged = false;

  for (const [mmdBone, vrmBoneName] of Object.entries(mmdVRMRigMap)) {
    const arr = byBone.get(mmdBone);
    if (!arr || arr.length === 0) continue;
    const node = vrm.humanoid?.getNormalizedBoneNode(vrmBoneName as VRMHumanBoneName);
    if (!node) continue;
    arr.sort((a, b) => a.t - b.t);

    const mmdRest = new THREE.Quaternion(arr[0].q[0], arr[0].q[1], arr[0].q[2], arr[0].q[3]);
    mmdToThree(mmdRest);
    const mmdRestInv = mmdRest.clone().invert();

    if (debugBones.has(mmdBone)) {
      const e = new THREE.Euler().setFromQuaternion(mmdRest, "ZYX");
      console.log(`[VMD] ${mmdBone} -> ${vrmBoneName}: mmdRest (deg) =`,
        THREE.MathUtils.radToDeg(e.x).toFixed(1),
        THREE.MathUtils.radToDeg(e.y).toFixed(1),
        THREE.MathUtils.radToDeg(e.z).toFixed(1));
    }

    const times = new Float32Array(arr.length);
    const values = new Float32Array(arr.length * 4);

    for (let i = 0; i < arr.length; i++) {
      times[i] = arr[i].t;
      _q.set(arr[i].q[0], arr[i].q[1], arr[i].q[2], arr[i].q[3]);
      mmdToThree(_q);
      _delta.copy(mmdRestInv).multiply(_q);
      // Apply delta onto VRM rest (T-pose for most bones, natural arm pose for arms)
      const vr = vrmRestPerBone[vrmBoneName] ?? new THREE.Quaternion(); // identity for non-arm bones
      _q.copy(vr).multiply(_delta);
      _clampRotation(vrmBoneName, _q);

      if (debugBones.has(mmdBone) && i === Math.min(5, arr.length - 1)) {
        const e2 = new THREE.Euler().setFromQuaternion(_q, "ZYX");
        console.log(`[VMD] ${mmdBone} frame ${i} delta (deg) =`,
          THREE.MathUtils.radToDeg(e2.x).toFixed(1),
          THREE.MathUtils.radToDeg(e2.y).toFixed(1),
          THREE.MathUtils.radToDeg(e2.z).toFixed(1));
      }

      values[i * 4] = _q.x;
      values[i * 4 + 1] = _q.y;
      values[i * 4 + 2] = _q.z;
      values[i * 4 + 3] = _q.w;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values));
  }

  // Center bone → hips Y position (crouch/jump)
  const centerKeys = byBone.get("センター");
  const hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips");
  if (centerKeys && hipsNode) {
    const sorted = [...centerKeys].sort((a, b) => a.t - b.t);
    const tArr = new Float32Array(sorted.length);
    const pArr = new Float32Array(sorted.length * 3);
    const hipsRestPos = hipsNode.position.clone();
    sorted.forEach((k, i) => {
      tArr[i] = k.t;
      const py = k.p ? k.p[1] * 0.3 : 0;
      pArr[i * 3] = hipsRestPos.x;
      pArr[i * 3 + 1] = hipsRestPos.y + py;
      pArr[i * 3 + 2] = hipsRestPos.z;
    });
    tracks.push(new THREE.VectorKeyframeTrack(`${hipsNode.name}.position`, tArr, pArr));
  }

  const duration = vmd.motions.reduce((max, m) => Math.max(max, m.frameNum), 0) / 30 || 1;
  return new THREE.AnimationClip(`vmd_${url.split("/").pop()}`, duration, tracks);
}

const _clampE = new THREE.Euler();
function _clampRotation(vrmBoneName: string, q: THREE.Quaternion): void {
  const limits = AXIS_LIMITS[vrmBoneName];
  if (!limits) return;
  _clampE.setFromQuaternion(q, "ZYX");
  let changed = false;
  if (limits.x) { const cx = THREE.MathUtils.clamp(_clampE.x, limits.x[0], limits.x[1]); if (cx !== _clampE.x) { _clampE.x = cx; changed = true; } }
  if (limits.y) { const cy = THREE.MathUtils.clamp(_clampE.y, limits.y[0], limits.y[1]); if (cy !== _clampE.y) { _clampE.y = cy; changed = true; } }
  if (limits.z) { const cz = THREE.MathUtils.clamp(_clampE.z, limits.z[0], limits.z[1]); if (cz !== _clampE.z) { _clampE.z = cz; changed = true; } }
  if (changed) q.setFromEuler(_clampE);
}

const AXIS_LIMITS: Record<string, { x?: [number, number]; y?: [number, number]; z?: [number, number] }> = {
  // Upper arm: Z is the main rotation (down from T-pose). Left arm: 0° (T-pose) to 120° (down).
  // Right arm: -120° (down) to 0° (T-pose). This prevents arms from going through the body.
  leftUpperArm: { z: [THREE.MathUtils.degToRad(0), THREE.MathUtils.degToRad(120)], y: [THREE.MathUtils.degToRad(-45), THREE.MathUtils.degToRad(45)] },
  rightUpperArm: { z: [THREE.MathUtils.degToRad(-120), THREE.MathUtils.degToRad(0)], y: [THREE.MathUtils.degToRad(-45), THREE.MathUtils.degToRad(45)] },
  leftLowerArm: { x: [THREE.MathUtils.degToRad(-150), THREE.MathUtils.degToRad(10)] },
  rightLowerArm: { x: [THREE.MathUtils.degToRad(-10), THREE.MathUtils.degToRad(150)] },
  spine: { x: [THREE.MathUtils.degToRad(-30), THREE.MathUtils.degToRad(20)], y: [THREE.MathUtils.degToRad(-40), THREE.MathUtils.degToRad(40)] },
  chest: { x: [THREE.MathUtils.degToRad(-25), THREE.MathUtils.degToRad(15)] },
  neck: { x: [THREE.MathUtils.degToRad(-50), THREE.MathUtils.degToRad(50)], y: [THREE.MathUtils.degToRad(-60), THREE.MathUtils.degToRad(60)] },
  head: { x: [THREE.MathUtils.degToRad(-60), THREE.MathUtils.degToRad(60)], y: [THREE.MathUtils.degToRad(-70), THREE.MathUtils.degToRad(70)], z: [THREE.MathUtils.degToRad(-45), THREE.MathUtils.degToRad(45)] },
  // Legs: prevent hyperextension
  leftUpperLeg: { x: [THREE.MathUtils.degToRad(-90), THREE.MathUtils.degToRad(90)] },
  rightUpperLeg: { x: [THREE.MathUtils.degToRad(-90), THREE.MathUtils.degToRad(90)] },
  leftLowerLeg: { x: [THREE.MathUtils.degToRad(-10), THREE.MathUtils.degToRad(150)] },
  rightLowerLeg: { x: [THREE.MathUtils.degToRad(-150), THREE.MathUtils.degToRad(10)] },
};
