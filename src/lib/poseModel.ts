import { assetUrl } from "./assets";
import type { PosePoint } from "./motion";

export type PoseResult = { poseLandmarks?: PosePoint[] };
export type LocalPose = {
  setOptions: (options: {
    modelComplexity: number;
    smoothLandmarks: boolean;
    enableSegmentation: boolean;
    minDetectionConfidence: number;
    minTrackingConfidence: number;
  }) => void;
  onResults: (callback: (result: PoseResult) => void) => void;
  initialize: () => Promise<void>;
  send: (input: {
    image: HTMLVideoElement | HTMLCanvasElement;
  }) => Promise<void>;
  close: () => Promise<void>;
};
export type PoseConstructor = new (config: {
  locateFile: (file: string) => string;
}) => LocalPose;
declare global {
  interface Window {
    Pose?: PoseConstructor;
  }
}

let localPoseScript: Promise<PoseConstructor> | null = null;
export function loadLocalPose(): Promise<PoseConstructor> {
  if (window.Pose) return Promise.resolve(window.Pose);
  if (localPoseScript) return localPoseScript;
  localPoseScript = new Promise<PoseConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = assetUrl("pose/pose.js");
    script.async = true;
    script.onload = () => {
      if (window.Pose) resolve(window.Pose);
      else {
        localPoseScript = null;
        script.remove();
        reject(new Error("Local pose runtime is unavailable"));
      }
    };
    script.onerror = () => {
      localPoseScript = null;
      script.remove();
      reject(new Error("Cannot load local pose runtime"));
    };
    document.head.appendChild(script);
  });
  return localPoseScript;
}
