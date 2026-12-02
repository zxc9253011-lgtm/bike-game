import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Camera, Check, Maximize, Minimize, Pause, Play, RotateCcw, ShoppingBasket, Volume2 } from "lucide-react";
import { assetUrl } from "../lib/assets";
import {
  evaluateMarketAnswer, goods, marketQuestions, marketScore, MARKET_LEVELS,
  type Good, type MarketLevel, type MarketQuestion, type MarketResult,
} from "../lib/market";
import {
  MarketCalibration, MarketHold, type CalibrationStep, type Lift,
  type MarketGesture, type MarketSide,
} from "../lib/marketMotion";
import MarketCamera from "./MarketCamera";
import "./market.css";

type Screen = "setup" | "test" | "game" | "handoff";
type Match = { camera: boolean; first: MarketResult[] | null };
type Feedback = {
  side: MarketSide;
  correct: boolean;
  message: string;
  result: MarketResult | null;
};
type Session = {
  questions: MarketQuestion[];
  index: number;
  phase: "list" | "release" | "question" | "feedback" | "complete";
  retry: boolean;
  assisted: boolean;
  feedback: Feedback | null;
  results: MarketResult[];
  practice: boolean;
};
const gestureNames: Record<MarketGesture, string> = {
  missing: "請回到畫面中央，讓雙肩和雙手入鏡",
  both: "請一次抬一隻手",
  down: "雙手放下",
  left: "左手抬起",
  right: "右手抬起",
};
const calibrationPrompts: Record<CalibrationStep, string> = {
  rest: "坐在畫面中央，雙手自然放下",
  left: "在舒服的範圍內抬左手",
  lowerLeft: "左邊已亮起，請放下左手",
  right: "在舒服的範圍內抬右手",
  lowerRight: "右邊已亮起，請放下右手",
  done: "校正完成，可各試抬三次再開始",
};
const sides = ["left", "right"] as const;

