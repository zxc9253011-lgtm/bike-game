import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Gamepad2, Waves } from "lucide-react";
import SwimCamera, { type SwimTracking } from "./SwimCamera";
import SwimScene from "./SwimScene";
import { POOL_METERS, STROKE_METERS } from "../lib/swimming";
import "./swimming.css";

type Counts = [number, number];
type Race = { counts: Counts; status: "ready" | "racing" | "paused" | "finished" };
const emptyRace: Race = { counts: [0, 0], status: "ready" };
const players = [0, 1] as const;

export default function SwimGame({ onExit }: { onExit: () => void }) {
  const [camera, setCamera] = useState(false);
  const [visible, setVisible] = useState<SwimTracking>([false, false]);
  const [race, setRace] = useState<Race>(emptyRace);
  const gestureEpoch = useRef(0);
  const lastSeen = useRef(-Infinity);

  const register = useCallback((strokes: SwimTracking) => {
    if (!strokes.some(Boolean)) return;
    setRace((current) => {
      if (current.status !== "racing") return current;
      const counts: Counts = [
        current.counts[0] + Number(strokes[0]),
        current.counts[1] + Number(strokes[1]),
      ];
      return {
        counts,
        status: counts.some((count) => count * STROKE_METERS >= POOL_METERS) ? "finished" : "racing",
      };
    });
  }, []);

  const pause = useCallback(() => {
    gestureEpoch.current++;
    setRace((current) => current.status === "racing" ? { ...current, status: "paused" } : current);
  }, []);

  const onFrame = useCallback((hands: SwimTracking, strokes: SwimTracking) => {
    lastSeen.current = performance.now();
    setVisible((current) => current[0] === hands[0] && current[1] === hands[1] ? current : hands);
    register(strokes);
  }, [register]);

  const onUnavailable = useCallback(() => {
    lastSeen.current = -Infinity;
    setVisible([false, false]);
    pause();
  }, [pause]);

  useEffect(() => {
    const hide = () => {
      if (document.hidden) pause();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [pause]);

  useEffect(() => {
    if (!camera) return;
    const timer = window.setInterval(() => {
      if (performance.now() - lastSeen.current > 1000) setVisible((current) =>
        current.some(Boolean) ? [false, false] : current);
    }, 400);
    return () => window.clearInterval(timer);
  }, [camera]);

  useEffect(() => {
    if (camera || race.status !== "racing") return;
    function keydown(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.code === "KeyA") register([true, false]);
      if (event.code === "KeyL") register([false, true]);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [camera, race.status, register]);

  function reset() {
    gestureEpoch.current++;
    setRace(emptyRace);
  }

  function changeSource(value: boolean) {
    if (camera === value) return;
    reset();
    setVisible([false, false]);
    lastSeen.current = -Infinity;
    setCamera(value);
  }

  function toggleRace() {
    if (race.status === "racing") {
      pause();
      return;
    }
    if (camera && (!visible.every(Boolean) || performance.now() - lastSeen.current > 1000)) return;
    gestureEpoch.current++;
    setRace((current) => ({
      counts: current.status === "finished" ? [0, 0] : current.counts,
      status: "racing",
    }));
  }

  const [first, second] = race.counts;
  const winner = first === second ? "兩位玩家平手！" : `玩家 ${first > second ? 1 : 2} 獲勝！`;
  const action = { ready: "開始游泳比賽", racing: "暫停比賽", paused: "繼續比賽", finished: "再比一場" }[race.status];

  return (
    <main className="swim-game">
      <header className="swim-header">
        <button onClick={onExit}><ArrowLeft size={17} /> 返回森森騎旅</button>
        <h1><Waves aria-hidden="true" /> 雙人游泳</h1>
        <div className="swim-sources" role="group" aria-label="動作來源">
          <button aria-pressed={!camera} onClick={() => changeSource(false)}><Gamepad2 size={17} /> 示範</button>
          <button aria-pressed={camera} onClick={() => changeSource(true)}><Camera size={17} /> 攝影機</button>
        </div>
      </header>
      <section className="swim-card" aria-label="25 公尺游泳競賽">
        <div className="swim-pool">
          <SwimScene strokes={race.counts} />
          <span className="swim-pool-label">25 公尺 · 雙人競賽</span>
        </div>
        {camera && <SwimCamera onFrame={onFrame} onUnavailable={onUnavailable} gestureEpoch={gestureEpoch} />}
        <p className="swim-instructions">
          {camera
            ? "兩人各站鏡頭一側，將張開的手掌朝向鏡頭，用單手在胸前畫一整圈。順、逆時針皆可，每圈前進 2.5 公尺。"
            : "玩家 1 按 A，玩家 2 按 L，也可以點按划水按鈕。先游到 25 公尺者獲勝。"}
        </p>
        <div className="swim-lanes">
          {players.map((player) => {
            const meters = race.counts[player] * STROKE_METERS;
            return <section key={player} className="swim-lane" aria-label={`玩家 ${player + 1}`}>
              <strong>玩家 {player + 1} <span>{meters} / {POOL_METERS} 公尺</span></strong>
              <progress aria-label={`玩家 ${player + 1} 進度`} value={meters} max={POOL_METERS} />
              {camera
                ? <small>{visible[player] ? "已偵測到手掌" : "請將手掌放入畫面"}</small>
                : <button disabled={race.status !== "racing"} onClick={() => register(player === 0 ? [true, false] : [false, true])}>
                    玩家 {player + 1} 划水
                  </button>}
            </section>;
          })}
        </div>
        <div className="swim-controls">
          <button className="swim-primary" disabled={camera && race.status !== "racing" && !visible.every(Boolean)} onClick={toggleRace}>{action}</button>
          <button onClick={reset}>重設比賽</button>
        </div>
        <p className="swim-result" role="status">
          {race.status === "finished" ? winner : race.status === "paused" ? "比賽暫停" : ""}
        </p>
      </section>
    </main>
  );
}
