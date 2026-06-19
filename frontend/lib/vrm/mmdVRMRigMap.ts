/**
 * MMD (Japanese) bone names → VRM humanoid bones. Used to retarget VMD dance motion
 * onto the VRM.
 *
 * The previous version INTENTIONALLY did not map leg / lower-body bones, because
 * MMD drives legs via foot-IK (足IK / ひざIK) which the old retarget didn't solve.
 * Retargeting FK leg rotations directly made the model bend / kick chaotically.
 *
 * The new loadVmdAnimation.ts solves a 2-bone IK from MMD's 足ＩＫ target positions,
 * so the leg *FK* bones are NOT in this map — the IK solver writes the upper/lower
 * leg quaternion tracks directly. Finger bones are mapped normally (MMD fingers are
 * local-FK and tiny, so no IK is needed).
 */
export const mmdVRMRigMap: Record<string, string> = {
  "上半身": "spine",
  "上半身2": "chest",
  "首": "neck",
  "頭": "head",
  "左肩": "leftShoulder",
  "左腕": "leftUpperArm",
  "左ひじ": "leftLowerArm",
  "左手首": "leftHand",
  "右肩": "rightShoulder",
  "右腕": "rightUpperArm",
  "右ひじ": "rightLowerArm",
  "右手首": "rightHand",
  // Leg FK bones — the VMD includes both IK targets AND FK rotations for legs.
  // We use FK directly (same delta-from-rest approach as upper body) because
  // it's simpler and more reliable than trying to solve IK in a different
  // coordinate system. The FK data represents the resolved leg pose.
  "下半身": "hips",
  "左足": "leftUpperLeg",
  "左ひざ": "leftLowerLeg",
  "左足首": "leftFoot",
  "右足": "rightUpperLeg",
  "右ひざ": "rightLowerLeg",
  "右足首": "rightFoot",
  // fingers (best-effort)
  "左親指１": "leftThumbProximal",
  "左親指２": "leftThumbDistal",
  "左人指１": "leftIndexProximal",
  "左人指２": "leftIndexIntermediate",
  "左人指３": "leftIndexDistal",
  "左中指１": "leftMiddleProximal",
  "左中指２": "leftMiddleIntermediate",
  "左中指３": "leftMiddleDistal",
  "左薬指１": "leftRingProximal",
  "左薬指２": "leftRingIntermediate",
  "左薬指３": "leftRingDistal",
  "左小指１": "leftLittleProximal",
  "左小指２": "leftLittleIntermediate",
  "左小指３": "leftLittleDistal",
  "右親指１": "rightThumbProximal",
  "右親指２": "rightThumbDistal",
  "右人指１": "rightIndexProximal",
  "右人指２": "rightIndexIntermediate",
  "右人指３": "rightIndexDistal",
  "右中指１": "rightMiddleProximal",
  "右中指２": "rightMiddleIntermediate",
  "右中指３": "rightMiddleDistal",
  "右薬指１": "rightRingProximal",
  "右薬指２": "rightRingIntermediate",
  "右薬指３": "rightRingDistal",
  "右小指１": "rightLittleProximal",
  "右小指２": "rightLittleIntermediate",
  "右小指３": "rightLittleDistal",
};

// MMD bone name aliases — different motion files use ＩＫ (full-width) vs IK (ascii).
export const MMD_IK_BONE_ALIASES = {
  leftFoot: ["左足ＩＫ", "左足IK"],
  rightFoot: ["右足ＩＫ", "右足IK"],
  leftKnee: ["左ひざＩＫ", "左ひざIK"],
  rightKnee: ["右ひざＩＫ", "右ひざIK"],
  center: ["センター"],
  groove: ["グルーブ"],
  root: ["全ての親"],
} as const;

/** The bone that carries the body's rotation (pelvis tilt). */
export const MMD_LOWER_BODY = "下半身";
/** Bones that carry root translation (we sum their position onto hips). */
export const MMD_CENTER_BONES = ["センター", "グルーブ", "全ての親"];