export default function MarketGame({ onExit }: { onExit: () => void }) {
  const [screen, setScreen] = useState<Screen>("setup");
  const [level, setLevel] = useState<MarketLevel>("standard");
  const [duel, setDuel] = useState(false);
  const [match, setMatch] = useState<Match | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [camera, setCamera] = useState(false);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [feedbackReady, setFeedbackReady] = useState(false);
  const [step, setStep] = useState<CalibrationStep>("rest");
  const [gesture, setGesture] = useState<MarketGesture>("missing");
  const [selection, setSelection] = useState<{ side: MarketSide | null; progress: number; released: boolean }>({
    side: null, progress: 0, released: false,
  });
  const [testCounts, setTestCounts] = useState({ left: 0, right: 0 });
  const room = useRef<HTMLElement>(null);
  const calibration = useRef(new MarketCalibration());
  const hold = useRef(new MarketHold());
  const current = useRef<Session | null>(null);
  const turn = match?.first ? 2 : 1;
  const question = session?.questions[session.index];
  const playing = screen === "game" && !!session && session.phase !== "complete";

  const changeSession = useCallback((next: Session | null) => {
    current.current = next;
    setSession(next);
  }, []);

  const requireRelease = useCallback(() => {
    hold.current.requireRelease();
    setSelection({ side: null, progress: 0, released: false });
  }, []);

  const say = useCallback((text: string) => {
    if (!text || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "zh-TW";
    speech.rate = 0.88;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((item) => item.lang.toLowerCase() === "zh-tw")
      ?? voices.find((item) => item.lang.toLowerCase().startsWith("zh"));
    if (voice) speech.voice = voice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(speech);
  }, []);

  function startRound(practice: boolean, useCamera: boolean) {
    const nextMatch = !practice && duel ? match ?? { camera: useCamera, first: null } : null;
    const questions = marketQuestions(level, practice, !!nextMatch?.first);
    setMatch(nextMatch);
    requireRelease();
    setFeedbackReady(false);
    changeSession({
      questions, index: 0, phase: questions[0].list ? "list" : "question",
      retry: false, assisted: false, feedback: null, results: [], practice,
    });
    setCamera(nextMatch?.camera ?? useCamera);
    setPaused(false);
    setScreen("game");
  }

  function beginTest() {
    calibration.current = new MarketCalibration();
    hold.current = new MarketHold();
    requireRelease();
    setStep("rest");
    setGesture("missing");
    setTestCounts({ left: 0, right: 0 });
    setCamera(true);
    setPaused(false);
    window.speechSynthesis?.cancel();
    setScreen("test");
  }

  const submit = useCallback((side: MarketSide, assisted: boolean) => {
    const active = current.current;
    if (screen !== "game" || paused || !active) return;
    if (active.phase === "list") {
      requireRelease();
      changeSession({ ...active, phase: "release" });
      return;
    }
    if (active.phase !== "question") return;
    const item = active.questions[active.index];
    const combinedAssistance = assisted || active.assisted;
    const { correct, outcome, message } = evaluateMarketAnswer(item, side, Number(active.retry));
    const feedback = {
      side, correct, message, result: outcome ? { outcome, assisted: combinedAssistance } : null,
    };
    requireRelease();
    setFeedbackReady(false);
    changeSession({
      ...active, phase: "feedback", feedback, assisted: combinedAssistance,
      results: feedback.result ? [...active.results, feedback.result] : active.results,
    });
  }, [screen, paused, changeSession, requireRelease]);

  const advance = useCallback((released = false) => {
    const active = current.current;
    if (paused || !active) return;
    if (active.phase === "release") {
      if (!released) requireRelease();
      changeSession({ ...active, phase: "question" });
      return;
    }
    if (active.phase !== "feedback" || !feedbackReady) return;
    if (!released) requireRelease();
    setFeedbackReady(false);
    if (!active.feedback?.result) {
      changeSession({ ...active, phase: "question", retry: true, feedback: null });
      return;
    }
    const index = active.index + 1;
    if (index >= active.questions.length) {
      setCamera(false);
      changeSession({ ...active, phase: "complete", feedback: null });
    } else {
      changeSession({
        ...active, index, phase: active.questions[index].list ? "list" : "question",
        retry: false, assisted: false, feedback: null,
      });
    }
  }, [paused, feedbackReady, changeSession, requireRelease]);

  const onFrame = useCallback((lift: Lift | null, now: number) => {
    const tracker = calibration.current;
    const previousStep = tracker.step;
    tracker.update(lift, now);
    setGesture(tracker.gesture);
    if (previousStep !== tracker.step) setStep(tracker.step);
    if (paused || tracker.step !== "done") return;
    const next = hold.current.update(tracker.gesture, now);
    const side = next.submit;
    if (side) {
      if (screen === "test") setTestCounts((counts) => ({
        ...counts, [side]: Math.min(3, counts[side] + 1),
      }));
      else submit(side, false);
      return;
    }
    setSelection((previous) =>
      previous.side === next.side && previous.progress === next.progress &&
      previous.released === next.released ? previous : next,
    );
  }, [paused, screen, submit]);

  useEffect(() => {
    if (screen !== "game" || paused || session?.phase !== "feedback") return;
    const timer = window.setTimeout(() => setFeedbackReady(true), 2700);
    return () => window.clearTimeout(timer);
  }, [screen, paused, session]);

  useEffect(() => {
    if (screen !== "game" || paused || !session) return;
    if (session.phase === "release" && (!camera || selection.released)) advance(selection.released);
    if (session.phase === "feedback" && feedbackReady && (!camera || selection.released)) advance(selection.released);
  }, [screen, paused, session, camera, selection.released, feedbackReady, advance]);

  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey ||
          (event.target instanceof Element && event.target.closest("select, input, textarea, [contenteditable]"))) return;
      if (screen !== "game" || paused) return;
      if (event.code === "ArrowLeft") {
        event.preventDefault();
        submit("left", true);
      } else if (event.code === "ArrowRight") {
        event.preventDefault();
        submit("right", true);
      } else if (event.code === "Enter" && !(event.target instanceof HTMLButtonElement)) {
        if (current.current?.phase === "list") submit("left", true);
        else advance();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [screen, paused, submit, advance]);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === room.current);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    const blur = () => {
      if (!document.hidden) return;
      requireRelease();
      setFeedbackReady(false);
      if (screen === "game") setPaused(true);
      window.speechSynthesis?.cancel();
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("visibilitychange", blur);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("visibilitychange", blur);
      window.removeEventListener("keydown", escape);
      window.speechSynthesis?.cancel();
    };
  }, [requireRelease, screen]);

  async function toggleFullscreen() {
    if (fullscreen) {
      await document.exitFullscreen();
    } else if (expanded) {
      setExpanded(false);
    } else {
      try {
        if (!room.current?.requestFullscreen) {
          setExpanded(true);
          return;
        }
        await room.current.requestFullscreen();
      } catch {
        setExpanded(true);
      }
    }
  }

  function openSetup() {
    window.speechSynthesis?.cancel();
    setCamera(false);
    setPaused(false);
    changeSession(null);
    setMatch(null);
    setScreen("setup");
  }

  function handOff() {
    if (!match || match.first || session?.phase !== "complete") return;
    window.speechSynthesis?.cancel();
    setMatch({ ...match, first: session.results });
    changeSession(null);
    setScreen("handoff");
  }

  const phase = session?.phase;
  const rememberOrder = phase === "list" && level === "challenge";
  const itemNames = question?.list?.map((item) => goods[item].name).join("、") ?? "";
  const questionVoice = phase === "list" ? `${rememberOrder ? "請記住購物清單和順序" : "請記住購物清單"}。 ${itemNames}。記好了，就抬一隻手。`
    : (phase === "question" || phase === "feedback") && question
      ? `${question.switchRule && !session.retry ? "注意，規則換了。 " : ""}${question.prompt}。 ${question.cards.map((id, index) => {
        const item = goods[id];
        return `${index === 0 ? "左邊" : "右邊"}是${item.name}${question.round === "記住要買什麼" || session.practice ? "" : `，${item.price} 元`}`;
      }).join("。")}`
      : "";
  const promptVoice = phase === "feedback" && session?.feedback ? session.feedback.message : questionVoice;

  useEffect(() => {
    if (screen === "game" && !paused) say(promptVoice);
  }, [screen, paused, promptVoice, say]);

  const showCards = playing && question && (phase === "question" || phase === "feedback");
  const status = !camera ? "" : gesture === "both" || gesture === "missing"
    ? gestureNames[gesture] : phase === "release" || phase === "feedback"
      ? "請先放下雙手" : selection.side
        ? `${gestureNames[selection.side]}，請維持一下` : "抬起一隻手，維持約 1 秒";
  const fullscreenActive = fullscreen || expanded;

  return (
    <main ref={room} className={`market-game${expanded ? " market-expanded" : ""}`}>
      <header className="market-header">
        <button onClick={onExit}><ArrowLeft size={18} aria-hidden="true" /> 返回森森騎旅</button>
        <div className="market-title"><ShoppingBasket aria-hidden="true" /><span>今天去市場</span></div>
        <button onClick={() => void toggleFullscreen()}>
          {fullscreenActive ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
          {fullscreenActive ? "退出全螢幕" : "全螢幕"}
        </button>
      </header>

      <div className="market-body" data-screen={screen}>
        {(screen === "test" || playing) && camera && <MarketCamera preview={screen === "test"} onFrame={onFrame} />}

        {screen === "setup" && (
          <section className="market-setup">
            <div>
              <h1>今天去市場</h1>
              <p>坐著抬左手或右手選商品。每輪 6 題，依自己的速度完成記憶、挑選和換規則三關。</p>
              <label className="market-setting">玩法
                <select value={duel ? "duel" : "solo"} onChange={(event) => setDuel(event.target.value === "duel")}>
                  <option value="solo">單人練習</option>
                  <option value="duel">雙人挑戰</option>
                </select>
              </label>
              <label className="market-setting">難度
                <select value={level} onChange={(event) => setLevel(event.target.value as MarketLevel)}>
                  {(Object.keys(MARKET_LEVELS) as MarketLevel[]).map((key) => (
                    <option key={key} value={key}>{MARKET_LEVELS[key]}</option>
                  ))}
                </select>
              </label>
              {level === "challenge" && <p className="market-note">記住 4 樣商品和順序，合併價格上下限與商品種類，再應對規則切換。</p>}
              {duel && <p className="market-note">兩人輪流各答 6 題，首次答對 2 分、提示後答對 1 分。攝影機模式的教練代答題不計分。</p>}
              <div className="market-buttons">
                <button className="market-primary" onClick={beginTest}><Camera size={20} aria-hidden="true" /> 攝影機測試與校正</button>
                <button onClick={() => startRound(true, false)}>鍵盤示範 2 題</button>
                <button onClick={() => startRound(false, false)}>使用鍵盤開始</button>
              </div>
              <p className="market-note">一次一位玩家。攝影機架在電視上方，畫面只在這台裝置即時處理。</p>
            </div>
            <img src={assetUrl("market/banana.webp")} alt="" width="418" height="418" />
          </section>
        )}

        {screen === "test" && (
          <section className="market-calibration">
            <h1>攝影機測試與校正</h1>
            {duel && !session?.practice && <p className="market-turn">玩家 {turn} · 請單獨入鏡</p>}
            <p className="market-test-prompt">{calibrationPrompts[step]}</p>
            <p>手肘可以靠近身體，雙腳自然放著。完成校正後，每次抬手維持 1 秒即可計入測試。</p>
            <div className="market-test-sides">
              {sides.map((side) => (
                <div key={side} data-active={gesture === side || gesture === "both"}>
                  <strong>{side === "left" ? "左手" : "右手"}</strong>
                  <span>{testCounts[side]} / 3 次</span>
                  {selection.side === side && <progress max={1} value={selection.progress} aria-label="抬手維持進度" />}
                </div>
              ))}
            </div>
            <p className="market-motion-status" role="status">{gestureNames[gesture]}</p>
            <div className="market-buttons">
              {session ? <button className="market-primary" disabled={step !== "done"} onClick={() => {
                requireRelease(); setPaused(false); setScreen("game");
              }}>回到原題</button> : <>
                <button className="market-primary" disabled={step !== "done"} onClick={() => startRound(false, true)}>{match?.first ? "玩家 2 開始" : "開始正式遊戲"}</button>
                {!match?.first && <button disabled={step !== "done"} onClick={() => startRound(true, true)}>先做 2 題示範</button>}
              </>}
              <button onClick={beginTest}>重新校正</button>
              <button onClick={openSetup}>回到設定</button>
            </div>
          </section>
        )}

        {screen === "handoff" && match?.first && (
          <section className="market-summary">
            <h1>換玩家 2</h1>
            <p>{match.camera
              ? "請玩家 1 離開辨識區，由玩家 2 坐到鏡頭前再校正。"
              : "請玩家 2 接手鍵盤。你會收到同難度的另一組題目。"}</p>
            <div className="market-buttons market-center-buttons">
              <button className="market-primary" onClick={match.camera ? beginTest : () => startRound(false, false)}>
                {match.camera ? "玩家 2 開始校正" : "玩家 2 開始"}
              </button>
              <button onClick={openSetup}>結束挑戰</button>
            </div>
          </section>
        )}

        {playing && question && session && (
          <section className="market-play">
            <div className="market-stage-info"><span>{match && `玩家 ${turn} · `}{question.round}</span><span>第 {session.index + 1} / {session.questions.length} 題</span></div>
            {question.switchRule && !session.retry && <p className="market-rule" role="status">注意，規則換了</p>}
            <h1>{phase === "list" ? (rememberOrder ? "請記住商品和順序" : "請記住購物清單") : phase === "release" ? "準備選商品" : question.prompt}</h1>

            {phase === "list" && (
              <>
                <div className="market-shopping-list">
                  {question.list?.map((id, index) => <Product key={id} id={id} position={rememberOrder ? index + 1 : undefined} />)}
                </div>
                <button className="market-memory-ready" style={{ "--hold": `${selection.progress * 100}%` } as CSSProperties}
                  disabled={paused} onClick={() => submit("left", true)}>
                  記好了
                </button>
                <p className="market-memory-note">{camera ? "記好後抬任一手，維持約 1 秒。" : "點「記好了」或按 Enter。"}</p>
              </>
            )}
            {phase === "release" && !paused && (
              <div className="market-message">
                <p>請放下雙手，放好後就會出現選項。</p>
                <button onClick={() => advance()}>教練繼續</button>
              </div>
            )}

            {showCards && (
              <div className="market-choices">
                {sides.map((side, index) => {
                  const feedback = session.feedback;
                  const highlighted = phase === "question" && !paused && selection.side === side;
                  const result = phase === "feedback"
                    ? feedback?.result && question.correct === side ? "correct"
                      : feedback?.side === side ? "selected" : undefined
                    : undefined;
                  return (
                    <button key={side} className="market-choice" data-active={highlighted} data-result={result}
                      style={{ "--hold": `${highlighted ? selection.progress * 100 : 0}%` } as CSSProperties}
                      disabled={paused || phase !== "question"} onClick={() => submit(side, true)}>
                      <span className="market-side-label">{side === "left" ? "左手選" : "右手選"}</span>
                      <Product id={question.cards[index]} price={question.round !== "記住要買什麼" && !session.practice} />
                      {result === "correct" && <span className="market-correct"><Check aria-hidden="true" /> 正確答案</span>}
                    </button>
                  );
                })}
              </div>
            )}

            {phase === "feedback" && session.feedback ? (
              <div className="market-feedback" role="status">
                <strong>{session.feedback.correct ? "答對了" : session.feedback.result ? "來看解答" : "看提示再試一次"}</strong>
                <span>{session.feedback.message}</span>
                {camera && <small>{status}</small>}
                {camera && feedbackReady && <button disabled={paused} onClick={() => advance()}>教練繼續</button>}
              </div>
            ) : phase !== "release" && (
              <p className="market-motion-status" role="status">
                {paused ? "已暫停" : session.retry ? `再試一次。${status}` : status || (match && !match.camera ? "用 ← ／ → 或點選商品作答。" : "用 ← ／ → 選擇，鍵盤與點選都會標記為代答。")}
              </p>
            )}
            {paused && <div className="market-paused" role="status"><strong>已暫停</strong></div>}

            <footer className="market-coach" aria-label="教練控制">
              <button onClick={() => {
                requireRelease(); setFeedbackReady(false);
                if (!paused) window.speechSynthesis?.cancel();
                setPaused(!paused);
              }}>{paused ? <Play size={18} /> : <Pause size={18} />} {paused ? "繼續" : "暫停"}</button>
              <button disabled={!questionVoice || paused} onClick={() => say(questionVoice)}><Volume2 size={18} /> 重播語音</button>
              {camera && <button onClick={beginTest}><RotateCcw size={18} /> 重新校正</button>}
              <button onClick={openSetup}>{match ? "結束挑戰" : "結束本輪"}</button>
            </footer>
          </section>
        )}

        {screen === "game" && session?.phase === "complete" && (
          <section className="market-summary">
            {match?.first ? (
              <MarketMatchResult match={match} results={session.results} />
            ) : (
              <>
                <h1>{match ? "玩家 1 完成" : session.practice ? "示範完成" : "今天的採買完成了"}</h1>
                {match && <p className="market-match-points">{marketScore(session.results, match.camera)} / 12 分</p>}
                <MarketRoundResult results={session.results} showAssistance={!match || match.camera} />
              </>
            )}
            <button className="market-primary" onClick={match && !match.first ? handOff : openSetup}>
              {match && !match.first ? "換玩家 2" : "回到設定"}
            </button>
          </section>
        )}
      </div>
    </main>
  );
}

