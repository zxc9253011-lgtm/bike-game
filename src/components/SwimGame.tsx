import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Gamepad2, Maximize, Minimize, RotateCcw, Waves } from "lucide-react";
import SwimCamera, { type SwimActions, type SwimTracking } from "./SwimCamera";
import SwimScene from "./SwimScene";
import {
  createSwimRacers,
  POOL_METERS,
  STROKE_METERS,
  SWIM_LANE_NAMES,
  swimStroke,
  type SwimHand,
  type SwimPair,
  type SwimRacer,
} from "../lib/swimming";
import "./swimming.css";

type Race = { racers: SwimPair<SwimRacer>; status: "ready" | "racing" | "paused" | "finished" };
const newRace = (): Race => ({ racers: createSwimRacers(), status: "ready" });
const players = [0, 1] as const;
const keyboard: Record<string, [0 | 1, SwimHand]> = {
  KeyA: [0, "left"], KeyD: [0, "right"], KeyJ: [1, "left"], KeyL: [1, "right"],
};
const keys = [["A", "D"], ["J", "L"]] as const;

export default function SwimGame({ onExit }: { onExit: () => void }) {
  const [camera, setCamera] = useState(false);
  const [visible, setVisible] = useState<SwimTracking>([false, false]);
  const [race, setRace] = useState(newRace);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const host = useRef<HTMLElement>(null);
  const gestureEpoch = useRef(0);
  const lastSeen = useRef(-Infinity);
  const fullscreen = nativeFullscreen || expanded;

  const register = useCallback((strokes: SwimActions) => {
    if (!strokes.some(Boolean)) return;
    setRace((current) => {
      if (current.status !== "racing") return current;
      const racers: SwimPair<SwimRacer> = [
        strokes[0] ? swimStroke(current.racers[0], strokes[0]) : current.racers[0],
        strokes[1] ? swimStroke(current.racers[1], strokes[1]) : current.racers[1],
      ];
      return { racers, status: racers.some(({ meters }) => meters >= POOL_METERS) ? "finished" : "racing" };
    });
  }, []);

  const paddle = useCallback((player: 0 | 1, hand: SwimHand) =>
    register(player === 0 ? [hand, null] : [null, hand]), [register]);

  const pause = useCallback(() => {
    gestureEpoch.current++;
    setRace((current) => current.status === "racing" ? { ...current, status: "paused" } : current);
  }, []);

  const onFrame = useCallback((hands: SwimTracking, strokes: SwimActions) => {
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
      const action = keyboard[event.code];
      if (action) paddle(...action);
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
    setRace(newRace());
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
      racers: current.status === "finished" ? createSwimRacers() : current.racers,
      status: "racing",
    }));
  }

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
      <section className="swim-card" aria-label={`${POOL_METERS} 公尺游泳競賽`}>
        <div className="swim-pool">
          <SwimScene racers={race.racers} cameraActive={camera} />
          <span className="swim-pool-label">{POOL_METERS} 公尺 · 三泳道</span>
          {camera && <SwimCamera onFrame={onFrame} onUnavailable={onUnavailable} gestureEpoch={gestureEpoch} />}
        </div>
        <div className="swim-race-panel">
          <div className="swim-lanes">
            {players.map((player) => {
              const racer = race.racers[player];
              return (
                <section key={player} className="swim-lane" aria-label={`玩家 ${player + 1}`}>
                  <div className="swim-lane-heading">
                    <strong>玩家 {player + 1} · {SWIM_LANE_NAMES[racer.lane]}</strong>
                    {camera && <small>{visible[player] ? "已偵測到手掌" : "等候手掌"}</small>}
                  </div>
                  <p className="swim-distance"><b>{racer.meters}</b> / {POOL_METERS} 公尺</p>
                  <progress aria-label={`玩家 ${player + 1} 進度`} value={racer.meters} max={POOL_METERS} />
                  {camera ? (
                    <p className="swim-strokes">完成 {racer.strokes} 圈</p>
                  ) : (
                    <div className="swim-paddles">
                      {(["left", "right"] as const).map((hand, index) => (
                        <button key={hand} disabled={race.status !== "racing"} onClick={() => paddle(player, hand)}>
                          {hand === "left" ? "左划" : "右划"} <kbd>{keys[player][index]}</kbd>
                        </button>
                      ))}
                    </div>
                  )}
                  {racer.blocked && <p className="swim-blocked" role="status">被障礙牆擋住，換道前進。</p>}
                </section>
              );
            })}
          </div>
          <div className="swim-controls">
            <button className="swim-primary" disabled={camera && race.status !== "racing" && !visible.every(Boolean)} onClick={toggleRace}>{action}</button>
            <button onClick={reset}><RotateCcw size={16} aria-hidden="true" />重設比賽</button>
            <p className="swim-result" role="status">
              {race.status === "finished" ? winner : race.status === "paused" ? "比賽暫停" : ""}
            </p>
          </div>
          <p className="swim-instructions">
            {camera
              ? `兩人分站畫面左右，各舉一隻手。左手畫圈向左換道，右手畫圈向右換道。每圈前進 ${STROKE_METERS} 公尺，遇到橘色障礙牆時就換到有缺口的泳道。`
              : `左划或右划可同時前進與換道，從障礙牆的缺口通過。先游到 ${POOL_METERS} 公尺者獲勝。`}
          </p>
        </div>
      </section>
    </main>
  );
}
