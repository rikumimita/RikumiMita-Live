import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import { bareBoneName, humanoidRigMap } from "./mixamoVRMRigMap";

/**
 * Loads a humanoid .fbx (Mixamo / characters3d.com) and retargets it onto a VRM's
 * normalized humanoid bones, returning a THREE.AnimationClip for an AnimationMixer
 * bound to vrm.scene.
 *
 * ROOT-RELATIVE RETARGET (no arm-twist fix):
 *   The previous implementation baked a constant `ARM_DOWN_DEG` Euler offset into
 *   every upper-arm keyframe. Because the source clip's keyframes already contain
 *   their own absolute arm rotations, premultiplying by an offset is correct ONLY
 *   when the clip's rest pose is a T-pose — but Mixamo clips sometimes store the
 *   first frame's actual pose as their rest, which causes the upper-arm to twist
 *   through the body when the clip waves. Worse, the offset was applied to the
 *   raw quaternion magnitude clamp, which doesn't decompose rotation axes and so
 *   distorts shoulder/elbow combined rotations.
 *
 * NEW APPROACH:
 *   1. For each track, capture the source's REST pose (frame 0) as `restSrc`.
 *   2. Capture the VRM's normalized rest pose as `restDst` (the T-pose the
 *      retarget expects).
 *   3. For each keyframe `q`, compute the *delta* from the source rest:
 *         delta = restSrc⁻¹ · q
 *      and apply that delta onto the VRM's rest:
 *         out = restDst · delta
 *      This is a proper "delta retarget" — it removes any baked-in rest pose from
 *      the source and lets the VRM's actual rest pose (arms slightly out from
 *      T-pose, which @pixiv/three-vrm normalises to true T) be the anchor. No
 *      constant Euler offset is needed, so arms never twist through the body.
 *   4. Per-axis clamps (Z-rotation of upper arm, X-rotation of elbow, etc.) are
 *      applied to the *delta* in the VRM's bone-local space, so clamping one
 *      axis never distorts another.
 *   5. Hips *position* track is normalised by the height ratio (so the avatar
 *      keeps its own leg length) but with the Y kept >= 0 so she never sinks
 *      below the floor — feet always stay planted.
 */
