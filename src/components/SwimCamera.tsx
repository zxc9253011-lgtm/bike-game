import { useEffect, useRef, useState } from "react";
import { Camera, ScanLine } from "lucide-react";
import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { PalmCircle, type SwimHand, type SwimPair } from "../lib/swimming";

export type SwimTracking = SwimPair<boolean>;
type HandStrokes = SwimPair<SwimHand | null>;
const hands = ["left", "right"] as const;
const handNames: Record<SwimHand, string> = { left: "左手", right: "右手" };
const players = [0, 1] as const;
const colors = ["#d4ee94", "#91ddff"];
const looking = ["等候手掌", "等候手掌"] as const;
const opening = "正在開啟攝影機…";
const ready = "玩家 1 站左側，玩家 2 站右側。可先畫圈試試。";

export default function SwimCamera({ onFrame, onUnavailable, gestureEpoch }: {
  onFrame: (visible: SwimTracking, strokes: SwimTracking) => void;
  onUnavailable: () => void;
  gestureEpoch: { current: number };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const marker = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState(opening);
  const [aspect, setAspect] = useState(16 / 9);
  const [feedback, setFeedback] = useState<readonly [string, string]>(looking);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const view = video.current!;
    const canvas = marker.current!;
    const overlay = canvas.getContext("2d")!;
    const crops = players.map(() => document.createElement("canvas"));
    const contexts = crops.map((crop) => crop.getContext("2d")!);
    const circles = players.map(() => ({ left: new PalmCircle(), right: new PalmCircle() }));
    const lastStroke: HandStrokes = [null, null];
    const flashUntil = [-Infinity, -Infinity];
    const models: HandLandmarker[] = [];
    let active = true;
    let stream: MediaStream | undefined;
    let frame = 0;
    let lastFrame = -Infinity;
    let lastVideoTime = -1;
    let epoch = gestureEpoch.current;
    let previousFeedback: readonly [string, string] = looking;

    function release() {
      active = false;
      cancelAnimationFrame(frame);
      for (const track of stream?.getTracks() ?? []) {
        track.removeEventListener("ended", interrupted);
        track.stop();
      }
      view.srcObject = null;
      for (const model of models.splice(0)) model.close();
    }

    function fail(message: string) {
      if (!active) return;
      release();
      overlay.clearRect(0, 0, canvas.width, canvas.height);
      setFeedback(looking);
      setFailed(true);
      setStatus(message);
      onUnavailable();
    }

    function interrupted() {
      fail("攝影機已中斷，請重新連線後重試。");
    }

    function scan(now: number) {
      if (!active) return;
      frame = requestAnimationFrame(scan);
      if (now - lastFrame < 60 || view.readyState < 2 || view.currentTime === lastVideoTime) return;
      lastFrame = now;
      lastVideoTime = view.currentTime;
      if (epoch !== gestureEpoch.current) {
        circles.forEach((circles) => hands.forEach((hand) => circles[hand].reset()));
        flashUntil.fill(-Infinity);
        epoch = gestureEpoch.current;
      }
      const visible: SwimTracking = [false, false];
      const strokes: HandStrokes = [null, null];
      const labels: [string, string] = [...looking];
      const sourceWidth = view.videoWidth / 2;
      const sourceHeight = view.videoHeight;
      const scale = Math.min(1, 420 / Math.max(sourceWidth, sourceHeight));
      const width = Math.round(sourceWidth * scale);
      const height = Math.round(sourceHeight * scale);
      if (!width || !height) return;
      if (canvas.width !== width * 2 || canvas.height !== height) {
        canvas.width = width * 2;
        canvas.height = height;
        setAspect(view.videoWidth / sourceHeight);
      }
      overlay.clearRect(0, 0, canvas.width, canvas.height);
      try {
        for (const player of players) {
          const crop = crops[player];
          const context = contexts[player];
          const playerCircles = circles[player];
          if (crop.width !== width || crop.height !== height) {
            crop.width = width;
            crop.height = height;
            hands.forEach((hand) => playerCircles[hand].reset());
          }
          context.setTransform(-1, 0, 0, 1, width, 0);
          context.drawImage(view, (1 - player) * sourceWidth, 0, sourceWidth, sourceHeight, 0, 0, width, height);
          const result = models[player].detectForVideo(crop, now);
          const tracked = new Set<SwimHand>();
          result.landmarks.forEach((hand, index) => {
            // MediaPipe handedness is defined for a mirrored selfie image.
            const category = result.handedness[index]?.[0];
            const side = category?.categoryName === "Left" ? "left"
              : category?.categoryName === "Right" ? "right" : null;
            if (!side || !category || category.score < 0.62) return;
            const palm = [hand[0], hand[5], hand[9], hand[13], hand[17]];
            const x = palm.reduce((sum, point) => sum + point.x, 0) / palm.length;
            const y = palm.reduce((sum, point) => sum + point.y, 0) / palm.length;
            const size = Math.hypot((hand[0].x - hand[9].x) * width, (hand[0].y - hand[9].y) * height);
            if (size < Math.max(5, height * 0.017) || x <= 0.035 || x >= 0.965 || y <= 0.035 || y >= 0.965) return;
            tracked.add(side);
            if (playerCircles[side].update({ x: x * width, y: y * height, hand: size, time: now })) strokes[player] = side;
          });
          if (strokes[player]) {
            flashUntil[player] = now + 720;
            lastStroke[player] = strokes[player];
          }
          const live = hands.filter((side) => tracked.has(side) || !playerCircles[side].missing(now));
          visible[player] = live.length > 0;
          const complete = flashUntil[player] > now ? lastStroke[player] : null;
          if (complete) labels[player] = `${handNames[complete]}畫圈完成`;
          else if (tracked.size) labels[player] = `${[...tracked].map((side) => handNames[side]).join("、")}入鏡`;
          else if (visible[player]) labels[player] = "正在重新定位";
          for (const side of live) {
            const path = playerCircles[side].path.filter((point) => now - point.time <= 1400);
            const point = path.at(-1);
            if (!point) continue;
            const offset = player * width;
            overlay.globalAlpha = tracked.has(side) ? 1 : 0.38;
            overlay.strokeStyle = colors[player];
            overlay.fillStyle = colors[player];
            overlay.lineWidth = Math.max(2, height / 110);
            overlay.lineCap = "round";
            overlay.lineJoin = "round";
            overlay.beginPath();
            path.forEach((sample, index) => {
              if (index === 0) overlay.moveTo(offset + sample.x, sample.y);
              else overlay.lineTo(offset + sample.x, sample.y);
            });
            overlay.stroke();
            overlay.beginPath();
            overlay.arc(offset + point.x, point.y, Math.max(3.5, height / 80), 0, Math.PI * 2);
            overlay.fill();
            if (complete === side) {
              overlay.beginPath();
              overlay.arc(offset + point.x, point.y, height * 0.034, 0, Math.PI * 2);
              overlay.stroke();
            }
            overlay.globalAlpha = 1;
          }
        }
        if (labels[0] !== previousFeedback[0] || labels[1] !== previousFeedback[1]) {
          previousFeedback = labels;
          setFeedback(labels);
        }
        onFrame(visible, [strokes[0] !== null, strokes[1] !== null]);
      } catch {
        fail("手掌辨識已中斷，請重試攝影機。");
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
        for (const track of stream.getVideoTracks()) track.addEventListener("ended", interrupted);
        view.srcObject = stream;
        await view.play();
      } catch {
        fail("無法開啟攝影機，請確認裝置已連線並允許瀏覽器存取。");
        return;
      }

      if (!active) return;
      setStatus("正在載入手掌辨識…");
      try {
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
        setStatus(ready);
        frame = requestAnimationFrame(scan);
      } catch {
        fail("手掌辨識載入失敗，請檢查網路連線後重試。");
      }
    }

    void start();
    return release;
  }, [attempt, onFrame, onUnavailable, gestureEpoch]);

  return (
    <aside className="swim-camera" aria-label="游泳動作分析">
      <h2><Camera size={18} aria-hidden="true" /> 游泳動作分析</h2>
      <div className="swim-camera-frame" style={{ aspectRatio: aspect }}>
        <video ref={video} muted playsInline aria-label="鏡像攝影機畫面" />
        <canvas ref={marker} width={1} height={1} aria-hidden="true" />
        {players.map((player) => (
          <div key={player} className="swim-camera-side">
            <span>玩家 {player + 1}</span>
            <strong data-complete={feedback[player].endsWith("畫圈完成")}>
              <ScanLine size={14} aria-hidden="true" /> {feedback[player]}
            </strong>
          </div>
        ))}
      </div>
      <p role="status" className={status === ready ? "swim-camera-ready" : undefined}>{status}</p>
      {failed && <button onClick={() => {
        setFailed(false);
        setStatus(opening);
        setAttempt((value) => value + 1);
      }}>重試攝影機</button>}
    </aside>
  );
}
