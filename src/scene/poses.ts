import type { Part } from '../data/faults';

type P3 = [number, number, number];
export type PoseName = 'closed' | 'parts' | 'roof' | Part;
/** Camera for a square frame. The page decides where that square sits on the screen. */
export interface Pose { cam: P3; at: P3; fov: number; explode: number; mark?: Part }

export const poses: Record<PoseName, Pose> = {
  closed: { cam: [-3.6, 2.6, 6.6], at: [0.02, 0.8, 0], fov: 17.5, explode: 0 },
  parts: { cam: [-3.4, 3.1, 8.8], at: [0.16, 1.3, 0], fov: 27, explode: 1 },
  /** Only for the still in the Tucson section. */
  roof: { cam: [-3.4, 6.2, 5], at: [0, 0.74, 0], fov: 19.5, explode: 0 },
  capacitor: { cam: [0, 1.45, 2.9], at: [0.27, 0.93, 0.35], fov: 23, explode: 0.45, mark: 'capacitor' },
  contactor: { cam: [0.05, 1.4, 2.7], at: [0.46, 0.92, 0.35], fov: 19, explode: 0.45, mark: 'contactor' },
  line: { cam: [0.1, 1.15, 3], at: [0.3, 0.42, 0.3], fov: 25, explode: 0.45, mark: 'line' },
  compressor: { cam: [-1, 1.35, 3.3], at: [-0.06, 0.6, 0], fov: 25, explode: 0.45, mark: 'compressor' },
  fan: { cam: [-1.7, 3.3, 4.4], at: [0, 1.62, 0], fov: 25, explode: 0.62, mark: 'fan' },
  coil: { cam: [-1.1, 2.5, 4.6], at: [0, 0.85, -0.1], fov: 25, explode: 0.62, mark: 'coil' },
};
