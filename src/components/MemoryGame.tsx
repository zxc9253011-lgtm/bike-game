import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Camera, Flower2, Keyboard, Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react";
import { assetUrl } from "../lib/assets";
import { MarketCalibration, MarketHold, type CalibrationStep, type Lift, type MarketGesture } from "../lib/marketMotion";
import { createGame, flip, levels, move, settle, type MemoryLevel, type MemoryState, type MemoryToken } from "../lib/memory";
import MarketCamera from "./MarketCamera";
import "./market.css";
import "./memory.css";

type Screen = "setup" | "calibrate" | "play" | "handoff" | "done";
type Selection = { side: "left" | "right" | null; progress: number };
const noSelection: Selection = { side: null, progress: 0 };
const names: Record<MemoryToken, string> = {
  sunflower: "向日葵",
  tulip: "鬱金香",
  butterfly: "蝴蝶",
  "watering-can": "澆水壺",
  leaf: "葉子",
  ladybug: "瓢蟲",
};
const cover: MemoryToken[] = ["sunflower", "butterfly", "watering-can", "ladybug"];
const calibrationText: Record<CalibrationStep, string> = {
  rest: "坐在畫面中央，雙手自然放下",
  left: "抬左手，到舒服的高度就好",
  lowerLeft: "放下左手",
  right: "抬右手，到舒服的高度就好",
  lowerRight: "放下右手",
  done: "校正完成",
};
const gestureText: Record<MarketGesture, string> = {
  missing: "請回到畫面中央，讓雙肩和雙手入鏡",
  both: "請一次抬一隻手",
  down: "左手移動選框，右手翻牌",
  left: "左手移動選框，請維持一下",
  right: "右手翻牌，請維持一下",
};
const sprite = { "--memory-sprite": `url("${assetUrl("garden/garden.png")}")` } as CSSProperties;

