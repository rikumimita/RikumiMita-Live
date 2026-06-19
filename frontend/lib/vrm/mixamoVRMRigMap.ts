/**
 * Humanoid rig → VRM humanoid bone map, keyed by the BARE bone name (prefix stripped
 * by `bareBoneName()`). Supports two source conventions so any of the user's FBX work:
 *   - characters3d.com / VRoid:  `L_Upper_Arm`, `Upper_Chest`, `L_Thumb_Proximal`, …
 *   - Mixamo:                    `LeftArm`,     `Spine2`,      `LeftHandThumb1`,   …
 * Bones absent on a given VRM are skipped during retargeting.
 */
export const humanoidRigMap: Record<string, string> = {
  // ── spine / head ──
  Hips: "hips",
  Spine: "spine",
  Chest: "chest",
  Upper_Chest: "upperChest",
  Neck: "neck",
  Head: "head",
  // mixamo spine aliases
  Spine1: "chest",
  Spine2: "upperChest",

  // ── arms (characters3d/VRoid) ──
  L_Shoulder: "leftShoulder",
  L_Upper_Arm: "leftUpperArm",
  L_Lower_Arm: "leftLowerArm",
  L_Hand: "leftHand",
  R_Shoulder: "rightShoulder",
  R_Upper_Arm: "rightUpperArm",
  R_Lower_Arm: "rightLowerArm",
  R_Hand: "rightHand",
  // arms (mixamo)
  LeftShoulder: "leftShoulder",
  LeftArm: "leftUpperArm",
  LeftForeArm: "leftLowerArm",
  LeftHand: "leftHand",
  RightShoulder: "rightShoulder",
  RightArm: "rightUpperArm",
  RightForeArm: "rightLowerArm",
  RightHand: "rightHand",

  // ── legs (characters3d/VRoid) ──
  L_Upper_Leg: "leftUpperLeg",
  L_Lower_Leg: "leftLowerLeg",
  L_Foot: "leftFoot",
  L_Toes: "leftToes",
  R_Upper_Leg: "rightUpperLeg",
  R_Lower_Leg: "rightLowerLeg",
  R_Foot: "rightFoot",
  R_Toes: "rightToes",
  // legs (mixamo)
  LeftUpLeg: "leftUpperLeg",
  LeftLeg: "leftLowerLeg",
  LeftFoot: "leftFoot",
  LeftToeBase: "leftToes",
  RightUpLeg: "rightUpperLeg",
  RightLeg: "rightLowerLeg",
  RightFoot: "rightFoot",
  RightToeBase: "rightToes",

  // ── fingers (characters3d/VRoid) ──
  L_Thumb_Proximal: "leftThumbMetacarpal",
  L_Thumb_Intermediate: "leftThumbProximal",
  L_Thumb_Distal: "leftThumbDistal",
  L_Index_Proximal: "leftIndexProximal",
  L_Index_Intermediate: "leftIndexIntermediate",
  L_Index_Distal: "leftIndexDistal",
  L_Middle_Proximal: "leftMiddleProximal",
  L_Middle_Intermediate: "leftMiddleIntermediate",
  L_Middle_Distal: "leftMiddleDistal",
  L_Ring_Proximal: "leftRingProximal",
  L_Ring_Intermediate: "leftRingIntermediate",
  L_Ring_Distal: "leftRingDistal",
  L_Little_Proximal: "leftLittleProximal",
  L_Little_Intermediate: "leftLittleIntermediate",
  L_Little_Distal: "leftLittleDistal",
  R_Thumb_Proximal: "rightThumbMetacarpal",
  R_Thumb_Intermediate: "rightThumbProximal",
  R_Thumb_Distal: "rightThumbDistal",
  R_Index_Proximal: "rightIndexProximal",
  R_Index_Intermediate: "rightIndexIntermediate",
  R_Index_Distal: "rightIndexDistal",
  R_Middle_Proximal: "rightMiddleProximal",
  R_Middle_Intermediate: "rightMiddleIntermediate",
  R_Middle_Distal: "rightMiddleDistal",
  R_Ring_Proximal: "rightRingProximal",
  R_Ring_Intermediate: "rightRingIntermediate",
  R_Ring_Distal: "rightRingDistal",
  R_Little_Proximal: "rightLittleProximal",
  R_Little_Intermediate: "rightLittleIntermediate",
  R_Little_Distal: "rightLittleDistal",
  // fingers (mixamo)
  LeftHandThumb1: "leftThumbMetacarpal",
  LeftHandThumb2: "leftThumbProximal",
  LeftHandThumb3: "leftThumbDistal",
  LeftHandIndex1: "leftIndexProximal",
  LeftHandIndex2: "leftIndexIntermediate",
  LeftHandIndex3: "leftIndexDistal",
  LeftHandMiddle1: "leftMiddleProximal",
  LeftHandMiddle2: "leftMiddleIntermediate",
  LeftHandMiddle3: "leftMiddleDistal",
  LeftHandRing1: "leftRingProximal",
  LeftHandRing2: "leftRingIntermediate",
  LeftHandRing3: "leftRingDistal",
  LeftHandPinky1: "leftLittleProximal",
  LeftHandPinky2: "leftLittleIntermediate",
  LeftHandPinky3: "leftLittleDistal",
  RightHandThumb1: "rightThumbMetacarpal",
  RightHandThumb2: "rightThumbProximal",
  RightHandThumb3: "rightThumbDistal",
  RightHandIndex1: "rightIndexProximal",
  RightHandIndex2: "rightIndexIntermediate",
  RightHandIndex3: "rightIndexDistal",
  RightHandMiddle1: "rightMiddleProximal",
  RightHandMiddle2: "rightMiddleIntermediate",
  RightHandMiddle3: "rightMiddleDistal",
  RightHandRing1: "rightRingProximal",
  RightHandRing2: "rightRingIntermediate",
  RightHandRing3: "rightRingDistal",
  RightHandPinky1: "rightLittleProximal",
  RightHandPinky2: "rightLittleIntermediate",
  RightHandPinky3: "rightLittleDistal",
};

/** Strip a rig prefix (`mixamorig:`, `characters3dcom___`, `mixamorig`, …) → bare bone name. */
export function bareBoneName(name: string): string {
  if (name.includes("___")) return name.split("___").pop() as string;
  if (name.includes(":")) return name.split(":").pop() as string;
  if (name.startsWith("mixamorig")) return name.slice("mixamorig".length);
  return name;
}
