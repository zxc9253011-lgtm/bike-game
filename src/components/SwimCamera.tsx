import { useEffect, useRef, useState } from "react";
import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { PalmCircle } from "../lib/swimming";

export type SwimPlayer = 0 | 1;
export type SwimTracking = [boolean, boolean];
const players = [0, 1] as const;

export default function SwimCamera({ onFrame, onUnavailable, gestureEpoch }: {
  onFrame: (visible: SwimTracking, strokes: SwimTracking) => void;
  onUnavailable: () => void;
  gestureEpoch: { current: number };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const marker = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState("正在啟動攝影機與手掌辨識…");
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const view = video.current!;
    const overlay = marker.current!.getContext("2d")!;
    const crops = players.map(() => document.createElement("canvas"));
    const circles = players.map(() => new PalmCircle());
    const models: HandLandmarker[] = [];
    let active = true;
    let stream: MediaStream | undefined;
    let frame = 0;
    let lastFrame = -Infinity;
    let lastVideoTime = -1;
    let epoch = gestureEpoch.current;

    function release() {
      active = false;
      cancelAnimationFrame(frame);
      for (const track of stream?.getTracks() ?? []) {
        track.removeEventListener("ended", fail);
        track.stop();
      }
      view.srcObject = null;
      for (const model of models.splice(0)) model.close();
    }

    function fail() {
      if (!active) return;
      release();
      overlay.clearRect(0, 0, 640, 360);
      setFailed(true);
      setStatus("攝影機或手掌辨識無法啟動，請檢查權限後重試。");
      onUnavailable();
    }

    function scan(now: number) {
      if (!active) return;
      frame = requestAnimationFrame(scan);
      if (now - lastFrame < 65 || view.readyState < 2 || view.currentTime === lastVideoTime) return;
      lastFrame = now;
      lastVideoTime = view.currentTime;
      if (epoch !== gestureEpoch.current) {
        circles.forEach((circle) => circle.reset());
        epoch = gestureEpoch.current;
      }
      const visible: SwimTracking = [false, false];
      const strokes: SwimTracking = [false, false];
      const width = Math.floor(view.videoWidth / 2);
      const height = view.videoHeight;
      overlay.clearRect(0, 0, 640, 360);
      try {
        for (const player of players) {
          const crop = crops[player];
          if (crop.width !== width || crop.height !== height) {
            crop.width = width;
            crop.height = height;
            circles[player].reset();
          }
          const context = crop.getContext("2d")!;
          context.setTransform(-1, 0, 0, 1, width, 0);
          context.drawImage(view, (1 - player) * width, 0, width, height, 0, 0, width, height);
          const hand = models[player].detectForVideo(crop, now).landmarks[0];
          if (!hand) {
            circles[player].reset();
            continue;
          }
          const palm = [hand[0], hand[5], hand[9], hand[13], hand[17]];
          const x = palm.reduce((sum, point) => sum + point.x, 0) / palm.length;
          const y = palm.reduce((sum, point) => sum + point.y, 0) / palm.length;
          const size = Math.hypot((hand[0].x - hand[9].x) * width, (hand[0].y - hand[9].y) * height);
          if (size < 8 || x < 0.03 || x > 0.97 || y < 0.03 || y > 0.97) {
            circles[player].reset();
            continue;
          }
          visible[player] = true;
          strokes[player] = circles[player].update({ x: x * width, y: y * height, hand: size, time: now });
          overlay.beginPath();
          overlay.fillStyle = player === 0 ? "#d4ee94" : "#8dcaff";
          overlay.arc((player + x) * 320, y * 360, 6, 0, Math.PI * 2);
          overlay.fill();
        }
        onFrame(visible, strokes);
      } catch {
        fail();
      }
    }

    async function start() {
      try {
        const incoming = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" },
        });
        if (!active) {
          incoming.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = incoming;
        for (const track of stream.getVideoTracks()) track.addEventListener("ended", fail);
        view.srcObject = stream;
        await view.play();
        const { createHandModel } = await import("../lib/handModel");
        for (const player of players) {
          if (!active) return;
          const model = await createHandModel();
          if (!active) {
            model.close();
            return;
          }
          models[player] = model;
        }
        setStatus("玩家 1 在畫面左半邊，玩家 2 在右半邊。");
        frame = requestAnimationFrame(scan);
      } catch {
        fail();
      }
    }

    void start();
    return release;
  }, [attempt, onFrame, onUnavailable, gestureEpoch]);

  return (
    <aside className="swim-camera" aria-label="手掌偵測">
      <div className="swim-camera-frame">
        <video ref={video} muted playsInline aria-label="鏡像攝影機畫面" />
        <canvas ref={marker} width={640} height={360} aria-hidden="true" />
        <span>玩家 1</span><span>玩家 2</span>
      </div>
      <p role="status">{status}</p>
      {failed && <button onClick={() => {
        setFailed(false);
        setStatus("正在啟動攝影機與手掌辨識…");
        setAttempt((value) => value + 1);
      }}>重試攝影機</button>}
    </aside>
  );
}