function MarketRoundResult({ results, showAssistance }: {
  results: MarketResult[];
  showAssistance: boolean;
}) {
  const assisted = results.flatMap((result, index) => result.assisted ? [index + 1] : []);
  return (
    <>
      <div className="market-scores">
        {([["first", "首次答對"], ["hinted", "提示後答對"], ["revealed", "看過解答"]] as const).map(([key, label]) => (
          <div key={key}><span>{label}</span><strong>{results.filter((result) => result.outcome === key).length} 題</strong></div>
        ))}
      </div>
      {showAssistance && <p>教練代答 {assisted.length} 題{assisted.length > 0 && `（第 ${assisted.join("、")} 題）`}</p>}
    </>
  );
}

function MarketMatchResult({ match, results }: { match: Match; results: MarketResult[] }) {
  const rounds = [match.first ?? [], results];
  const [first, second] = rounds.map((items) => marketScore(items, match.camera));
  const headline = first === second ? "雙人挑戰平手" : `玩家 ${first > second ? 1 : 2} 獲勝`;
  return (
    <>
      <h1>{headline}</h1>
      <div className="market-match-results">
        {rounds.map((items, index) => (
          <section key={index} aria-label={`玩家 ${index + 1} 成績`}>
            <h2>玩家 {index + 1}</h2>
            <p className="market-match-points">{index === 0 ? first : second} / 12 分</p>
            <MarketRoundResult results={items} showAssistance={match.camera} />
          </section>
        ))}
      </div>
    </>
  );
}

function Product({ id, price = false, position }: { id: Good; price?: boolean; position?: number }) {
  return (
    <span className="market-product">
      {position && <span className="market-order" aria-label={`第 ${position} 樣`}>{position}</span>}
      <img src={assetUrl(`market/${id}.webp`)} alt="" width="418" height="418" draggable={false} />
      <strong>{goods[id].name}</strong>
      {price && <span className="market-price">{goods[id].price} 元</span>}
    </span>
  );
}