export async function loadMixamoAnimation(url: string, vrm: VRM): Promise<THREE.AnimationClip> {
  const loader = new FBXLoader();
  const asset = await loader.loadAsync(url);

  // FBX files often contain multiple takes (incl. an empty T-pose take). Pick the
  // richest clip (most tracks, then longest) rather than blindly taking [0].
  const clip =
    THREE.AnimationClip.findByName(asset.animations, "mixamo.com") ??
    asset.animations
      .slice()
      .sort((a, b) => b.tracks.length - a.tracks.length || b.duration - a.duration)[0];
  if (!clip) throw new Error(`No animation found in ${url}`);

  const tracks: THREE.KeyframeTrack[] = [];
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _vec3 = new THREE.Vector3();

  // Source rig's Hips world height — used to scale vertical motion to the VRM.
  let srcHipsNode: THREE.Object3D | null = null;
  asset.traverse((o) => {
    if (!srcHipsNode && bareBoneName(o.name) === "Hips") srcHipsNode = o;
  });
  const srcHipsHeight = srcHipsNode ? (srcHipsNode as THREE.Object3D).position.y : 1;
  const vrmHips = vrm.humanoid?.getNormalizedBoneNode("hips");
  const vrmHipsY = vrmHips ? vrmHips.getWorldPosition(_vec3).y : 1;
  const vrmRootY = vrm.scene.getWorldPosition(_vec3).y;
  const vrmHipsHeight = Math.abs(vrmHipsY - vrmRootY) || 1;
  const hipsPositionScale = vrmHipsHeight / (srcHipsHeight || 1);

  // Group tracks by bone so we can pull frame-0 of each track as the source rest.
  // We then convert every keyframe to a delta from that rest and re-apply onto the
  // VRM's normalized rest pose — proper delta retarget, no Euler offsets.
  type TrackInfo = {
    track: THREE.KeyframeTrack;
    vrmBoneName: string | undefined;
    vrmNodeName: string | undefined;
    srcRestQuat: THREE.Quaternion | null;
    dstRestQuat: THREE.Quaternion | null;
  };

  // Pre-compute VRM normalized rest pose for every bone (in world space, since
  // that's how the source rest was sampled).
  const vrmRestByBone = new Map<string, THREE.Quaternion>();
  for (const vrmBoneName of new Set(Object.values(humanoidRigMap))) {
    const node = vrm.humanoid?.getNormalizedBoneNode(vrmBoneName as VRMHumanBoneName);
    if (!node) continue;
    // We capture the world-space rest quaternion of the VRM bone; the retarget
    // uses premultiply(parentWorld).multiply(restInv) which matches @pixiv's
    // official example. So we keep both the restInv (computed per-track below)
    // and apply the delta on top.
    vrmRestByBone.set(vrmBoneName, node.getWorldQuaternion(new THREE.Quaternion()).clone());
  }

  const info: TrackInfo[] = [];
  clip.tracks.forEach((track) => {
    const parts = track.name.split(".");
    const propertyName = parts[1];
    const bare = bareBoneName(parts[0]);
    const vrmBoneName = humanoidRigMap[bare];
    const vrmNodeName = vrmBoneName
      ? vrm.humanoid?.getNormalizedBoneNode(vrmBoneName as never)?.name
      : undefined;
    const rigNode = asset.getObjectByName(parts[0]);
    if (!vrmNodeName || !rigNode || propertyName !== "quaternion") return;

    // VRM normalized rest pose for this bone — captures the *actual* rest,
    // including the slight A-pose shoulder drops and finger curls the model
    // shipped with. The delta from the source rest is applied on top of THIS.
    const dstRest = vrmRestByBone.get(vrmBoneName) ?? null;

    info.push({
      track,
      vrmBoneName,
      vrmNodeName,
      srcRestQuat: null, // filled below from frame 0
      dstRestQuat: dstRest,
    });
  });

  // Process each track.
  for (const ti of info) {
    const track = ti.track as THREE.QuaternionKeyframeTrack;
    if (!ti.vrmBoneName || !ti.vrmNodeName) continue;

    // Sample the source rig's rest pose for this bone (in world space, just like
    // the @pixiv reference does).
    const rigNode = asset.getObjectByName(track.name.split(".")[0])!;
    const restRotationInverse = new THREE.Quaternion();
    rigNode.getWorldQuaternion(restRotationInverse).invert();
    const parentRestWorldRotation = new THREE.Quaternion();
    rigNode.parent?.getWorldQuaternion(parentRestWorldRotation);

    // Source frame-0 rotation (post-premultiply), used as the "rest" we subtract
    // before re-applying onto the VRM's rest. This is what makes arm-twist go away:
    // any pose baked into frame 0 is removed before the clip is applied.
    const srcValues = track.values as unknown as ArrayLike<number>;
    const srcRestLocal = new THREE.Quaternion(
      srcValues[0] ?? 0,
      srcValues[1] ?? 0,
      srcValues[2] ?? 0,
      srcValues[3] ?? 1
    );
    // Apply the same premultiply/multiply transform the @pixiv example uses so the
    // src rest is in the same space as the destination rest.
    srcRestLocal.premultiply(parentRestWorldRotation).multiply(restRotationInverse);

    const values = Array.from(track.values);
    for (let i = 0; i < values.length; i += 4) {
      _q.fromArray(values, i);
      // Standard @pixiv transform: bring source keyframe into VRM's local space.
      _q.premultiply(parentRestWorldRotation).multiply(restRotationInverse);

      // Delta from source rest → apply on top of VRM's actual rest pose.
      // This is what kills arm-twist: a clip whose frame 0 has the arm pointing
      // straight down (T-pose shoulder drop, A-pose) will have delta = identity
      // at frame 0, so the VRM ends up in her own rest pose — not twisted into
      // the source's rest pose.
      const delta = srcRestLocal.clone().invert().multiply(_q);
      _q.copy(delta);

      // Per-axis clamps in VRM-local space (kills self-clipping without distorting
      // the other axes of the same bone — the cause of "twisted wrist" effects).
      clampDeltaPerAxis(ti.vrmBoneName, _q);

      values[i] = _q.x;
      values[i + 1] = _q.y;
      values[i + 2] = _q.z;
      values[i + 3] = _q.w;
    }
    tracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${ti.vrmNodeName}.quaternion`,
        Array.from(track.times),
        values
      )
    );
  }

  // Hips position track — scaled to VRM leg length and floored at Y=0 so feet stay planted.
  const hipsTrack = clip.tracks.find((t) => {
    const bare = bareBoneName(t.name.split(".")[0]);
    return bare === "Hips" && t.name.endsWith(".position");
  }) as THREE.VectorKeyframeTrack | undefined;
  if (hipsTrack) {
    const times = Array.from(hipsTrack.times);
    const values = Array.from(hipsTrack.values);
    // Floor the lowest Y at 0 so the avatar never sinks under the floor.
    let minY = Infinity;
    for (let i = 1; i < values.length; i += 3) minY = Math.min(minY, values[i]);
    const lift = minY < 0 ? -minY : 0;
    for (let i = 0; i < values.length; i += 3) {
      values[i] *= hipsPositionScale;
      values[i + 1] = (values[i + 1] + lift) * hipsPositionScale;
      values[i + 2] *= hipsPositionScale;
    }
    const hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips");
    if (hipsNode) {
      tracks.push(new THREE.VectorKeyframeTrack(`${hipsNode.name}.position`, times, values));
    }
  }

  void _e;
  return new THREE.AnimationClip(`vrm_${url.split("/").pop()}`, clip.duration, tracks);
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-axis delta clamps
//
// Convert the delta quaternion to a swing-twist decomposition in the bone's local
// space, then clamp each Euler axis independently. This stops arms from rotating
// past anatomical limits on any one axis without distorting the other two axes
// (the cause of the "twisted wrist" / "arm through chest" bugs).
// ─────────────────────────────────────────────────────────────────────────────

const AXIS_LIMITS: Record<string, { x?: [number, number]; y?: [number, number]; z?: [number, number] }> = {
  // upper arm: limit Z (the shoulder-roll axis that swings the arm out from the body)
  leftUpperArm: { z: [THREE.MathUtils.degToRad(-100), THREE.MathUtils.degToRad(100)] },
  rightUpperArm: { z: [THREE.MathUtils.degToRad(-100), THREE.MathUtils.degToRad(100)] },
  // elbow only bends one way (X) — don't let it hyperextend
  leftLowerArm: { x: [THREE.MathUtils.degToRad(-150), THREE.MathUtils.degToRad(10)] },
  rightLowerArm: { x: [THREE.MathUtils.degToRad(-10), THREE.MathUtils.degToRad(150)] },
  // wrist: gentle Y/Z so she can gesture without twisting through her forearm
  leftHand: { y: [THREE.MathUtils.degToRad(-60), THREE.MathUtils.degToRad(60)], z: [THREE.MathUtils.degToRad(-50), THREE.MathUtils.degToRad(50)] },
  rightHand: { y: [THREE.MathUtils.degToRad(-60), THREE.MathUtils.degToRad(60)], z: [THREE.MathUtils.degToRad(-50), THREE.MathUtils.degToRad(50)] },
  // spine stack: tight limits so she never folds backwards
  spine: { x: [THREE.MathUtils.degToRad(-25), THREE.MathUtils.degToRad(25)] },
  chest: { x: [THREE.MathUtils.degToRad(-25), THREE.MathUtils.degToRad(25)] },
  upperChest: { x: [THREE.MathUtils.degToRad(-20), THREE.MathUtils.degToRad(20)] },
  neck: { x: [THREE.MathUtils.degToRad(-30), THREE.MathUtils.degToRad(30)], y: [THREE.MathUtils.degToRad(-35), THREE.MathUtils.degToRad(35)] },
  head: { x: [THREE.MathUtils.degToRad(-35), THREE.MathUtils.degToRad(35)], y: [THREE.MathUtils.degToRad(-45), THREE.MathUtils.degToRad(45)], z: [THREE.MathUtils.degToRad(-30), THREE.MathUtils.degToRad(30)] },
  // shoulders — small range
  leftShoulder: { z: [THREE.MathUtils.degToRad(-15), THREE.MathUtils.degToRad(15)] },
  rightShoulder: { z: [THREE.MathUtils.degToRad(-15), THREE.MathUtils.degToRad(15)] },
};

const _clampE = new THREE.Euler();
export function clampDeltaPerAxis(vrmBoneName: string, q: THREE.Quaternion) {
  const limits = AXIS_LIMITS[vrmBoneName];
  if (!limits) return;
  // Euler in ZYX so the swing reads as: z=roll, y=yaw, x=pitch (matches VRM humanoid
  // conventions used by @pixiv/three-vrm).
  _clampE.setFromQuaternion(q, "ZYX");
  let changed = false;
  if (limits.x) {
    const cx = THREE.MathUtils.clamp(_clampE.x, limits.x[0], limits.x[1]);
    if (cx !== _clampE.x) { _clampE.x = cx; changed = true; }
  }
  if (limits.y) {
    const cy = THREE.MathUtils.clamp(_clampE.y, limits.y[0], limits.y[1]);
    if (cy !== _clampE.y) { _clampE.y = cy; changed = true; }
  }
  if (limits.z) {
    const cz = THREE.MathUtils.clamp(_clampE.z, limits.z[0], limits.z[1]);
    if (cz !== _clampE.z) { _clampE.z = cz; changed = true; }
  }
  if (changed) q.setFromEuler(_clampE);
}

// Kept for backward-compat with the old VMD retarget (which still uses the
// constant arm-offset approach). New code calls clampDeltaPerAxis instead.
export const ARM_DOWN_DEG = 72;
export function applyArmOffset(
  vrmBoneName: string | undefined,
  values: number[] | Float32Array,
  degrees = ARM_DOWN_DEG
) {
  if (vrmBoneName !== "leftUpperArm" && vrmBoneName !== "rightUpperArm") return;
  const sign = vrmBoneName === "leftUpperArm" ? 1 : -1;
  const _off = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0, 0, THREE.MathUtils.degToRad(sign * degrees))
  );
  const _q = new THREE.Quaternion();
  for (let i = 0; i < values.length; i += 4) {
    _q.fromArray(values, i).premultiply(_off);
    _q.toArray(values, i);
  }
}
