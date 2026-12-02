import { useEffect, useRef, useState } from "react";
import { assetUrl } from "../lib/assets";
import { MAX_MARKET_GAP_MS, seatedHands, type Lift } from "../lib/marketMotion";
import { loadLocalPose, type LocalPose } from "../lib/poseModel";
import { poseDeadline } from "../lib/tracking";

export default function MarketCamera({ preview, onFrame }: {
  preview: boolean;
  onFrame: (lift: Lift | null, time: number) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const receive = useRef(onFrame);
  receive.current = onFrame;
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("正在開啟攝影機…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const view = video.current!;
    let active = true;
    let stream: MediaStream | undefined;
    let model: LocalPose | undefined;
    let operation: Promise<void> | undefined;
    let frame = 0;
    let watchdog = 0;
    let lastCapture = -Infinity;
    let lastVideoTime = -1;
    let lastResult = -Infinity;

    function release() {
      active = false;
      cancelAnimationFrame(frame);
      window.clearInterval(watchdog);
      for (const track of stream?.getTracks() ?? []) {
        track.removeEventListener("ended", disconnected);
        track.stop();
      }
      view.srcObject = null;
      const retired = model;
      model = undefined;
      if (retired) void Promise.resolve(operation).catch(() => undefined)
        .then(() => retired.close()).catch(() => undefined);
    }

    function fail(message: string) {
      if (!active) return;
      release();
      receive.current(null, performance.now());
      setStatus(message);
      setFailed(true);
    }
    function disconnected() {
      fail("攝影機已中斷。請確認連線後重試。");
    }

    async function scan(now: number) {
      if (!active || !model) return;
      if (view.readyState >= 2 && view.currentTime !== lastVideoTime && now - lastCapture >= 65) {
        lastVideoTime = view.currentTime;
        lastCapture = now;
        try {
          operation = model.send({ image: view });
          await poseDeadline(operation, 6000, "動作辨識已逾時。請重試攝影機。");
          operation = undefined;
        } catch {
          fail("動作辨識已中斷。請重試攝影機。");
          return;
        }
      }
      if (active) frame = requestAnimationFrame((time) => void scan(time));
    }

    async function start() {
      try {
        const incoming = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        });
        if (!active) {
          incoming.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = incoming;
        stream.getVideoTracks().forEach((track) => track.addEventListener("ended", disconnected));
        view.srcObject = stream;
        await view.play();
      } catch {
        fail("無法開啟攝影機。請確認連線並允許瀏覽器存取。");
        return;
      }
      if (!active) return;
      setStatus("正在載入動作辨識…");
      try {
        const Pose = await poseDeadline(loadLocalPose(), 15000, "辨識模型載入逾時");
        if (!active) return;
        model = new Pose({ locateFile: (file) => assetUrl(`pose/${file}`) });
        model.setOptions({
          modelComplexity: 0, smoothLandmarks: true, enableSegmentation: false,
          minDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
        });
        model.onResults(({ poseLandmarks }) => {
          if (!active) return;
          lastResult = performance.now();
          receive.current(seatedHands(poseLandmarks, view.videoWidth / view.videoHeight), lastResult);
        });
        operation = model.initialize();
        await poseDeadline(operation, 20000, "辨識模型啟動逾時");
        operation = undefined;
        if (!active) return;
        setStatus("請坐在畫面中央，讓雙肩和雙手都入鏡。");
        lastResult = performance.now();
        watchdog = window.setInterval(() => {
          if (performance.now() - lastResult > MAX_MARKET_GAP_MS) receive.current(null, performance.now());
        }, 160);
        frame = requestAnimationFrame((time) => void scan(time));
      } catch {
        fail("辨識模型載入失敗。請重試攝影機。");
      }
    }

    void start();
    return release;
  }, [attempt]);

  return (
    <div className={preview ? "market-camera" : "market-camera market-camera-quiet"}>
      <div className="market-camera-preview">
        <video ref={video} muted playsInline aria-label="鏡像攝影機預覽" />
        {preview && <span aria-hidden="true" />}
      </div>
      {(preview || failed) && <p role="status">{status}</p>}
      {failed && <button onClick={() => {
        setFailed(false);
        setStatus("正在開啟攝影機…");
        setAttempt((value) => value + 1);
      }}>重試攝影機</button>}
    </div>
  );
}
