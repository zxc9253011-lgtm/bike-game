import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Gamepad2, Maximize, Minimize, RotateCcw, Waves } from "lucide-react";
import SwimCamera, { type SwimTracking } from "./SwimCamera";
import SwimScene from "./SwimScene";
import {
  createSwimRacers,
  SWIM_DISTANCES,
  STROKE_METERS,
  swimStroke,
  type SwimDistance,
  type SwimPair,
  type SwimRacer,
} from "../lib/swimming";
import "./swimming.css";

type Race = {
  distance: SwimDistance;
  racers: SwimPair<SwimRacer>;
  status: "ready" | "racing" | "paused" | "finished";
};
const newRace = (distance: SwimDistance): Race => ({
  distance, racers: createSwimRacers(), status: "ready",
});
const players = [0, 1] as const;
const keys = ["A", "L"] as const;

export default function SwimGame({ onExit }: { onExit: () => void }) {
  const [camera, setCamera] = useState(false);
  const [visible, setVisible] = useState<SwimTracking>([false, false]);
  const [race, setRace] = useState(() => newRace(SWIM_DISTANCES[0]));
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const host = useRef<HTMLElement>(null);
  const gestureEpoch = useRef(0);
  const lastSeen = useRef(-Infinity);
  const fullscreen = nativeFullscreen || expanded;

  const register = useCallback((strokes: SwimTracking) => {
    if (!strokes.some(Boolean)) return;
    setRace((current) => {
      if (current.status !== "racing") return current;
      const racers: SwimPair<SwimRacer> = [
        strokes[0] ? swimStroke(current.racers[0], current.distance) : current.racers[0],
        strokes[1] ? swimStroke(current.racers[1], current.distance) : current.racers[1],
      ];
      return { ...current, racers, status: racers.some(({ meters }) => meters >= current.distance) ? "finished" : "racing" };
    });
  }, []);

  const paddle = useCallback((player: 0 | 1) =>
    register([player === 0, player === 1]), [register]);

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
    const fullscreenChanged = () => setNativeFullscreen(document.fullscreenElement === host.current);
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("fullscreenchange", fullscreenChanged);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("fullscreenchange", fullscreenChanged);
    };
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
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape" && expanded) setExpanded(false);
      if (camera || race.status !== "racing" || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.code === "KeyA") paddle(0);
      if (event.code === "KeyL") paddle(1);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [camera, race.status, expanded, paddle]);

  async function toggleFullscreen() {
    if (nativeFullscreen) {
      await document.exitFullscreen();
    } else if (expanded) {
      setExpanded(false);
    } else {
      try {
        if (!host.current?.requestFullscreen) {
          setExpanded(true);
          return;
        }
        await host.current.requestFullscreen();
      } catch {
        setExpanded(true);
      }
    }
  }

  function reset() {
    gestureEpoch.current++;
    setRace((current) => newRace(current.distance));
  }

  function changeDistance(value: number) {
    const distance = SWIM_DISTANCES.find((item) => item === value);
    if (distance === undefined || race.status === "racing" || race.status === "paused") return;
    gestureEpoch.current++;
    setRace(newRace(distance));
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
      ...current,
      racers: current.status === "finished" ? createSwimRacers() : current.racers,
      status: "racing",
    }));
  }

  const { distance } = race;
  const [first, second] = race.racers.map((racer) => racer.meters);
  const winner = first === second ? "兩位玩家平手！" : `玩家 ${first > second ? 1 : 2} 獲勝！`;
  const action = { ready: "開始游泳比賽", racing: "暫停比賽", paused: "繼續比賽", finished: "再比一場" }[race.status];

  return (
    <main ref={host} className={expanded ? "swim-game swim-expanded" : "swim-game"}>
      <header className="swim-header">
        <button onClick={onExit}><ArrowLeft size={17} aria-hidden="true" /> 返回森森騎旅</button>
        <h1><Waves aria-hidden="true" /> 雙人游泳</h1>
        <div className="swim-header-actions">
          <div className="swim-sources" role="group" aria-label="動作來源">
            <button aria-pressed={!camera} onClick={() => changeSource(false)}><Gamepad2 size={17} aria-hidden="true" /> 示範</button>
            <button aria-pressed={camera} onClick={() => changeSource(true)}><Camera size={17} aria-hidden="true" /> 攝影機</button>
          </div>
          <button onClick={() => void toggleFullscreen()}>
            {fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
            {fullscreen ? "退出全螢幕" : "全螢幕"}
          </button>
        </div>
      </header>
      <section className="swim-card" aria-label={`${distance} 公尺游泳競賽`}>
        <div className="swim-pool">
          <SwimScene distance={distance} racers={race.racers} cameraActive={camera} />
          <span className="swim-pool-label">{distance} 公尺 · 雙人競賽</span>
          {camera && <SwimCamera onFrame={onFrame} onUnavailable={onUnavailable} gestureEpoch={gestureEpoch} />}
        </div>
        <div className="swim-race-panel">
          <div className="swim-lanes">
            {players.map((player) => {
              const racer = race.racers[player];
              return (
                <section key={player} className="swim-lane" aria-label={`玩家 ${player + 1}`}>
                  <div className="swim-lane-heading">
                    <strong>玩家 {player + 1}</strong>
                    {camera && <small>{visible[player] ? "已偵測到手掌" : "等候手掌"}</small>}
                  </div>
                  <p className="swim-distance"><b>{racer.meters}</b> / {distance} 公尺</p>
                  <progress aria-label={`玩家 ${player + 1} 進度`} value={racer.meters} max={distance} />
                  {camera ? (
                    <p className="swim-strokes">完成 {racer.strokes} 圈</p>
                  ) : (
                    <button disabled={race.status !== "racing"} onClick={() => paddle(player)}>
                      玩家 {player + 1} 划水 <kbd aria-hidden="true">{keys[player]}</kbd>
                    </button>
                  )}
                </section>
              );
            })}
          </div>
          <div className="swim-controls">
            <button className="swim-primary" disabled={camera && race.status !== "racing" && !visible.every(Boolean)} onClick={toggleRace}>{action}</button>
            <button onClick={reset}><RotateCcw size={16} aria-hidden="true" />重設比賽</button>
            <label className="swim-distance-select">
              <span>賽程</span>
              <select value={distance} disabled={race.status === "racing" || race.status === "paused"}
                onChange={(event) => changeDistance(Number(event.target.value))}>
                {SWIM_DISTANCES.map((meters) => <option key={meters} value={meters}>{meters} 公尺</option>)}
              </select>
            </label>
            <p className="swim-result" role="status">
              {race.status === "finished" ? winner : race.status === "paused" ? "比賽暫停" : ""}
            </p>
          </div>
          <p className="swim-instructions">
            {camera
              ? `兩人分站畫面左右，各舉一隻手。任一手每畫完一圈，選手就沿自己的泳道前進 ${STROKE_METERS} 公尺。`
              : `用鍵盤或划水按鈕前進。先游到 ${distance} 公尺者獲勝。`}
          </p>
        </div>
      </section>
    </main>
  );
}
