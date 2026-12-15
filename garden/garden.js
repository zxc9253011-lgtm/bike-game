(() => {
  "use strict";

  const { levels, tokens, questions } = window.gardenPuzzles;
  const examQuestions = window.gardenExam.questions;
  const main = document.getElementById("garden");
  const view = document.getElementById("view");
  const panel = document.getElementById("camera");
  const video = document.getElementById("video");
  const cameraMessage = document.getElementById("camera-message");
  const calibrationLabel = document.getElementById("calibration-step");
  const cameraPlay = document.getElementById("camera-play");
  const maxGap = 650;
  const cover = ["sunflower", "butterfly", "watering-can", "leaf"];
  const sides = ["left", "right"];
  const examKeys = ["1", "2", "3", "4"];
  const examLetters = ["A", "B", "C", "D"];
  const examMotionText = {
    down: "左手移動選框，右手確認",
    left: "左手移動選框，請維持一下",
    right: "右手確認，請維持一下",
  };
  const stepText = {
    rest: "坐在畫面中央，雙手自然放下",
    left: "在舒服的範圍內抬左手",
    lowerLeft: "請放下左手",
    right: "在舒服的範圍內抬右手",
    lowerRight: "請放下右手",
    ready: "校正完成",
  };
  const motionText = {
    missing: "請回到畫面中央，讓雙肩和雙手入鏡",
    both: "請一次抬一隻手",
    down: "抬起一隻手，維持約 1 秒",
    left: "左手抬起，請維持一下",
    right: "右手抬起，請維持一下",
  };

  const game = {
    screen: "setup", level: "standard", duel: false, useCamera: false, scores: [],
    topic: new URLSearchParams(window.location.search).get("mode") === "exam" ? "exam" : "pattern",
    examSet: 0,
    round: null, paused: false, feedbackReady: false, feedbackTimer: 0,
  };
  let connection;
  let poseLoader;
  let step;
  let baseline;
  let threshold;
  let raised;
  let stable;
  let lastSample = -Infinity;
  let lock = true;
  let releasedAt = null;
  let held = null;
  let heldAt = 0;

  function player() {
    return game.scores.length ? 1 : 0;
  }

  function art(token) {
    return '<span class="garden-art" data-token="' + token + '" aria-hidden="true"></span>';
  }

  function tile(token) {
    return '<span class="garden-tile">' + art(token) + '<span>' + tokens[token].name + '</span></span>';
  }

  function button(action, label, extra = "") {
    return '<button type="button" data-action="' + action + '"' + extra + '>' + label + '</button>';
  }

  function setupView() {
    const exam = game.topic === "exam";
    const difficulty = Object.entries(levels).map(([key, name]) =>
      '<option value="' + key + '"' + (game.level === key ? " selected" : "") + '>' + name + '</option>').join("");
    const description = exam ? "練習國中教育會考歷屆試題。每輪 " + examQuestions(0).length +
      " 題，答完可看解析與官方來源。" : "看圖案怎麼重複，選出下一張。每輪 6 題，坐著就能玩。";
    return '<section class="garden-setup"><div><h1>花園接龍</h1><p>' + description + '</p>' +
      '<div class="garden-settings"><label class="garden-topic" for="garden-topic">題庫<select id="garden-topic">' +
      '<option value="pattern">圖案接龍</option><option value="exam"' + (exam ? " selected" : "") +
      '>國中會考</option></select></label><label for="play-mode">玩法<select id="play-mode">' +
      '<option value="solo">單人練習</option><option value="duel"' + (game.duel ? " selected" : "") + '>雙人輪流</option></select></label>' +
      (exam ? "" : '<label for="difficulty">難度<select id="difficulty">' + difficulty + '</select></label>') +
      '</div><p id="duel-guide"' + (game.duel ? "" : " hidden") + '>' +
      (exam ? "兩人各答一組不同的混合科考題。答對一題得一分，不限時。"
        : "兩人各玩一輪，同難度、不同題目。答對一題得一分，不限時。") + '</p>' +
      '<div class="garden-actions">' + button("calibrate", "攝影機抬手玩", ' class="garden-primary"') +
      button("keyboard", "使用鍵盤開始") + '</div></div>' +
      '<div class="garden-cover" aria-hidden="true">' + cover.map(art).join("") + '</div></section>';
  }

  function escapeText(value) {
    return value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character]);
  }

  function examView() {
    const round = game.round;
    const question = round.questions[round.index];
    const choices = question.choices.map((answer, index) => {
      const id = examKeys[index];
      const result = round.choice ? (id === question.correct ? "correct" : round.choice === id ? "incorrect" : "") : "";
      const selected = !round.choice && !game.paused && round.cursor === index;
      return '<button type="button" class="garden-choice" data-exam-option="' + id +
        '" data-selected="' + selected + '" data-answer="' + result + '" data-active="false"' +
        (round.choice || game.paused ? " disabled" : "") +
        '><span class="garden-side">' + examLetters[index] + '</span><span class="garden-exam-choice">' + escapeText(answer) + '</span></button>';
    }).join("");
    const status = game.paused ? "已暫停" : round.choice
      ? (game.useCamera ? "放下雙手，讀完解析再抬右手。" : "看完解析再按 Enter 或下一題。")
      : (game.useCamera ? examMotionText.down : "按 A 到 D、1 到 4，或直接點選。");
    const nextLabel = round.index + 1 === round.questions.length ? "查看成績" : "下一題";
    const feedback = round.choice
      ? '<div class="garden-feedback" role="status"><strong>' + (round.choice === question.correct ? "答對了" : "來看解析") +
        '</strong><span class="garden-exam-answer">' +
        (round.choice === question.correct ? "" : "正解 " + examLetters[examKeys.indexOf(question.correct)] + "。") +
        escapeText(question.explanation) +
        '</span><a class="garden-exam-source" href="' + escapeText(question.source.url) +
        '" target="_blank" rel="noopener noreferrer">' + escapeText(question.source.label) + ' · 官方題本與答案</a>' +
        button("continue", nextLabel, game.paused ? " disabled" : "") + '</div>' : "";
    return '<section class="garden-stage garden-exam"><div class="garden-statusbar"><span>' +
      (game.duel ? "玩家 " + (player() + 1) + " · " : "") + escapeText(question.subject) +
      '</span><span>第 ' + (round.index + 1) + ' / ' + round.questions.length + ' 題</span><span>得分 ' + round.score + '</span></div>' +
      (question.context ? '<p class="garden-exam-prompt">' + escapeText(question.context) + '</p>' : "") +
      '<h1>' + escapeText(question.prompt) + '</h1><div class="garden-exam-choices">' + choices + '</div>' + feedback +
      '<p class="garden-motion-status garden-exam-controls" id="motion-status" role="status">' + status + '</p>' +
      (game.paused ? '<div class="garden-paused" aria-hidden="true">已暫停</div>' : '') + coachControls(round) + '</section>';
  }

  function coachControls(round) {
    return '<footer class="garden-coach" aria-label="教練控制">' + button("pause", game.paused ? "繼續" : "暫停") +
      button("read", round.choice ? "朗讀解說" : "朗讀題目", game.paused ? " disabled" : "") +
      (game.useCamera ? button("calibrate", "重新校正") : "") + button("setup", "結束本輪") + '</footer>';
  }

  function playingView() {
    if (game.topic === "exam") return examView();
    const round = game.round;
    const question = round.questions[round.index];
    const choices = sides.map((side, index) => {
      const result = round.choice ? (question.correct === side ? "correct" : round.choice === side ? "incorrect" : "") : "";
      return '<button class="garden-choice" data-side="' + side + '" data-answer="' + result + '" data-active="false"' +
        (round.choice || game.paused ? " disabled" : "") +
        '><span class="garden-side">' + (side === "left" ? "左手選" : "右手選") + '</span>' +
        tile(question.choices[index]) + '</button>';
    }).join("");
    const hint = game.paused ? "已暫停" : game.useCamera ? motionText.down : "按 ← 或 →，也可以直接點圖案。";
    const feedback = round.choice
      ? '<div class="garden-feedback" role="status"><strong>' +
        (round.choice === question.correct ? "答對了" : "一起看看規律") + '</strong><span>' +
        question.explanation + '</span>' + (game.useCamera
          ? '<span>放下雙手後繼續。</span>' + button("continue", "教練繼續", game.feedbackReady && !game.paused ? "" : " hidden") : "") + '</div>'
      : '<p class="garden-motion-status" id="motion-status" role="status">' + hint + '</p>';
    return '<section class="garden-stage"><div class="garden-statusbar"><span>' +
      (game.duel ? "玩家 " + (player() + 1) : levels[game.level]) + '</span><span>第 ' + (round.index + 1) +
      ' / ' + round.questions.length + ' 題</span><span>得分 ' + round.score + '</span></div>' +
      '<h1>接下來是哪一張？</h1><ol class="garden-sequence" aria-label="依序出現的圖案">' +
      question.sequence.map((token) => '<li>' + tile(token) + '</li>').join("") +
      '<li class="garden-missing" aria-label="下一張待選">?</li></ol><div class="garden-choices">' + choices + '</div>' +
      feedback + (game.paused ? '<div class="garden-paused" aria-hidden="true">已暫停</div>' : '') +
      coachControls(round) + '</section>';
  }

  function handoffView() {
    const text = game.useCamera ? "請玩家 1 離開鏡頭，玩家 2 坐好後開始校正。" : "請玩家 2 接手鍵盤，準備回答另一組題目。";
    return '<section class="garden-result"><h1>換玩家 2</h1><p>' + text + '</p><div class="garden-actions">' +
      button(game.useCamera ? "calibrate" : "keyboard", "玩家 2 開始", ' class="garden-primary"') +
      button("setup", "結束挑戰") + '</div></section>';
  }

  function resultsView() {
    const title = !game.duel ? (game.topic === "exam" ? "會考練習完成" : "花園接龍完成") : game.scores[0] === game.scores[1] ? "雙人挑戰平手"
      : "玩家 " + (game.scores[0] > game.scores[1] ? 1 : 2) + " 獲勝";
    const maxScore = game.topic === "exam" ? examQuestions(0).length : questions(game.level, 0).length;
    const cards = game.scores.map((score, index) => '<section><h2>' + (game.duel ? "玩家 " + (index + 1)
      : "本輪得分") + '</h2><strong>' + score + ' / ' + maxScore + ' 分</strong></section>').join("");
    return '<section class="garden-result"><h1>' + title + '</h1><div class="garden-results">' + cards +
      '</div><div class="garden-actions">' + (!game.duel && game.topic === "exam"
        ? button("next-exam-set", "再練另一組", ' class="garden-primary"') : "") +
      button("setup", "返回設定") + '</div></section>';
  }

  function render() {
    panel.hidden = game.screen !== "calibrate" && !(game.screen === "game" && game.useCamera);
    panel.className = game.screen === "calibrate" ? "garden-camera-panel" : "garden-camera-hidden";
    if (game.screen === "calibrate") {
      document.getElementById("calibration-title").textContent = game.duel ? "玩家 " + (player() + 1) + " 校正" : "抬手校正";
      updateCalibration();
      document.getElementById("calibration-exam").hidden = game.topic !== "exam";
      view.innerHTML = "";
      return;
    }
    const views = { setup: setupView, game: playingView, handoff: handoffView, done: resultsView };
    view.innerHTML = views[game.screen]();
  }

  function resetHold() {
    lock = true;
    held = null;
    releasedAt = null;
    lastSample = -Infinity;
  }

  function clearFeedback() {
    window.clearTimeout(game.feedbackTimer);
    game.feedbackReady = false;
  }

  function readyFeedback() {
    if (!game.round?.choice || game.paused) return;
    if (game.topic === "exam") {
      game.feedbackReady = true;
      return;
    }
    game.feedbackTimer = window.setTimeout(() => {
      game.feedbackReady = true;
      if (!game.useCamera || (!lock && releasedAt !== null)) advance(true);
      else {
        const coach = view.querySelector('[data-action="continue"]');
        if (coach) coach.hidden = false;
      }
    }, 2900);
  }

  function startRound(useCamera) {
    if (useCamera && step !== "ready") return;
    if (!game.round) {
      const items = game.topic === "exam" ? examQuestions(game.duel ? player() : game.examSet) : questions(game.level, player());
      game.round = { questions: items, index: 0, score: 0, choice: null, cursor: 0 };
    }
    game.screen = "game";
    game.useCamera = useCamera;
    game.paused = false;
    clearFeedback();
    resetHold();
    render();
    readyFeedback();
  }

  function choose(side) {
    const round = game.round;
    if (game.screen !== "game" || game.paused || !round || round.choice) return;
    if (!(game.topic === "exam" ? examKeys : sides).includes(side)) return;
    round.choice = side;
    round.score += Number(side === round.questions[round.index].correct);
    resetHold();
    clearFeedback();
    render();
    readyFeedback();
  }

  function advance(released) {
    const round = game.round;
    if (game.screen !== "game" || game.paused || !round?.choice || !game.feedbackReady) return;
    clearFeedback();
    stopSpeech();
    if (!released) resetHold();
    if (round.index + 1 < round.questions.length) {
      round.index++;
      round.choice = null;
      round.cursor = 0;
    } else {
      game.scores.push(round.score);
      game.round = null;
      stopCamera();
      game.screen = game.duel && game.scores.length === 1 ? "handoff" : "done";
    }
    render();
  }

  function updateCalibration() {
    calibrationLabel.textContent = stepText[step];
    cameraPlay.disabled = step !== "ready";
    cameraPlay.textContent = game.round ? "回到原題" : step === "ready" ? "開始遊戲" : "校正完成後開始";
  }

  function routeGesture(lifts, now) {
    if (now - lastSample > maxGap) {
      stable = null;
      raised = [false, false];
      resetHold();
    }
    lastSample = now;
    if (!lifts) {
      stable = null;
      if (game.screen === "game") judge("missing", now);
      return;
    }
    if (step !== "ready") {
      const gains = lifts.map((lift, index) => lift - baseline[index]);
      const followingStep = { left: "lowerLeft", lowerLeft: "right", right: "lowerRight", lowerRight: "ready" };
      const expected = step === "rest" ? lifts.every((lift) => lift < -0.12)
        : step === "left" ? gains[0] >= 0.12 && gains[1] < 0.12
        : step === "right" ? gains[1] >= 0.12 && gains[0] < threshold[0] * 0.66
        : gains.every((gain, index) => gain < threshold[index] * 0.66);
      if (!expected) { stable = null; return; }
      stable ||= { since: now, count: 0, totals: [0, 0] };
      stable.count++;
      lifts.forEach((lift, index) => { stable.totals[index] += lift; });
      if (stable.count < 3 || now - stable.since < (step === "rest" ? 400 : 280)) return;
      const average = stable.totals.map((sum) => sum / stable.count);
      if (step === "rest") baseline = average;
      if (step === "left" || step === "right") {
        const side = step === "left" ? 0 : 1;
        threshold[side] = Math.max(0.085, (average[side] - baseline[side]) * 0.55);
      }
      step = step === "rest" ? "left" : followingStep[step];
      stable = null;
      updateCalibration();
      return;
    }
    const sides = lifts.map((lift, index) =>
      lift - baseline[index] >= threshold[index] * (raised[index] ? 0.66 : 1));
    raised = sides;
    judge(sides[0] ? (sides[1] ? "both" : "left") : sides[1] ? "right" : "down", now);
  }

  function moveExam(direction, focus = false) {
    const round = game.round;
    if (game.paused || !round || round.choice) return;
    round.cursor = (round.cursor + direction + examKeys.length) % examKeys.length;
    for (const choice of view.querySelectorAll("[data-exam-option]")) {
      const selected = choice.dataset.examOption === examKeys[round.cursor];
      choice.dataset.selected = String(selected);
      if (selected && focus) choice.focus({ preventScroll: true });
    }
  }

  function judgeExam(gesture, now) {
    const round = game.round;
    const valid = !lock && (round.choice ? gesture === "right" : sides.includes(gesture));
    if (!valid) held = null;
    else if (held !== gesture) { held = gesture; heldAt = now; }
    const progress = held ? Math.min(1, (now - heldAt) / 1000) : 0;
    if (held && progress === 1) {
      const action = held;
      resetHold();
      if (round.choice) advance(true);
      else if (action === "left") moveExam(1);
      else choose(examKeys[round.cursor]);
      return;
    }
    for (const choice of view.querySelectorAll("[data-exam-option]")) {
      const active = held === "right" && choice.dataset.examOption === examKeys[round.cursor];
      choice.dataset.active = String(active);
      choice.style.setProperty("--hold", active ? (progress * 100) + "%" : "0%");
    }
    const readout = document.getElementById("motion-status");
    const message = lock && sides.includes(gesture) ? "請先放下雙手" : round.choice
      ? (gesture === "missing" || gesture === "both" ? motionText[gesture]
        : gesture === "right" ? "維持右手，繼續下一題" : "讀完解析後，抬右手繼續。")
      : (examMotionText[gesture] ?? motionText[gesture]);
    if (readout && readout.textContent !== message) readout.textContent = message;
  }

  function judge(gesture, now) {
    if (game.screen !== "game" || game.paused) return;
    if (gesture === "down") {
      releasedAt ??= now;
      if (now - releasedAt >= 140) lock = false;
    } else releasedAt = null;
    if (game.topic === "exam") {
      judgeExam(gesture, now);
      return;
    }
    if (game.round.choice) {
      if (game.feedbackReady && !lock && releasedAt !== null) advance(true);
      return;
    }
    if (lock || !sides.includes(gesture)) held = null;
    else if (held !== gesture) { held = gesture; heldAt = now; }
    const progress = held ? Math.min(1, (now - heldAt) / 1000) : 0;
    if (held && progress === 1) { choose(held); return; }
    for (const choice of view.querySelectorAll("[data-side]")) {
      choice.dataset.active = String(choice.dataset.side === held);
      choice.style.setProperty("--hold", choice.dataset.side === held ? (progress * 100) + "%" : "0%");
    }
    const readout = document.getElementById("motion-status");
    const message = lock && sides.includes(gesture) ? "請先放下雙手" : motionText[gesture];
    if (readout && readout.textContent !== message) readout.textContent = message;
  }

  function seatedHands(points, aspect) {
    const required = [11, 12, 15, 16].map((index) => points?.[index]);
    if (required.some((p) => !p || (p.visibility ?? 0) < 0.5 ||
      !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
      p.x <= 0.01 || p.x >= 0.99 || p.y <= 0.01 || p.y >= 0.99)) return null;
    const [sl, sr, wl, wr] = required;
    const width = Math.abs(sl.x - sr.x) * aspect;
    const center = (sl.x + sr.x) / 2;
    if (!Number.isFinite(width) || width < 0.13 || center < 0.23 || center > 0.77) return null;
    return [(sl.y - wl.y) / width, (sr.y - wr.y) / width];
  }

  function loadPose() {
    if (window.Pose) return Promise.resolve(window.Pose);
    poseLoader ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "../pose/pose.js";
      function fail() {
        script.remove();
        poseLoader = null;
        reject(new Error("無法載入辨識模型"));
      }
      script.onload = () => window.Pose ? resolve(window.Pose) : fail();
      script.onerror = fail;
      document.head.appendChild(script);
    });
    return poseLoader;
  }

  function stopCamera() {
    const retired = connection;
    connection = undefined;
    if (!retired) return;
    cancelAnimationFrame(retired.frame);
    window.clearInterval(retired.watchdog);
    retired.stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    if (retired.model) void Promise.resolve(retired.pending).catch(() => undefined)
      .then(() => retired.model.close()).catch(() => undefined);
  }

  function deadline(operation, ms) {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("攝影機辨識逾時")), ms);
      Promise.resolve(operation).then((result) => {
        window.clearTimeout(timer);
        resolve(result);
      }, (error) => {
        window.clearTimeout(timer);
        reject(error);
      });
    });
  }

  async function beginCalibration() {
    stopSpeech();
    stopCamera();
    clearFeedback();
    resetHold();
    game.screen = "calibrate";
    game.useCamera = true;
    game.paused = false;
    step = "rest";
    baseline = [0, 0];
    threshold = [0.12, 0.12];
    raised = [false, false];
    stable = null;
    cameraMessage.textContent = "正在開啟攝影機…";
    render();
    const local = { lastFrame: -Infinity, videoTime: -1, lastSeen: performance.now() };
    connection = local;

    function fail(message) {
      if (connection !== local) return;
      stopCamera();
      cameraMessage.textContent = message;
      if (game.screen === "calibrate") {
        step = "rest";
        updateCalibration();
      } else if (game.screen === "game") {
        resetHold();
        judge("missing", performance.now());
        const status = document.getElementById("motion-status");
        if (status) status.textContent = message;
      }
    }
    async function scan(now) {
      if (connection !== local) return;
      if (video.readyState >= 2 && video.currentTime !== local.videoTime && now - local.lastFrame >= 65) {
        local.lastFrame = now;
        local.videoTime = video.currentTime;
        try {
          local.pending = local.model.send({ image: video });
          await deadline(local.pending, 6000);
          local.pending = null;
        } catch {
          fail("辨識已中斷，請重新校正或使用鍵盤。");
          return;
        }
      }
      if (connection === local) local.frame = requestAnimationFrame(scan);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      });
      if (connection !== local) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      local.stream = stream;
      stream.getVideoTracks().forEach((track) =>
        track.addEventListener("ended", () => fail("攝影機已中斷，請重新連線。")));
      video.srcObject = stream;
      await video.play();
    } catch {
      fail("無法開啟攝影機。請確認裝置連線和瀏覽器權限。");
      return;
    }
    if (connection !== local) return;
    cameraMessage.textContent = "正在載入動作辨識…";
    try {
      const Pose = await deadline(loadPose(), 18000);
      if (connection !== local) return;
      local.model = new Pose({ locateFile: (file) => "../pose/" + file });
      local.model.setOptions({
        modelComplexity: 0, smoothLandmarks: true, enableSegmentation: false,
        minDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      local.model.onResults((result) => {
        if (connection !== local) return;
        local.lastSeen = performance.now();
        routeGesture(seatedHands(result.poseLandmarks, video.videoWidth / video.videoHeight), local.lastSeen);
      });
      local.pending = local.model.initialize();
      await deadline(local.pending, 20000);
      local.pending = null;
      if (connection !== local) return;
      cameraMessage.textContent = "請讓肩膀和雙手保持在畫面內。";
      local.watchdog = window.setInterval(() => {
        const now = performance.now();
        if (now - local.lastSeen > maxGap) {
          resetHold();
          routeGesture(null, now);
        }
      }, 150);
      local.frame = requestAnimationFrame(scan);
    } catch {
      fail("辨識模型載入失敗。請重新校正或使用鍵盤。");
    }
  }

  function stopSpeech() {
    window.speechSynthesis?.cancel();
  }

  function speak() {
    if (!game.round || game.paused || typeof SpeechSynthesisUtterance === "undefined") return;
    const question = game.round.questions[game.round.index];
    let words = question.explanation;
    if (!game.round.choice && game.topic === "exam") {
      words = [question.context, question.prompt, ...question.choices.map((item, index) =>
        "選項 " + (index + 1) + "。" + item)].filter(Boolean).join("。");
    } else if (!game.round.choice) {
      const list = question.sequence.map((token) => tokens[token].name).join("、");
      words = list + "。接下來是哪一張？左邊是" +
        tokens[question.choices[0]].name + "，右邊是" + tokens[question.choices[1]].name + "。";
    }
    const line = new SpeechSynthesisUtterance(words);
    line.lang = "zh-TW";
    line.rate = 0.9;
    stopSpeech();
    window.speechSynthesis?.speak(line);
  }

  function nextExamSet() {
    if (game.screen !== "done" || game.topic !== "exam" || game.duel) return;
    game.examSet = 1 - game.examSet;
    game.scores = [];
    if (game.useCamera) void beginCalibration();
    else startRound(false);
  }

  function resetGame() {
    stopCamera();
    stopSpeech();
    clearFeedback();
    game.screen = "setup";
    game.paused = false;
    game.round = null;
    game.scores = [];
    render();
  }

  function pause() {
    game.paused = !game.paused;
    stopSpeech();
    clearFeedback();
    resetHold();
    render();
    readyFeedback();
  }

  main.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target || target.disabled) return;
    const option = target.dataset.side ?? target.dataset.examOption;
    if (option) { choose(option); return; }
    const actions = {
      calibrate: beginCalibration, "camera-play": () => startRound(true), keyboard: () => startRound(false),
      setup: resetGame, continue: () => advance(false), "next-exam-set": nextExamSet, pause, read: speak,
    };
    actions[target.dataset.action]?.();
  });
  main.addEventListener("change", (event) => {
    if (event.target.id === "garden-topic") {
      game.topic = event.target.value === "exam" ? "exam" : "pattern";
      render();
      document.getElementById("garden-topic").focus();
      return;
    }
    if (event.target.id === "play-mode") {
      game.duel = event.target.value === "duel";
      document.getElementById("duel-guide").hidden = !game.duel;
    }
    if (event.target.id === "difficulty" && event.target.value in levels) game.level = event.target.value;
  });
  const fullscreen = document.getElementById("fullscreen");
  function syncFullscreen() {
    fullscreen.textContent = document.fullscreenElement === main || main.classList.contains("garden-expanded")
      ? "退出全螢幕" : "全螢幕";
  }
  fullscreen.addEventListener("click", async () => {
    if (document.fullscreenElement === main) await document.exitFullscreen();
    else if (main.classList.contains("garden-expanded")) main.classList.remove("garden-expanded");
    else if (!main.requestFullscreen) main.classList.add("garden-expanded");
    else {
      try { await main.requestFullscreen(); } catch { main.classList.add("garden-expanded"); }
    }
    syncFullscreen();
  });
  document.addEventListener("fullscreenchange", syncFullscreen);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { main.classList.remove("garden-expanded"); syncFullscreen(); }
    if (game.screen !== "game" || event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
    if (game.topic === "exam") {
      const round = game.round;
      if (game.paused || !round || event.target instanceof HTMLSelectElement) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        moveExam(event.key === "ArrowLeft" ? -1 : 1, event.target.matches?.("[data-exam-option]"));
      } else if (examKeys.includes(event.key) || examLetters.includes(event.key.toUpperCase())) {
        event.preventDefault();
        choose(examKeys.includes(event.key) ? event.key : examKeys[examLetters.indexOf(event.key.toUpperCase())]);
      } else if (event.key === "Enter" && (!event.target.matches?.("button, a") ||
        event.target.matches?.("[data-exam-option]"))) {
        event.preventDefault();
        if (round.choice) advance(false);
        else choose(examKeys[round.cursor]);
      }
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      choose(event.key === "ArrowLeft" ? "left" : "right");
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && game.screen === "game" && !game.paused) pause();
  });
  window.addEventListener("pagehide", () => { stopCamera(); stopSpeech(); });
  render();
})();
