declare module "mmd-parser" {
  export interface VmdBoneMotion {
    boneName: string;
    frameNum: number;
    position: [number, number, number];
    rotation: [number, number, number, number];
    interpolation?: number[];
  }
  export interface VmdMorph {
    morphName: string;
    frameNum: number;
    weight: number;
  }
  export interface Vmd {
    metadata: { magic: string; name: string; motionCount: number; morphCount: number };
    motions: VmdBoneMotion[];
    morphs: VmdMorph[];
    cameras: unknown[];
  }
  export class Parser {
    parseVmd(buffer: ArrayBuffer, leftToRight?: boolean): Vmd;
  }
}