export default function MemoryGame({ onExit }: { onExit: () => void }) {
  const root = useRef<HTMLElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const latest = useRef<MemoryState | null>(null);
  const calibrations = useRef<[MarketCalibration, MarketCalibration]>([new MarketCalibration(), new MarketCalibration()]);
  const hold = useRef(new MarketHold());
  const [level, setLevel] = useState<MemoryLevel>("easy");
  const [duel, setDuel] = useState(false);
  const [camera, setCamera] = useState(false);
  const [screen, setScreen] = useState<Screen>("setup");
  const [game, setGame] = useState<MemoryState | null>(null);
  const [paused, setPaused] = useState(false);
  const [step, setStep] = useState<CalibrationStep>("rest");
  const [gesture, setGesture] = useState<MarketGesture>("missing");
  const [selection, setSelection] = useState(noSelection);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const activePlayer = game?.turn ?? 0;
  const isFull = fullscreen || expanded;
  const pairOpen = game?.exposed.length === 2;
  const pairMatches = pairOpen && game.cards[game.exposed[0]] === game.cards[game.exposed[1]];

  const update = useCallback((next: MemoryState | null) => {
    const cursorChanged = next?.cursor !== latest.current?.cursor;
    const boardHasFocus = board.current?.contains(document.activeElement);
    latest.current = next;
    setGame(next);
    if (cursorChanged && boardHasFocus) {
      window.requestAnimationFrame(() => {
        board.current?.querySelector<HTMLButtonElement>('[data-cursor="true"]:not(:disabled)')
          ?.focus({ preventScroll: true });
      });
    }
  }, []);

  const resetHold = useCallback(() => {
    hold.current.requireRelease();
    setSelection(noSelection);
  }, []);

  const moveCursor = useCallback((direction: 1 | -1) => {
    const current = latest.current;
    if (screen !== "play" || paused || !current) return;
    const next = move(current, direction);
    if (next === current) return;
    update(next);
  }, [screen, paused, update]);

  const turnCard = useCallback((index: number) => {
    const current = latest.current;
    if (screen !== "play" || paused || !current) return;
    const next = flip(current, index);
    if (next === current) return;
    resetHold();
    update(next.exposed.length === 1 ? move(next, 1) : next);
  }, [screen, paused, resetHold, update]);

  const onFrame = useCallback((lift: Lift | null, now: number) => {
    if (screen !== "calibrate" && screen !== "play") return;
    const tracker = calibrations.current[latest.current?.turn ?? 0];
    tracker.update(lift, now);
    setStep(tracker.step);
    setGesture(tracker.gesture);
    const current = latest.current;
    if (screen !== "play" || paused || tracker.step !== "done" || !current || current.exposed.length === 2) return;

    const reading = hold.current.update(tracker.gesture, now);
    if (reading.submit) {
      setSelection(noSelection);
      if (reading.submit === "left") moveCursor(1);
      else turnCard(current.cursor);
      return;
    }
    setSelection((previous) => previous.side === reading.side && previous.progress === reading.progress
      ? previous : { side: reading.side, progress: reading.progress });
  }, [screen, paused, moveCursor, turnCard]);

  useEffect(() => {
    if (screen !== "play" || paused || !game || game.exposed.length !== 2) return;
    const timer = window.setTimeout(() => {
      const next = settle(game);
      update(next.matched.includes(next.cursor) ? move(next, 1) : next);
      resetHold();
      if (next.matched.length === next.cards.length) setScreen("done");
      else if (camera && next.turn !== game.turn) setScreen("handoff");
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [screen, paused, game, camera, resetHold, update]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || screen !== "play" || paused) return;
      if (event.target instanceof Element && event.target.closest("select,input,textarea,[contenteditable]")) return;
      const current = latest.current;
      if (!current) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        moveCursor(event.key === "ArrowLeft" ? -1 : 1);
      } else if (event.key === "Enter" && (!(event.target instanceof HTMLButtonElement) || board.current?.contains(event.target))) {
        event.preventDefault();
        turnCard(current.cursor);
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [screen, paused, moveCursor, turnCard]);

  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === root.current);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    const hide = () => {
      if (document.hidden && screen === "play") {
        resetHold();
        setPaused(true);
      }
    };
    document.addEventListener("fullscreenchange", change);
    window.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      window.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [screen, resetHold]);

  function start(useCamera: boolean) {
    calibrations.current = [new MarketCalibration(), new MarketCalibration()];
    setStep("rest");
    setGesture("missing");
    resetHold();
    update(createGame(level, duel));
    setCamera(useCamera);
    setPaused(false);
    setScreen(useCamera ? "calibrate" : "play");
  }

  function passCamera() {
    setGesture("missing");
    resetHold();
    const currentStep = calibrations.current[activePlayer].step;
    setStep(currentStep);
    setScreen(currentStep === "done" ? "play" : "calibrate");
  }

  function recalibrate() {
    calibrations.current[activePlayer] = new MarketCalibration();
    setStep("rest");
    setGesture("missing");
    resetHold();
    setScreen("calibrate");
  }

  function backToSetup() {
    update(null);
    resetHold();
    setCamera(false);
    setPaused(false);
    setScreen("setup");
  }

  async function toggleFullscreen() {
    if (fullscreen) {
      await document.exitFullscreen();
    } else if (expanded || !root.current?.requestFullscreen) {
      setExpanded(!expanded);
    } else {
      try {
        await root.current.requestFullscreen();
      } catch {
        setExpanded(true);
      }
    }
  }

  const feedback = paused ? "已暫停" : pairOpen ? (pairMatches ? "配對成功！" : "這兩張不一樣，再記一下位置。")
    : camera ? gestureText[gesture] : "用 ← → 移動選框，按 Enter 翻牌，也可直接點牌。";
  const scoreTitle = !game?.duel ? "配對完成！" : game.scores[0] === game.scores[1] ? "雙人平手"
    : `玩家 ${game.scores[0] > game.scores[1] ? 1 : 2} 獲勝`;

  return (
    <main className={`memory-game${expanded ? " memory-expanded" : ""}`} ref={root} style={sprite} aria-label="圖卡記憶">
      <header className="memory-header">
        <button onClick={onExit}><ArrowLeft size={18} aria-hidden="true" /> 返回森森騎旅</button>
        <div className="memory-header-title"><Flower2 size={21} aria-hidden="true" /> 圖卡記憶</div>
        <button onClick={() => void toggleFullscreen()}>
          {isFull ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
          {isFull ? "退出全螢幕" : "全螢幕"}
        </button>
      </header>

      <div className="memory-body">
        {screen === "setup" && (
          <section className="memory-setup">
            <div>
              <h1>圖卡記憶</h1>
              <p>一次翻兩張，記住圖案的位置，把相同的圖卡配成一對。</p>
              <div className="memory-settings">
                <label>玩法 <select value={duel ? "duel" : "solo"} onChange={(event) => setDuel(event.target.value === "duel")}>
                  <option value="solo">單人練習</option>
                  <option value="duel">雙人輪流</option>
                </select></label>
                <label>牌數 <select value={level} onChange={(event) => setLevel(event.target.value as MemoryLevel)}>
                  {(Object.keys(levels) as MemoryLevel[]).map((id) => (
                    <option key={id} value={id}>{levels[id].name} · {levels[id].pairs} 對</option>
                  ))}
                </select></label>
              </div>
              {duel && <p>配對成功可以再翻一次，翻到不同的牌就換人。最後配對較多的人獲勝。</p>}
              <div className="memory-actions">
                <button className="memory-primary" onClick={() => start(true)}><Camera size={18} aria-hidden="true" /> 攝影機抬手玩</button>
                <button onClick={() => start(false)}><Keyboard size={18} aria-hidden="true" /> 點選或鍵盤開始</button>
              </div>
            </div>
            <div className="memory-cover" aria-hidden="true">
              {cover.map((token) => <CardArt key={token} token={token} />)}
            </div>
          </section>
        )}

        {camera && screen !== "setup" && screen !== "done" && (
          <section className={screen === "calibrate" ? "memory-calibrate" : "memory-camera-wrap"}>
            <MarketCamera preview={screen === "calibrate"} onFrame={onFrame} />
            {screen === "calibrate" && (
              <div>
                <h1>{game?.duel ? `玩家 ${activePlayer + 1} 校正` : "抬手校正"}</h1>
                <p className="memory-message" role="status">{calibrationText[step]}</p>
                <p>讓雙肩和雙手入鏡。左手移動選框，右手翻牌，維持約 1 秒。</p>
                <div className="memory-actions">
                  <button className="memory-primary" disabled={step !== "done"} onClick={() => {
                    resetHold(); setPaused(false); setScreen("play");
                  }}>進入遊戲</button>
                  <button onClick={recalibrate}>重新校正</button>
                  <button onClick={backToSetup}>返回設定</button>
                </div>
              </div>
            )}
          </section>
        )}

        {screen === "play" && game && (
          <section className="memory-stage">
            <div className="memory-status">
              <span>{game.duel ? `玩家 ${activePlayer + 1} 的回合` : "單人練習"}</span>
              <span>已配對 {game.matched.length / 2} / {game.cards.length / 2}</span>
              {game.duel ? <span>玩家 1　{game.scores[0]} 對 · 玩家 2　{game.scores[1]} 對</span> : <span>嘗試 {game.attempts} 次</span>}
            </div>
            <div className="memory-board" ref={board} role="group" aria-label="記憶圖卡" style={{ "--cols": game.cards.length === 6 ? 3 : 4 } as CSSProperties}>
              {game.cards.map((token, index) => {
                const matched = game.matched.includes(index);
                const shown = matched || game.exposed.includes(index);
                const focused = index === game.cursor;
                const label = shown ? `${names[token]}${matched ? "，已配對" : ""}` : "未翻開";
                return (
                  <button
                    className="memory-card"
                    key={index}
                    data-shown={shown}
                    data-matched={matched}
                    data-cursor={focused}
                    tabIndex={focused ? 0 : -1}
                    aria-label={`第 ${index + 1} 張，${label}`}
                    disabled={paused || shown || pairOpen}
                    onClick={() => turnCard(index)}
                  >
                    {shown ? (
                      <><CardArt token={token} /><span className="memory-caption">{names[token]}</span></>
                    ) : <span className="memory-back" aria-hidden="true"><Flower2 /></span>}
                  </button>
                );
              })}
            </div>
            <div className="memory-message" role="status">{feedback}</div>
            {selection.side && !paused && !pairOpen && (
              <progress className="memory-hold" aria-label="抬手進度" max={1} value={selection.progress} />
            )}
            {paused && <div className="memory-paused" aria-hidden="true">已暫停</div>}
            <footer className="memory-controls" aria-label="遊戲控制">
              <button onClick={() => { resetHold(); setPaused(!paused); }}>
                {paused ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}
                {paused ? "繼續" : "暫停"}
              </button>
              {camera && <button onClick={recalibrate}><RotateCcw size={17} aria-hidden="true" /> 重新校正</button>}
              <button onClick={backToSetup}>結束本輪</button>
            </footer>
          </section>
        )}

        {screen === "handoff" && game && (
          <section className="memory-results">
            <h1>換玩家 {activePlayer + 1}</h1>
            <p>請玩家 {activePlayer + 1} 坐到攝影機前，準備好再開始。</p>
            <div className="memory-actions">
              <button className="memory-primary" onClick={passCamera}>玩家 {activePlayer + 1} 開始</button>
              <button onClick={backToSetup}>結束本輪</button>
            </div>
          </section>
        )}

        {screen === "done" && game && (
          <section className="memory-results">
            <h1>{scoreTitle}</h1>
            {game.duel ? <p>玩家 1 配對 {game.scores[0]} 對 · 玩家 2 配對 {game.scores[1]} 對</p>
              : <p>嘗試配對 {game.attempts} 次，找出全部 {game.scores[0]} 對。</p>}
            <div className="memory-actions">
              <button className="memory-primary" onClick={() => start(camera)}>再玩一次</button>
              <button onClick={backToSetup}>返回設定</button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function CardArt({ token }: { token: MemoryToken }) {
  return <span className="memory-art" data-token={token} aria-hidden="true" />;
}
