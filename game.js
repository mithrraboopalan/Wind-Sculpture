(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;  // 1280
  const H = canvas.height; // 720

  const gearCountEl = document.getElementById("gear-count");
  const gearTotalEl = document.getElementById("gear-total");
  const levelBadgeEl = document.getElementById("level-badge");
  const levelTitleEl = document.getElementById("level-title");
  const levelBtn = document.getElementById("level-btn");
  const muteBtn = document.getElementById("mute-btn");
  const restartBtn = document.getElementById("restart-btn");
  const replayBtn = document.getElementById("replay-btn");
  const nextBtn = document.getElementById("next-btn");
  const startOverlayEl = document.getElementById("start-overlay");
  const startBtn = document.getElementById("start-btn");
  const overlayEl = document.getElementById("overlay");
  const overlayEyebrowEl = document.getElementById("overlay-eyebrow");
  const finalTitleEl = document.getElementById("final-title");
  const finalGearsEl = document.getElementById("final-gears");
  const finalTimeEl = document.getElementById("final-time");
  const finalScoreEl = document.getElementById("final-score");

  // --- Audio (subtle procedural Web Audio) ---
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, endFreq, dur, type = "sine", vol = 0.08) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function sfxJump() {
    playTone(190, 340, 0.12, "triangle", 0.08);
  }

  function sfxLand() {
    playTone(120, 65, 0.08, "sine", 0.06);
  }

  function sfxGear() {
    playTone(660, 880, 0.11, "triangle", 0.09);
    setTimeout(() => playTone(990, 1320, 0.18, "sine", 0.07), 55);
  }

  function sfxWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => playTone(n, n, 0.35, "triangle", 0.08), i * 95);
    });
  }

  function sfxFreeze() {
    playTone(520, 210, 0.24, "sine", 0.09);
    setTimeout(() => playTone(780, 320, 0.2, "triangle", 0.06), 60);
  }

  function sfxUnfreeze() {
    playTone(240, 440, 0.16, "triangle", 0.06);
  }

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
  });

  // --- Input ---
  const keys = {
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
  };

  function setKey(code, down) {
    if (code === "ArrowLeft" || code === "KeyA") keys.left = down;
    if (code === "ArrowRight" || code === "KeyD") keys.right = down;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      if (down && !keys.jump) keys.jumpPressed = true;
      keys.jump = down;
    }
    if (down && code === "KeyR") {
      resetLevel();
    }
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    ensureAudio();
    setKey(e.code, true);
  });

  window.addEventListener("keyup", (e) => {
    setKey(e.code, false);
  });

  let started = false;
  startBtn.addEventListener("click", () => {
    ensureAudio();
    started = true;
    startOverlayEl.classList.add("hidden");
  });

  restartBtn.addEventListener("click", resetLevel);
  replayBtn.addEventListener("click", resetLevel);
  levelBtn.addEventListener("click", () => {
    loadLevel((currentLevel + 1) % levels.length);
  });
  nextBtn.addEventListener("click", () => {
    loadLevel((currentLevel + 1) % levels.length);
  });

  // --- Level Definitions ---
  const GRAVITY = 1550;
  const MOVE_SPEED = 300;
  const JUMP_VEL = -610;
  const COYOTE_TIME = 0.12;
  const JUMP_BUFFER = 0.12;
  const FREEZE_DURATION = 2.5;
  const DISC_COOLDOWN = 1.5;

  const levels = [
    {
      badge: "LEVEL 1",
      title: "Windmill Workshop",
      theme: "workshop",
      spawn: { x: 56, y: 590 },
      updraft: { x: 605, y: 280, w: 115, h: 370, force: -1950 },
      goal: { x: 1095, y: 145, w: 92, h: 100 },
      platforms: [
        { x: 0, y: 650, w: 1280, h: 70, kind: "floor" },
        { x: 75, y: 540, w: 170, h: 24, kind: "wood" },
        { x: 355, y: 455, w: 185, h: 22, kind: "conveyor", beltSpeed: 105 },
        { x: 100, y: 345, w: 175, h: 22, kind: "wood" },
        { x: 435, y: 295, w: 205, h: 22, kind: "conveyor", beltSpeed: -105 },
        { x: 775, y: 495, w: 150, h: 22, kind: "wood" },
        { x: 995, y: 245, w: 235, h: 26, kind: "brass" },
        {
          x: 790, y: 350, w: 125, h: 20, kind: "lift",
          baseY: 365, ampY: 82, speed: 1.25, phase: 0, prevY: 350,
        },
      ],
      rotatingGears: [
        { x: 315, y: 555, r: 40, teeth: 10, speed: 0.92, spoke: 5, angle: 0 },
        { x: 725, y: 285, r: 42, teeth: 10, speed: -0.86, spoke: 5, angle: 0 },
        { x: 960, y: 325, r: 36, teeth: 9, speed: 0.95, spoke: 4, angle: 0 },
      ],
      bgGears: [
        { x: 240, y: 230, r: 92, teeth: 14, speed: 0.32, color: "#7a5824", spoke: 5 },
        { x: 358, y: 318, r: 58, teeth: 9, speed: -0.49, color: "#61441b", spoke: 4 },
        { x: 650, y: 520, r: 105, teeth: 16, speed: 0.24, color: "#5e431c", spoke: 6 },
        { x: 798, y: 585, r: 56, teeth: 9, speed: -0.42, color: "#7c5823", spoke: 4 },
        { x: 1060, y: 440, r: 118, teeth: 18, speed: -0.22, color: "#694a1f", spoke: 6 },
        { x: 1185, y: 312, r: 62, teeth: 10, speed: 0.39, color: "#805b24", spoke: 5 },
        { x: 520, y: 170, r: 68, teeth: 11, speed: 0.36, color: "#73511f", spoke: 5 },
        { x: 615, y: 110, r: 44, teeth: 7, speed: -0.56, color: "#8c6429", spoke: 4 },
      ],
      shutterDiscs: [
        { x: 255, y: 506, r: 18 },
        { x: 525, y: 422, r: 18 },
        { x: 890, y: 462, r: 18 },
      ],
      orbs: [
        { x: 190, y: 495 },
        { x: 460, y: 410 },
        { x: 215, y: 300 },
        { x: 555, y: 250 },
        { x: 662, y: 390 },
        { x: 850, y: 450 },
        { x: 858, y: 250 },
        { x: 1020, y: 200 },
      ],
    },
    {
      badge: "LEVEL 2",
      title: "Gear Factory",
      theme: "factory",
      spawn: { x: 68, y: 590 },
      updraft: { x: 1055, y: 270, w: 120, h: 380, force: -2000 },
      goal: { x: 85, y: 130, w: 92, h: 100 },
      platforms: [
        { x: 0, y: 650, w: 1280, h: 70, kind: "floor" },
        // Lower-left to mid assembly steps (wider boarding gaps)
        { x: 235, y: 555, w: 145, h: 22, kind: "conveyor", beltSpeed: 125 },
        { x: 525, y: 495, w: 175, h: 22, kind: "conveyor", beltSpeed: -125 },
        // Right factory balcony
        { x: 825, y: 560, w: 165, h: 22, kind: "brass" },
        // Upper-right walkway after updraft
        { x: 975, y: 280, w: 205, h: 22, kind: "conveyor", beltSpeed: -115 },
        // High central furnace bridge
        { x: 475, y: 255, w: 215, h: 22, kind: "conveyor", beltSpeed: 115 },
        // Upper-left Exit Gate terrace
        { x: 55, y: 230, w: 195, h: 26, kind: "brass" },
        // Moving gear-driven vertical lift (center-right)
        {
          x: 795, y: 375, w: 120, h: 20, kind: "lift",
          baseY: 385, ampY: 92, speed: 1.25, phase: 0.8, prevY: 375,
        },
        // Second moving lift (upper-left gap)
        {
          x: 315, y: 340, w: 105, h: 20, kind: "lift",
          baseY: 350, ampY: 74, speed: 1.4, phase: 2.1, prevY: 340,
        },
      ],
      rotatingGears: [
        { x: 455, y: 570, r: 42, teeth: 10, speed: -1.05, spoke: 5, angle: 0 },
        { x: 640, y: 380, r: 44, teeth: 12, speed: 0.92, spoke: 6, angle: 0 },
        { x: 870, y: 265, r: 38, teeth: 9, speed: -1.0, spoke: 4, angle: 0 },
        { x: 355, y: 220, r: 36, teeth: 9, speed: 1.08, spoke: 4, angle: 0 },
      ],
      bgGears: [
        { x: 180, y: 420, r: 100, teeth: 16, speed: 0.25, color: "#3d464f", spoke: 6 },
        { x: 312, y: 492, r: 58, teeth: 9, speed: -0.44, color: "#4f3f2c", spoke: 4 },
        { x: 640, y: 190, r: 125, teeth: 18, speed: -0.2, color: "#343d45", spoke: 6 },
        { x: 820, y: 480, r: 95, teeth: 15, speed: 0.28, color: "#424b54", spoke: 5 },
        { x: 965, y: 410, r: 62, teeth: 10, speed: -0.42, color: "#544129", spoke: 4 },
        { x: 1120, y: 180, r: 85, teeth: 14, speed: 0.3, color: "#3a424a", spoke: 5 },
      ],
      shutterDiscs: [
        { x: 325, y: 520, r: 18 },
        { x: 620, y: 460, r: 18 },
        { x: 595, y: 220, r: 18 },
      ],
      orbs: [
        { x: 180, y: 500 },
        { x: 325, y: 510 },
        { x: 465, y: 445 },
        { x: 615, y: 440 },
        { x: 910, y: 510 },
        { x: 1115, y: 430 },
        { x: 1080, y: 235 },
        { x: 690, y: 210 },
        { x: 510, y: 210 },
        { x: 225, y: 185 },
      ],
    },
    {
      badge: "LEVEL 3",
      title: "Wind-Powered Factory",
      theme: "windfactory",
      spawn: { x: 56, y: 590 },
      updraft: { x: 575, y: 210, w: 130, h: 440, force: -2050 },
      goal: { x: 1095, y: 130, w: 92, h: 100 },
      platforms: [
        { x: 0, y: 650, w: 1280, h: 70, kind: "floor" },
        // Multiple alternating conveyor belt platforms (tighter landing gaps)
        { x: 100, y: 560, w: 185, h: 22, kind: "conveyor", beltSpeed: 140 },
        { x: 365, y: 485, w: 175, h: 22, kind: "conveyor", beltSpeed: -125 },
        { x: 750, y: 540, w: 195, h: 22, kind: "conveyor", beltSpeed: -140 },
        { x: 1000, y: 450, w: 180, h: 22, kind: "conveyor", beltSpeed: 120 },
        { x: 135, y: 355, w: 195, h: 22, kind: "conveyor", beltSpeed: 130 },
        { x: 745, y: 325, w: 185, h: 22, kind: "conveyor", beltSpeed: -130 },
        // Turbine gallery bridges & Exit Gate terrace
        { x: 405, y: 255, w: 155, h: 22, kind: "brass" },
        { x: 1005, y: 230, w: 225, h: 26, kind: "brass" },
      ],
      rotatingGears: [
        { x: 330, y: 580, r: 38, teeth: 10, speed: 1.08, spoke: 5, angle: 0 },
        { x: 372, y: 325, r: 40, teeth: 10, speed: -1.12, spoke: 5, angle: 0 },
        { x: 965, y: 285, r: 38, teeth: 9, speed: 1.18, spoke: 4, angle: 0 },
        { x: 960, y: 515, r: 36, teeth: 9, speed: -1.05, spoke: 4, angle: 0 },
        { x: 640, y: 225, r: 34, teeth: 9, speed: 1.15, spoke: 4, angle: 0 },
      ],
      bgGears: [
        { x: 260, y: 220, r: 108, teeth: 16, speed: 0.34, color: "#2d5554", spoke: 6 },
        { x: 408, y: 290, r: 64, teeth: 10, speed: -0.52, color: "#5e4a2b", spoke: 4 },
        { x: 640, y: 420, r: 122, teeth: 18, speed: -0.26, color: "#264647", spoke: 6 },
        { x: 990, y: 205, r: 98, teeth: 15, speed: 0.38, color: "#325c59", spoke: 5 },
        { x: 1120, y: 320, r: 58, teeth: 9, speed: -0.6, color: "#664c28", spoke: 4 },
      ],
      shutterDiscs: [
        { x: 195, y: 525, r: 18 },
        { x: 235, y: 320, r: 18 },
        { x: 840, y: 290, r: 18 },
      ],
      orbs: [
        { x: 255, y: 515 },
        { x: 330, y: 515 },
        { x: 455, y: 440 },
        { x: 640, y: 495 },
        { x: 850, y: 495 },
        { x: 960, y: 445 },
        { x: 1090, y: 405 },
        { x: 640, y: 345 },
        { x: 235, y: 295 },
        { x: 482, y: 210 },
        { x: 640, y: 168 },
        { x: 965, y: 222 },
      ],
    },
    {
      badge: "LEVEL 4",
      title: "Storm Spire",
      theme: "storm",
      spawn: { x: 56, y: 590 },
      updraft: { x: 1085, y: 195, w: 120, h: 455, force: -2100 },
      goal: { x: 594, y: 68, w: 92, h: 100 },
      platforms: [
        { x: 0, y: 650, w: 1280, h: 70, kind: "floor" },
        // Lower elevated launch decks (narrower ledges, wider gaps)
        { x: 60, y: 555, w: 130, h: 22, kind: "brass" },
        { x: 295, y: 485, w: 145, h: 22, kind: "conveyor", beltSpeed: 150 },
        { x: 550, y: 540, w: 160, h: 22, kind: "conveyor", beltSpeed: -145 },
        { x: 820, y: 480, w: 135, h: 22, kind: "brass" },
        // Mid-high skywalk tiers
        { x: 75, y: 340, w: 150, h: 22, kind: "conveyor", beltSpeed: 145 },
        { x: 355, y: 295, w: 135, h: 22, kind: "brass" },
        { x: 785, y: 295, w: 150, h: 22, kind: "conveyor", beltSpeed: -145 },
        { x: 1005, y: 225, w: 145, h: 22, kind: "brass" },
        // Summit Final Exit Gate platform
        { x: 555, y: 168, w: 170, h: 26, kind: "brass" },
        // Dual faster moving vertical storm lifts
        {
          x: 205, y: 420, w: 92, h: 20, kind: "lift",
          baseY: 425, ampY: 74, speed: 1.55, phase: 0.2, prevY: 420,
        },
        {
          x: 615, y: 355, w: 92, h: 20, kind: "lift",
          baseY: 360, ampY: 82, speed: 1.65, phase: 1.9, prevY: 355,
        },
      ],
      rotatingGears: [
        { x: 255, y: 540, r: 36, teeth: 9, speed: 1.95, spoke: 4, angle: 0 },
        { x: 505, y: 515, r: 38, teeth: 10, speed: -2.05, spoke: 5, angle: 0 },
        { x: 770, y: 455, r: 36, teeth: 9, speed: 2.1, spoke: 4, angle: 0 },
        { x: 530, y: 245, r: 34, teeth: 9, speed: -2.2, spoke: 4, angle: 0 },
        { x: 755, y: 245, r: 34, teeth: 9, speed: 2.2, spoke: 4, angle: 0 },
      ],
      bgGears: [
        { x: 210, y: 210, r: 118, teeth: 18, speed: 0.36, color: "#2d3548", spoke: 6 },
        { x: 375, y: 270, r: 68, teeth: 10, speed: -0.58, color: "#3d3b4f", spoke: 4 },
        { x: 640, y: 390, r: 145, teeth: 20, speed: -0.24, color: "#252b3b", spoke: 6 },
        { x: 1020, y: 215, r: 110, teeth: 16, speed: 0.4, color: "#2f384c", spoke: 5 },
        { x: 1165, y: 340, r: 64, teeth: 10, speed: -0.62, color: "#423a48", spoke: 4 },
      ],
      shutterDiscs: [
        { x: 378, y: 454, r: 18 },
        { x: 165, y: 310, r: 18 },
        { x: 860, y: 265, r: 18 },
      ],
      orbs: [
        { x: 125, y: 510 },
        { x: 255, y: 472 },
        { x: 368, y: 405 },
        { x: 505, y: 445 },
        { x: 630, y: 495 },
        { x: 888, y: 435 },
        { x: 1145, y: 380 },
        { x: 1078, y: 180 },
        { x: 860, y: 220 },
        { x: 755, y: 180 },
        { x: 640, y: 280 },
        { x: 530, y: 180 },
        { x: 422, y: 250 },
        { x: 150, y: 265 },
      ],
    },
    {
      badge: "LEVEL 5",
      title: "Celestial Foundry",
      theme: "celestial",
      spawn: { x: 56, y: 590 },
      updraft: { x: 585, y: 200, w: 110, h: 450, force: -2150 },
      goal: { x: 594, y: 68, w: 92, h: 100 },
      platforms: [
        { x: 0, y: 650, w: 1280, h: 70, kind: "floor" },
        // Outer orbital rings (lower decks)
        { x: 80, y: 550, w: 145, h: 22, kind: "brass" },
        { x: 320, y: 495, w: 145, h: 22, kind: "conveyor", beltSpeed: 145 },
        { x: 815, y: 495, w: 145, h: 22, kind: "conveyor", beltSpeed: -145 },
        { x: 1055, y: 550, w: 145, h: 22, kind: "brass" },
        // Mid celestial catwalks
        { x: 115, y: 345, w: 145, h: 22, kind: "conveyor", beltSpeed: 140 },
        { x: 1020, y: 345, w: 145, h: 22, kind: "conveyor", beltSpeed: -140 },
        // Narrow upper foundry balconies (final obstacle sequence)
        { x: 345, y: 255, w: 112, h: 22, kind: "brass" },
        { x: 823, y: 255, w: 112, h: 22, kind: "brass" },
        // Compact summit Exit Gate platform
        { x: 565, y: 168, w: 150, h: 26, kind: "brass" },
        // Dual narrow, fast celestial lifts (limited safe boarding windows)
        {
          x: 208, y: 440, w: 78, h: 20, kind: "lift",
          baseY: 438, ampY: 86, speed: 1.75, phase: 0, prevY: 440,
        },
        {
          x: 994, y: 440, w: 78, h: 20, kind: "lift",
          baseY: 438, ampY: 86, speed: 1.75, phase: Math.PI, prevY: 440,
        },
      ],
      rotatingGears: [
        { x: 515, y: 520, r: 38, teeth: 10, speed: 2.25, spoke: 5, angle: 0 },
        { x: 765, y: 520, r: 38, teeth: 10, speed: -2.25, spoke: 5, angle: 0 },
        { x: 520, y: 295, r: 34, teeth: 9, speed: -2.4, spoke: 4, angle: 0 },
        { x: 760, y: 295, r: 34, teeth: 9, speed: 2.4, spoke: 4, angle: 0 },
        { x: 280, y: 405, r: 32, teeth: 8, speed: 2.15, spoke: 4, angle: 0 },
        { x: 1000, y: 405, r: 32, teeth: 8, speed: -2.15, spoke: 4, angle: 0 },
      ],
      bgGears: [
        { x: 640, y: 380, r: 168, teeth: 24, speed: 0.14, color: "#5e431c", spoke: 8 },
        { x: 245, y: 235, r: 108, teeth: 16, speed: -0.22, color: "#4d3819", spoke: 6 },
        { x: 1035, y: 235, r: 108, teeth: 16, speed: 0.22, color: "#4d3819", spoke: 6 },
      ],
      shutterDiscs: [
        { x: 395, y: 458, r: 18 },
        { x: 885, y: 458, r: 18 },
        { x: 640, y: 365, r: 18 },
        { x: 192, y: 310, r: 18 },
      ],
      orbs: [
        { x: 155, y: 505 },
        { x: 395, y: 410 },
        { x: 515, y: 460 },
        { x: 765, y: 460 },
        { x: 885, y: 410 },
        { x: 1122, y: 505 },
        { x: 192, y: 295 },
        { x: 1088, y: 295 },
        { x: 412, y: 210 },
        { x: 868, y: 210 },
        { x: 520, y: 225 },
        { x: 760, y: 225 },
        { x: 640, y: 280 },
        { x: 640, y: 470 },
      ],
    },
  ];

  let currentLevel = 0;
  let platforms = [];
  let rotatingGears = [];
  let bgGears = [];
  let updraft = levels[0].updraft;
  let goal = levels[0].goal;
  let initialShutterDiscs = [];
  let initialGears = [];
  let theme = "workshop";

  function applyLevelData(idx) {
    currentLevel = idx;
    const lvl = levels[idx];
    theme = lvl.theme;
    updraft = lvl.updraft;
    goal = lvl.goal;
    platforms = lvl.platforms.map((p) => ({ ...p }));
    rotatingGears = lvl.rotatingGears.map((g) => ({ ...g, angle: 0 }));
    bgGears = lvl.bgGears.map((g) => ({ ...g }));
    initialShutterDiscs = lvl.shutterDiscs;
    initialGears = lvl.orbs;

    levelBadgeEl.textContent = lvl.badge;
    levelTitleEl.textContent = lvl.title;
    const nextNum = ((idx + 1) % levels.length) + 1;
    levelBtn.textContent = `Go to Level ${nextNum}`;
    nextBtn.textContent = idx < levels.length - 1 ? "Next Level" : "Play Level 1";
    gearTotalEl.textContent = String(initialGears.length);
  }

  function loadLevel(idx) {
    applyLevelData(idx);
    resetLevel();
  }

  // Dust motes floating in sunlit window beams
  const dust = Array.from({ length: 42 }, () => ({
    x: Math.random() * W,
    y: Math.random() * (H - 80),
    r: 1.2 + Math.random() * 2.2,
    vx: 10 + Math.random() * 18,
    vy: -4 + Math.random() * 8,
    a: 0.2 + Math.random() * 0.45,
  }));

  // Wind streaks inside the updraft
  const windStreaks = Array.from({ length: 14 }, () => ({
    x: updraft.x + 12 + Math.random() * (updraft.w - 24),
    y: updraft.y + Math.random() * updraft.h,
    len: 28 + Math.random() * 44,
    speed: 190 + Math.random() * 150,
  }));

  let gears = [];
  let shutterDiscs = [];
  let gearFreezeTimer = 0;
  let gateUnlockedToast = 0;
  let shutterActivationCount = 0;
  let conveyorReverseToast = 0;
  let pulseEffects = [];
  let windGustDir = 1;       // +1 right, -1 left
  let windGustStrength = 0;  // 0 (calm) to 1 (full gust)
  let windLullTimer = 0;     // active lull remaining seconds
  let nextLullTimer = 7 + Math.random() * 5;
  let windPower = 1;         // 1 normal, ~0.35 during a wind lull
  const gustStreaks = Array.from({ length: 18 }, () => ({
    x: Math.random() * W,
    y: 40 + Math.random() * (H - 120),
    len: 55 + Math.random() * 90,
    speed: 380 + Math.random() * 260,
  }));
  let particles = [];
  let player = {};
  let time = 0;
  let elapsed = 0;
  let won = false;
  let collected = 0;

  function resetLevel() {
    const sp = levels[currentLevel].spawn;
    player = {
      x: sp.x,
      y: sp.y,
      w: 30,
      h: 44,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      coyote: 0,
      jumpBuf: 0,
      inWind: false,
      scarf: Array.from({ length: 6 }, () => ({ x: sp.x, y: sp.y + 14 })),
    };
    gears = initialGears.map((g, i) => ({
      x: g.x,
      y: g.y,
      baseY: g.y,
      r: 15,
      collected: false,
      phase: i * 0.7,
    }));
    shutterDiscs = initialShutterDiscs.map((d) => ({
      x: d.x,
      y: d.y,
      r: d.r,
      cooldown: 0,
      spin: 0,
    }));
    for (const g of rotatingGears) g.angle = 0;
    gearFreezeTimer = 0;
    gateUnlockedToast = 0;
    shutterActivationCount = 0;
    conveyorReverseToast = 0;
    windLullTimer = 0;
    nextLullTimer = 7 + Math.random() * 5;
    windPower = 1;
    pulseEffects = [];
    particles = [];
    collected = 0;
    elapsed = 0;
    won = false;
    gearCountEl.textContent = "0";
    overlayEl.classList.add("hidden");
  }

  function spawnSparks(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 70 + Math.random() * 160;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
        r: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  // --- Update ---
  function update(dt) {
    time += dt;
    if (!won) elapsed += dt;

    // Update gear freeze timer & rotating foreground gear angles
    const wasFrozen = gearFreezeTimer > 0;
    if (gearFreezeTimer > 0) {
      gearFreezeTimer = Math.max(0, gearFreezeTimer - dt);
      if (wasFrozen && gearFreezeTimer === 0) {
        sfxUnfreeze();
      }
    } else {
      for (const g of rotatingGears) {
        g.angle += g.speed * dt;
      }
    }
    if (gateUnlockedToast > 0) {
      gateUnlockedToast = Math.max(0, gateUnlockedToast - dt);
    }
    if (conveyorReverseToast > 0) {
      conveyorReverseToast = Math.max(0, conveyorReverseToast - dt);
    }

    // Random wind lulls that temporarily reduce wind power
    if (windLullTimer > 0) {
      windLullTimer = Math.max(0, windLullTimer - dt);
      if (windLullTimer === 0) {
        nextLullTimer = (theme === "celestial" ? 5 : 8) + Math.random() * 6;
      }
    } else {
      nextLullTimer -= dt;
      if (nextLullTimer <= 0) {
        windLullTimer = (theme === "celestial" ? 2.2 : 3.0) + Math.random() * 2.2;
      }
    }
    const targetWindPower = windLullTimer > 0 ? 0.35 : 1.0;
    windPower += (targetWindPower - windPower) * Math.min(1, 3.5 * dt);

    // Periodic horizontal wind gusts (unpredictable surge in Celestial Foundry)
    const cycleLen = theme === "celestial" ? 5.2 : 7.0;
    const cycleIdx = Math.floor(time / cycleLen);
    const cyclePos = time % cycleLen;
    windGustDir = cycleIdx % 2 === 0 ? 1 : -1;
    if (cyclePos >= 1.8 && cyclePos <= cycleLen - 1.2) {
      const t = (cyclePos - 1.8) / (cycleLen - 3.0);
      const jitter = theme === "celestial" ? 0.75 + 0.45 * Math.sin(time * 3.7) : 1.0;
      windGustStrength = Math.max(0, Math.min(1.25, Math.sin(t * Math.PI) * jitter));
    } else {
      windGustStrength = 0;
    }

    // Move horizontal wind gust streaks
    if (windGustStrength > 0.05) {
      for (const s of gustStreaks) {
        s.x += windGustDir * s.speed * (0.5 + windGustStrength) * dt;
        if (s.x > W + 120) {
          s.x = -120;
          s.y = 40 + Math.random() * (H - 120);
        } else if (s.x < -120) {
          s.x = W + 120;
          s.y = 40 + Math.random() * (H - 120);
        }
      }
    }

    // Update shutter disc cooldowns & subtle spin
    for (const d of shutterDiscs) {
      if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - dt);
      d.spin += (gearFreezeTimer > 0 ? 0.2 : 1.1) * dt;
    }

    // Update expanding pulse rings
    for (let i = pulseEffects.length - 1; i >= 0; i--) {
      const p = pulseEffects[i];
      p.r += 420 * dt;
      p.life -= dt;
      if (p.life <= 0) pulseEffects.splice(i, 1);
    }

    // Update moving lift platform
    for (const p of platforms) {
      if (p.kind === "lift") {
        p.prevY = p.y;
        p.y = p.baseY + Math.sin(time * p.speed + p.phase) * p.ampY;
      }
    }

    // Update dust
    for (const d of dust) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x > W + 10) d.x = -10;
      if (d.y < 0) d.y = H - 80;
      if (d.y > H - 80) d.y = 0;
    }

    // Update wind streaks (slower during wind lulls)
    for (const s of windStreaks) {
      s.y -= s.speed * windPower * dt;
      if (s.y + s.len < updraft.y) {
        s.y = updraft.y + updraft.h;
        s.x = updraft.x + 12 + Math.random() * (updraft.w - 24);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 320 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (won) {
      // Ongoing celebration confetti animation
      if (Math.random() < 0.45) {
        const colors = ["#f2cf7e", "#7ce8df", "#ff9e68", "#fff3c4"];
        particles.push({
          x: Math.random() * W,
          y: -10,
          vx: -45 + Math.random() * 90,
          vy: 70 + Math.random() * 110,
          life: 2.8,
          maxLife: 2.8,
          r: 3 + Math.random() * 3,
          color: colors[Math.floor(Math.random() * colors.length)],
        });
      }
      return;
    }

    if (!started) return;

    // Horizontal movement (slightly heavier feel during a wind lull)
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const speedScale = windLullTimer > 0 ? 0.88 : 1.0;
    const targetVx = dir * MOVE_SPEED * speedScale;
    const accel = player.grounded ? 18 : 11;
    player.vx += (targetVx - player.vx) * Math.min(1, accel * dt);
    if (dir !== 0) player.facing = dir;

    // Jump buffer & coyote time
    if (keys.jumpPressed) {
      player.jumpBuf = JUMP_BUFFER;
      keys.jumpPressed = false;
    } else {
      player.jumpBuf = Math.max(0, player.jumpBuf - dt);
    }

    if (player.grounded) {
      player.coyote = COYOTE_TIME;
    } else {
      player.coyote = Math.max(0, player.coyote - dt);
    }

    if (player.jumpBuf > 0 && player.coyote > 0) {
      player.vy = JUMP_VEL;
      player.grounded = false;
      player.coyote = 0;
      player.jumpBuf = 0;
      sfxJump();
      spawnSparks(player.x + player.w / 2, player.y + player.h, "#d8c3a2", 6);
    }

    // Variable jump height
    if (!keys.jump && player.vy < -220) {
      player.vy += GRAVITY * 1.4 * dt;
    }

    // Check updraft zone
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    player.inWind =
      cx > updraft.x &&
      cx < updraft.x + updraft.w &&
      cy > updraft.y &&
      cy < updraft.y + updraft.h;

    if (player.inWind) {
      player.vy += updraft.force * windPower * dt;
      const maxLift = -320 * windPower;
      if (player.vy < maxLift) player.vy = maxLift;
    }

    // Horizontal wind gust pushes player while airborne (reduced during wind lulls)
    if (!player.grounded && windGustStrength > 0.05) {
      player.vx += windGustDir * windGustStrength * windPower * 260 * dt;
    }

    // Apply gravity
    player.vy += GRAVITY * dt;
    if (player.vy > 900) player.vy = 900;

    // Move X & resolve
    player.x += player.vx * dt;
    if (player.x < 10) {
      player.x = 10;
      player.vx = 0;
    }
    if (player.x + player.w > W - 10) {
      player.x = W - 10 - player.w;
      player.vx = 0;
    }

    for (const p of platforms) {
      if (rectsOverlap(player, p)) {
        if (player.vx > 0) {
          player.x = p.x - player.w;
        } else if (player.vx < 0) {
          player.x = p.x + p.w;
        }
        player.vx = 0;
      }
    }

    // Move Y & resolve
    const wasGrounded = player.grounded;
    player.grounded = false;
    player.y += player.vy * dt;

    for (const p of platforms) {
      if (rectsOverlap(player, p)) {
        if (player.vy >= 0) {
          player.y = p.y - player.h;
          if (!wasGrounded && player.vy > 220) sfxLand();
          player.vy = 0;
          player.grounded = true;
          if (p.kind === "lift") {
            player.y += p.y - p.prevY;
          } else if (p.kind === "conveyor" && p.beltSpeed) {
            player.x += p.beltSpeed * dt;
          }
        } else if (player.vy < 0) {
          player.y = p.y + p.h;
          player.vy = 0;
        }
      }
    }

    // Collide with slowly rotating foreground gears (safe gaps around each)
    for (const g of rotatingGears) {
      const pcx = player.x + player.w / 2;
      const pcy = player.y + player.h / 2;
      const dx = pcx - g.x;
      const dy = pcy - g.y;
      const dist = Math.hypot(dx, dy);
      const minDist = g.r + 17; // player effective radius + gear rim
      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const push = minDist - dist;
        player.x += nx * push;
        player.y += ny * push;
        // Landing on top of the gear
        if (ny < -0.55) {
          if (!wasGrounded && player.vy > 220) sfxLand();
          player.vy = 0;
          player.grounded = true;
          // Tangential carry from the gear's rotation (paused when frozen)
          if (gearFreezeTimer <= 0) {
            player.x += g.speed * g.r * 0.65 * dt;
          }
        } else if (ny > 0.55 && player.vy < 0) {
          player.vy = 0;
        }
      }
    }

    // Update trailing scarf
    const anchorX = player.x + player.w / 2 - player.facing * 4;
    const anchorY = player.y + 18;
    player.scarf[0].x = anchorX;
    player.scarf[0].y = anchorY;
    for (let i = 1; i < player.scarf.length; i++) {
      const prev = player.scarf[i - 1];
      const cur = player.scarf[i];
      cur.x += (prev.x - player.facing * 7 - cur.x) * Math.min(1, 18 * dt);
      cur.y += (prev.y + Math.sin(time * 8 + i) * 2.2 - cur.y) * Math.min(1, 18 * dt);
      if (player.inWind) cur.y -= 55 * dt;
      if (windGustStrength > 0.05) cur.x += windGustDir * windGustStrength * 95 * dt;
    }

    // Activate shutter discs on touch to freeze spinning gears temporarily
    for (const d of shutterDiscs) {
      if (d.cooldown > 0) continue;
      const dx = player.x + player.w / 2 - d.x;
      const dy = player.y + player.h / 2 - d.y;
      if (Math.hypot(dx, dy) < d.r + 18) {
        gearFreezeTimer = FREEZE_DURATION;
        d.cooldown = DISC_COOLDOWN + FREEZE_DURATION;
        shutterActivationCount += 1;
        sfxFreeze();
        pulseEffects.push({ x: d.x, y: d.y, r: d.r, life: 0.65, maxLife: 0.65 });
        spawnSparks(d.x, d.y, "#7ce8df", 16);

        // Reverse adjacent conveyor directions after every 3rd shutter activation
        if (shutterActivationCount % 3 === 0) {
          const conveyors = platforms.filter((p) => p.kind === "conveyor");
          const adjacent = conveyors.filter((p) => {
            const pcx = p.x + p.w / 2;
            const pcy = p.y + p.h / 2;
            return Math.hypot(pcx - d.x, pcy - d.y) < 340;
          });
          const targets = adjacent.length > 0 ? adjacent : conveyors;
          for (const p of targets) {
            p.beltSpeed = -p.beltSpeed;
            spawnSparks(p.x + p.w / 2, p.y + p.h / 2, "#f2cb6d", 14);
          }
          if (targets.length > 0) {
            conveyorReverseToast = 2.6;
          }
        }
      }
    }

    // Collect wind orbs
    for (const g of gears) {
      if (g.collected) continue;
      g.y = g.baseY + Math.sin(time * 3 + g.phase) * 5;
      const dx = player.x + player.w / 2 - g.x;
      const dy = player.y + player.h / 2 - g.y;
      if (Math.hypot(dx, dy) < g.r + 20) {
        g.collected = true;
        collected += 1;
        gearCountEl.textContent = String(collected);
        sfxGear();
        spawnSparks(g.x, g.y, "#f7e29a", 16);
        if (collected === gears.length) {
          gateUnlockedToast = 3.2;
          sfxUnfreeze();
          spawnSparks(goal.x + goal.w / 2, goal.y + goal.h / 2, "#7ce8df", 24);
        }
      }
    }

    // Reach unlocked exit gate
    const gateOpen = collected >= gears.length;
    if (gateOpen && rectsOverlap(player, goal)) {
      won = true;
      sfxWin();
      spawnSparks(goal.x + goal.w / 2, goal.y + goal.h / 2, "#f7d47c", 36);
      const isFinalVictory = currentLevel === levels.length - 1;
      const score = collected * 150 + Math.max(0, Math.round(500 - elapsed * 8)) + (isFinalVictory ? 1000 : 0);
      overlayEyebrowEl.textContent = isFinalVictory ? "★ Grand Victory ★" : "Level Complete";
      finalTitleEl.textContent = isFinalVictory ? "All Sculptures Mastered!" : levels[currentLevel].title;
      finalGearsEl.textContent = `${collected} / ${gears.length}`;
      finalTimeEl.textContent = `${elapsed.toFixed(1)}s`;
      finalScoreEl.textContent = String(score);
      nextBtn.textContent = isFinalVictory ? "Restart Game" : "Next Level";
      overlayEl.classList.remove("hidden");
    }
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  // --- Rendering ---
  function drawGear(x, y, radius, teeth, angle, fillColor, strokeColor, spokes = 5, innerHub = true) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const outer = radius + Math.max(5, radius * 0.14);
    const inner = radius - Math.max(3, radius * 0.05);
    const step = (Math.PI * 2) / teeth;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
      else ctx.lineTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
      ctx.lineTo(Math.cos(a1) * outer, Math.sin(a1) * outer);
      ctx.lineTo(Math.cos(a2) * outer, Math.sin(a2) * outer);
      ctx.lineTo(Math.cos(a3) * inner, Math.sin(a3) * inner);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, radius * 0.04);
    ctx.strokeStyle = strokeColor;
    ctx.stroke();

    // Inner cutout ring
    const ringR = radius * 0.7;
    if (ringR > 8) {
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.5, radius * 0.06);
      ctx.stroke();

      // Spokes
      ctx.lineWidth = Math.max(2, radius * 0.1);
      for (let i = 0; i < spokes; i++) {
        const sa = (Math.PI * 2 * i) / spokes;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * ringR, Math.sin(sa) * ringR);
        ctx.strokeStyle = strokeColor;
        ctx.stroke();
      }
    }

    if (innerHub) {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, radius * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, radius * 0.09), 0, Math.PI * 2);
      ctx.fillStyle = fillColor;
      ctx.fill();
    }

    ctx.restore();
  }

  function drawOrrery(cx, cy, maxR, speedScale, tilt) {
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle cosmic glow around the sun core
    const sunGlow = ctx.createRadialGradient(0, 0, 6, 0, 0, maxR * 0.42);
    sunGlow.addColorStop(0, "rgba(255, 226, 145, 0.55)");
    sunGlow.addColorStop(0.5, "rgba(217, 164, 65, 0.16)");
    sunGlow.addColorStop(1, "rgba(217, 164, 65, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(0, 0, maxR * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Concentric brass orbital rings with planets
    const rings = [
      { r: maxR * 0.42, speed: 0.55 * speedScale, planetR: 7, color: "#f2cf7e" },
      { r: maxR * 0.68, speed: -0.36 * speedScale, planetR: 10, color: "#7ce8df" },
      { r: maxR, speed: 0.22 * speedScale, planetR: 13, color: "#d9924c" },
    ];

    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      ctx.save();
      ctx.scale(1, tilt);
      ctx.beginPath();
      ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
      ctx.strokeStyle = i === 2 ? "rgba(217, 164, 65, 0.55)" : "rgba(217, 164, 65, 0.38)";
      ctx.lineWidth = i === 2 ? 3 : 2;
      ctx.stroke();

      // Small degree tick marks on outermost ring
      if (i === 2) {
        ctx.strokeStyle = "rgba(242, 207, 126, 0.35)";
        ctx.lineWidth = 1.5;
        for (let t = 0; t < 24; t++) {
          const a = (Math.PI * 2 * t) / 24;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (ring.r - 6), Math.sin(a) * (ring.r - 6));
          ctx.lineTo(Math.cos(a) * (ring.r + 6), Math.sin(a) * (ring.r + 6));
          ctx.stroke();
        }
      }
      ctx.restore();

      // Orbiting celestial brass sphere
      const ang = time * ring.speed + i * 2.1;
      const px = Math.cos(ang) * ring.r;
      const py = Math.sin(ang) * ring.r * tilt;
      ctx.beginPath();
      ctx.arc(px, py, ring.planetR, 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#3b260c";
      ctx.stroke();
    }

    // Glowing sun hub
    const hubGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, 22);
    hubGrad.addColorStop(0, "#fff8d6");
    hubGrad.addColorStop(0.55, "#f2cb6d");
    hubGrad.addColorStop(1, "#a66d1b");
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#4d310d";
    ctx.stroke();

    ctx.restore();
  }

  function drawBackground() {
    if (theme === "celestial") {
      // Deep cosmic observatory & golden foundry gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#0c0f21");
      bgGrad.addColorStop(0.58, "#161a33");
      bgGrad.addColorStop(1, "#2a1b14");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Twinkling starfield
      for (let i = 0; i < 65; i++) {
        const sx = (i * 197 + 43) % W;
        const sy = (i * 113 + 29) % (H - 160);
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.8 + (i % 4) * 0.35) + i));
        ctx.fillStyle = `rgba(255, 244, 210, ${tw * 0.7})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 5 === 0 ? 2 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warm golden foundry glow rising from beneath
      const glow = ctx.createLinearGradient(0, H - 150, 0, H - 40);
      glow.addColorStop(0, "rgba(242, 178, 70, 0)");
      glow.addColorStop(1, "rgba(242, 160, 50, 0.22)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, H - 150, W, 110);

      // Subtle background brass gears behind the orreries
      for (const g of bgGears) {
        drawGear(g.x, g.y, g.r, g.teeth, time * g.speed, g.color, "#21160d", g.spoke);
      }

      // Giant central brass orrery & twin flanking orreries
      drawOrrery(640, 380, 210, 1.0, 0.88);
      drawOrrery(245, 235, 115, -1.25, 0.76);
      drawOrrery(1035, 235, 115, 1.25, 0.76);

      // Ornate brass observatory arch frame
      ctx.fillStyle = "#2b1f16";
      ctx.fillRect(0, 0, W, 24);
      ctx.fillRect(0, 0, 20, H);
      ctx.fillRect(W - 20, 0, 20, H);
      ctx.strokeStyle = "#8c6528";
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 24, W - 40, H - 94);
      return;
    }

    if (theme === "storm") {
      // Stormy deep indigo-slate sky
      const flashCycle = time % 6.8;
      const lightning = flashCycle > 6.35 && flashCycle < 6.55 ? (flashCycle < 6.45 ? 0.36 : 0.18) : 0;

      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, lightning > 0 ? "#3c4b6e" : "#121726");
      bgGrad.addColorStop(0.55, "#192030");
      bgGrad.addColorStop(1, "#0d111a");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Distant rolling storm clouds
      ctx.fillStyle = "rgba(30, 38, 58, 0.7)";
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 260 + time * 14) % (W + 300)) - 150;
        ctx.beginPath();
        ctx.arc(cx, 125 + (i % 2) * 28, 95, Math.PI, 0);
        ctx.arc(cx + 80, 130 + (i % 2) * 22, 80, Math.PI, 0);
        ctx.fill();
      }

      // Brief lightning bolt flash in the distance
      if (lightning > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(210, 235, 255, ${lightning * 2.4})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(880, 20);
        ctx.lineTo(845, 135);
        ctx.lineTo(890, 165);
        ctx.lineTo(835, 290);
        ctx.stroke();
        ctx.restore();
      }

      // Towering brass lightning rods flanking the spire
      for (const rx of [160, 640, 1120]) {
        ctx.fillStyle = "#2b3042";
        ctx.fillRect(rx - 4, 24, 8, 220);
        ctx.fillStyle = "#b89046";
        ctx.fillRect(rx - 10, 52, 20, 6);
        ctx.beginPath();
        ctx.arc(rx, 24, 6, 0, Math.PI * 2);
        ctx.fillStyle = lightning > 0 ? "#dff4ff" : "#7ce8df";
        ctx.fill();
      }

      // Massive interlocking storm gears
      for (const g of bgGears) {
        drawGear(g.x, g.y, g.r, g.teeth, time * g.speed, g.color, "#0e121c", g.spoke);
      }

      // Slanted rain streaks
      ctx.strokeStyle = "rgba(180, 215, 245, 0.22)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 42; i++) {
        const rx = ((i * 73 + time * 240) % (W + 80)) - 40;
        const ry = ((i * 119 + time * 640) % (H + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 12, ry + 32);
        ctx.stroke();
      }

      // Iron storm gantry frame
      ctx.fillStyle = "#1d2333";
      ctx.fillRect(0, 0, W, 24);
      ctx.fillRect(0, 0, 20, H);
      ctx.fillRect(W - 20, 0, 20, H);
      return;
    }

    if (theme === "windfactory") {
      // Airy teal-slate & copper wind-powered factory atrium
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#1c3336");
      bgGrad.addColorStop(0.55, "#152629");
      bgGrad.addColorStop(1, "#101a1c");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Louvered wind vent bays streaming turquoise airlight
      for (const vx of [130, 515, 920]) {
        const ventGrad = ctx.createLinearGradient(0, 28, 0, 420);
        ventGrad.addColorStop(0, "rgba(124, 232, 223, 0.2)");
        ventGrad.addColorStop(1, "rgba(124, 232, 223, 0)");
        ctx.fillStyle = ventGrad;
        ctx.fillRect(vx, 28, 220, 400);

        ctx.strokeStyle = "#2b4f52";
        ctx.lineWidth = 4;
        ctx.strokeRect(vx, 28, 220, 125);
        for (let ly = 50; ly < 148; ly += 22) {
          ctx.beginPath();
          ctx.moveTo(vx + 6, ly);
          ctx.lineTo(vx + 214, ly);
          ctx.stroke();
        }
      }

      // Twin spinning wind turbine rotors driving the factory
      for (const tx of [240, 1030]) {
        ctx.save();
        ctx.translate(tx, 165);
        ctx.rotate(time * 0.65 * (tx < 600 ? 1 : -1));
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = "rgba(186, 247, 241, 0.16)";
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(135, -24);
          ctx.lineTo(145, 8);
          ctx.lineTo(0, 10);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#5c8c89";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fillStyle = "#b58536";
        ctx.fill();
        ctx.restore();
      }

      // Copper drive shafts connecting the turbines
      ctx.fillStyle = "#7a542d";
      ctx.fillRect(0, 160, W, 10);
      ctx.fillStyle = "#b5844d";
      ctx.fillRect(0, 162, W, 3);

      // Background bronze & teal gears
      for (const g of bgGears) {
        drawGear(g.x, g.y, g.r, g.teeth, time * g.speed, g.color, "#101c1e", g.spoke);
      }

      // Structural columns
      ctx.fillStyle = "#20383b";
      ctx.fillRect(0, 0, W, 26);
      ctx.fillRect(0, 0, 22, H);
      ctx.fillRect(W - 22, 0, 22, H);
      ctx.fillRect(390, 0, 16, H - 70);
      ctx.fillRect(890, 0, 16, H - 70);

      for (const d of dust) {
        ctx.fillStyle = `rgba(186, 247, 241, ${d.a * 0.75})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (theme === "factory") {
      // Industrial slate-steel gear factory backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#1c2228");
      bgGrad.addColorStop(0.6, "#161b20");
      bgGrad.addColorStop(1, "#12100e");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Steel wall panels
      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 2;
      for (let x = 0; x < W; x += 96) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }

      // Factory skylight bays
      for (const sx of [170, 520, 870]) {
        const sky = ctx.createLinearGradient(0, 26, 0, 240);
        sky.addColorStop(0, "rgba(180, 215, 225, 0.22)");
        sky.addColorStop(1, "rgba(180, 215, 225, 0)");
        ctx.fillStyle = sky;
        ctx.fillRect(sx, 26, 170, 220);
        ctx.strokeStyle = "#2d353e";
        ctx.lineWidth = 6;
        ctx.strokeRect(sx, 26, 170, 110);
      }

      // Copper horizontal steam pipes
      ctx.fillStyle = "#6e4728";
      ctx.fillRect(0, 155, W, 14);
      ctx.fillRect(0, 440, W, 12);
      ctx.fillStyle = "#9c6b3d";
      ctx.fillRect(0, 157, W, 4);
      ctx.fillRect(0, 442, W, 3);

      // Warm furnace glow rising near the floor
      const furnace = ctx.createLinearGradient(0, H - 140, 0, H - 40);
      furnace.addColorStop(0, "rgba(255, 130, 50, 0)");
      furnace.addColorStop(1, "rgba(255, 110, 40, 0.2)");
      ctx.fillStyle = furnace;
      ctx.fillRect(0, H - 140, W, 100);

      // Interlocking gunmetal & bronze background gears
      for (const g of bgGears) {
        drawGear(g.x, g.y, g.r, g.teeth, time * g.speed, g.color, "#14181c", g.spoke);
      }

      // Overhead gantry & vertical iron columns
      ctx.fillStyle = "#272e36";
      ctx.fillRect(0, 0, W, 26);
      ctx.fillRect(0, 0, 22, H);
      ctx.fillRect(W - 22, 0, 22, H);
      ctx.fillRect(410, 0, 20, H - 70);
      ctx.fillRect(940, 0, 20, H - 70);

      for (const d of dust) {
        ctx.fillStyle = `rgba(210, 235, 240, ${d.a * 0.7})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // Warm workshop wall gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#2f2318");
    bgGrad.addColorStop(0.55, "#231a12");
    bgGrad.addColorStop(1, "#18110c");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle timber wainscoting / vertical planks
    ctx.strokeStyle = "rgba(0, 0, 0, 0.2)";
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // Large arched workshop window with spinning windmill sails outside
    const winX = 640;
    const winY = 235;
    const winR = 165;
    ctx.save();
    ctx.beginPath();
    ctx.arc(winX, winY, winR, Math.PI, 0);
    ctx.lineTo(winX + winR, 520);
    ctx.lineTo(winX - winR, 520);
    ctx.closePath();
    ctx.clip();

    // Golden afternoon sky outside the window
    const skyGrad = ctx.createLinearGradient(0, 70, 0, 520);
    skyGrad.addColorStop(0, "#f2c679");
    skyGrad.addColorStop(0.6, "#d9924c");
    skyGrad.addColorStop(1, "#7d4c2d");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(winX - winR, 60, winR * 2, 470);

    // Giant exterior windmill sails rotating slowly
    ctx.save();
    ctx.translate(winX, winY + 25);
    ctx.rotate(time * 0.28);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      // Timber spar
      ctx.fillStyle = "#3a2515";
      ctx.fillRect(-6, -230, 12, 230);
      // Sail lattice
      ctx.fillStyle = "rgba(255, 240, 205, 0.55)";
      ctx.fillRect(8, -220, 44, 165);
      ctx.strokeStyle = "#3a2515";
      ctx.lineWidth = 2;
      for (let y = -220; y <= -55; y += 28) {
        ctx.beginPath();
        ctx.moveTo(6, y);
        ctx.lineTo(52, y);
        ctx.stroke();
      }
      ctx.strokeRect(8, -220, 44, 165);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fillStyle = "#2d1d11";
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Window frame & mullions
    ctx.save();
    ctx.strokeStyle = "#4d3824";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(winX, winY, winR, Math.PI, 0);
    ctx.lineTo(winX + winR, 520);
    ctx.lineTo(winX - winR, 520);
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(winX, winY - winR);
    ctx.lineTo(winX, 520);
    ctx.moveTo(winX - winR, 290);
    ctx.lineTo(winX + winR, 290);
    ctx.moveTo(winX - winR, 410);
    ctx.lineTo(winX + winR, 410);
    ctx.stroke();
    ctx.restore();

    // Diagonal sunlit shafts
    ctx.save();
    const beamGrad = ctx.createLinearGradient(winX - 80, 120, winX + 260, H);
    beamGrad.addColorStop(0, "rgba(255, 224, 150, 0.14)");
    beamGrad.addColorStop(1, "rgba(255, 224, 150, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(winX - 140, 140);
    ctx.lineTo(winX + 120, 140);
    ctx.lineTo(winX + 390, H);
    ctx.lineTo(winX + 30, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Interlocking brass background gears
    for (const g of bgGears) {
      drawGear(
        g.x,
        g.y,
        g.r,
        g.teeth,
        time * g.speed,
        g.color,
        "#362512",
        g.spoke
      );
    }

    // Structural wooden rafters across ceiling & pillars
    ctx.fillStyle = "#362517";
    ctx.fillRect(0, 0, W, 26);
    ctx.fillRect(0, 0, 22, H);
    ctx.fillRect(W - 22, 0, 22, H);
    ctx.fillRect(390, 0, 18, H - 70);
    ctx.fillRect(910, 0, 18, H - 70);

    // Subtle rivets on pillars
    ctx.fillStyle = "#8c672b";
    for (let y = 50; y < H - 80; y += 90) {
      ctx.beginPath();
      ctx.arc(399, y, 3, 0, Math.PI * 2);
      ctx.arc(919, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating dust motes
    for (const d of dust) {
      ctx.fillStyle = `rgba(255, 230, 170, ${d.a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawUpdraft() {
    // Soft glowing breeze column
    const grad = ctx.createLinearGradient(0, updraft.y + updraft.h, 0, updraft.y);
    grad.addColorStop(0, "rgba(180, 230, 220, 0.22)");
    grad.addColorStop(0.6, "rgba(180, 230, 220, 0.08)");
    grad.addColorStop(1, "rgba(180, 230, 220, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(updraft.x, updraft.y, updraft.w, updraft.h);

    // Animated rising wind streaks
    ctx.strokeStyle = "rgba(220, 248, 242, 0.38)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (const s of windStreaks) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x, s.y - s.len);
      ctx.stroke();
    }

    // Floor brass fan grille housing
    const fx = updraft.x - 6;
    const fy = 638;
    const fw = updraft.w + 12;
    ctx.fillStyle = "#4d3820";
    ctx.fillRect(fx, fy, fw, 14);
    ctx.fillStyle = "#c9973b";
    ctx.fillRect(fx + 6, fy + 2, fw - 12, 4);
    // Spinning blades glimpse
    for (let i = 0; i < 4; i++) {
      const bx = fx + 18 + ((i * 28 + time * 140) % (fw - 36));
      ctx.fillStyle = "#2b1d12";
      ctx.fillRect(bx, fy + 6, 10, 6);
    }
  }

  function drawPlatforms() {
    for (const p of platforms) {
      if (p.kind === "floor") {
        const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, "#5c4028");
        g.addColorStop(0.25, "#422d1c");
        g.addColorStop(1, "#24180f");
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#9c7432";
        ctx.fillRect(p.x, p.y, p.w, 4);
      } else if (p.kind === "wood") {
        // Timber brackets underneath
        ctx.fillStyle = "#3a2718";
        ctx.fillRect(p.x + 14, p.y + p.h, 12, 16);
        ctx.fillRect(p.x + p.w - 26, p.y + p.h, 12, 16);
        const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, "#8f6239");
        g.addColorStop(1, "#54371e");
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "#2e1c0e";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        // Brass corner rivets
        ctx.fillStyle = "#e0b354";
        ctx.beginPath();
        ctx.arc(p.x + 10, p.y + p.h / 2, 2.8, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 10, p.y + p.h / 2, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "brass") {
        const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, "#d9a94e");
        g.addColorStop(0.45, "#a67628");
        g.addColorStop(1, "#5e3f13");
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "#3b260c";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        // Rivet strip
        ctx.fillStyle = "#f5d78e";
        for (let rx = p.x + 16; rx < p.x + p.w - 10; rx += 32) {
          ctx.beginPath();
          ctx.arc(rx, p.y + p.h / 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === "conveyor") {
        // Dark rubber belt body
        const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, "#3b3a38");
        g.addColorStop(1, "#1e1d1c");
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Moving tread slats clipped to the belt
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x + 10, p.y, p.w - 20, p.h);
        ctx.clip();
        const dir = p.beltSpeed >= 0 ? 1 : -1;
        const offset = ((time * p.beltSpeed) % 28 + 28) % 28;
        ctx.strokeStyle = dir > 0 ? "#d9a441" : "#7ce8df";
        ctx.lineWidth = 2;
        for (let sx = p.x - 28 + offset; sx < p.x + p.w + 28; sx += 28) {
          ctx.beginPath();
          ctx.moveTo(sx, p.y + 4);
          ctx.lineTo(sx + dir * 7, p.y + p.h / 2);
          ctx.lineTo(sx, p.y + p.h - 4);
          ctx.stroke();
        }
        ctx.restore();

        // Brass frame outline
        ctx.strokeStyle = "#8c6528";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);

        // Spinning end rollers
        const r = p.h / 2;
        const rot = time * (p.beltSpeed / r);
        drawGear(p.x + 4, p.y + r, r - 2, 6, rot, "#c9973b", "#2e1e0c", 3, true);
        drawGear(p.x + p.w - 4, p.y + r, r - 2, 6, rot, "#c9973b", "#2e1e0c", 3, true);
      } else if (p.kind === "lift") {
        // Vertical brass guide chain
        ctx.strokeStyle = "rgba(195, 148, 62, 0.5)";
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x + p.w / 2, 160);
        ctx.lineTo(p.x + p.w / 2, p.y);
        ctx.stroke();
        ctx.setLineDash([]);
        // Lift carriage
        const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, "#f0c869");
        g.addColorStop(1, "#8f631f");
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "#3b260c";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        // Tiny side wheel
        drawGear(p.x + p.w / 2, p.y + p.h + 2, 11, 8, time * 2.2, "#c9973b", "#3b260c", 3, true);
      }
    }
  }

  function drawRotatingGears() {
    const frozen = gearFreezeTimer > 0;
    for (const g of rotatingGears) {
      // Subtle rim glow so interactive gears stand out from background gears
      const glow = ctx.createRadialGradient(g.x, g.y, g.r * 0.6, g.x, g.y, g.r + 18);
      if (frozen) {
        glow.addColorStop(0, "rgba(124, 232, 223, 0.32)");
        glow.addColorStop(1, "rgba(124, 232, 223, 0)");
      } else {
        glow.addColorStop(0, "rgba(242, 203, 109, 0.22)");
        glow.addColorStop(1, "rgba(242, 203, 109, 0)");
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r + 18, 0, Math.PI * 2);
      ctx.fill();

      drawGear(
        g.x,
        g.y,
        g.r,
        g.teeth,
        g.angle,
        frozen ? "#8ec9c4" : "#d9a441",
        frozen ? "#244a47" : "#4a3110",
        g.spoke,
        true
      );
    }
  }

  function drawShutterDiscs() {
    for (const d of shutterDiscs) {
      const ready = d.cooldown <= 0;

      // Soft aura
      const aura = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.r + 18);
      aura.addColorStop(0, ready ? "rgba(124, 232, 223, 0.4)" : "rgba(124, 232, 223, 0.12)");
      aura.addColorStop(1, "rgba(124, 232, 223, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r + 18, 0, Math.PI * 2);
      ctx.fill();

      // Outer brass bezel
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.beginPath();
      ctx.arc(0, 0, d.r, 0, Math.PI * 2);
      ctx.fillStyle = ready ? "#2c5450" : "#26201b";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = ready ? "#7ce8df" : "#6b5a49";
      ctx.stroke();

      // Aperture / shutter blades inside the disc
      ctx.rotate(d.spin);
      ctx.strokeStyle = ready ? "#d9a441" : "#5e4e3e";
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(4, -d.r + 4);
        ctx.lineTo(d.r - 5, 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = ready ? "#f2cb6d" : "#6b5a49";
      ctx.fill();
      ctx.restore();

      // Active freeze progress ring
      if (gearFreezeTimer > 0 && d.cooldown > DISC_COOLDOWN) {
        const frac = gearFreezeTimer / FREEZE_DURATION;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.strokeStyle = "#7ce8df";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // Expanding activation pulse rings
    for (const p of pulseEffects) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = "#7ce8df";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle on-canvas indicator when gears are frozen or events trigger
    if (conveyorReverseToast > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(46, 32, 16, 0.86)";
      ctx.strokeStyle = "#f2cb6d";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 145, 22, 290, 34, 17);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffe6a3";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CONVEYORS REVERSED!", W / 2, 39);
      ctx.restore();
    } else if (gearFreezeTimer > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(22, 42, 40, 0.78)";
      ctx.strokeStyle = "#7ce8df";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 140, 22, 280, 34, 17);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#baf7f1";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`GEARS FROZEN · ${gearFreezeTimer.toFixed(1)}s  (${shutterActivationCount % 3}/3)`, W / 2, 39);
      ctx.restore();
    } else if (gateUnlockedToast > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(28, 44, 34, 0.84)";
      ctx.strokeStyle = "#f2cb6d";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 135, 22, 270, 34, 17);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#fff1c2";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EXIT GATE UNLOCKED!", W / 2, 39);
      ctx.restore();
    }
  }

  function drawGoal() {
    const gx = goal.x + goal.w / 2;
    const gy = goal.y + goal.h;
    const gateOpen = collected >= gears.length;

    // Warm beacon glow
    const glow = ctx.createRadialGradient(gx, gy - 48, 8, gx, gy - 48, gateOpen ? 82 : 62);
    if (gateOpen) {
      glow.addColorStop(0, "rgba(124, 232, 223, 0.52)");
      glow.addColorStop(0.5, "rgba(255, 224, 130, 0.25)");
      glow.addColorStop(1, "rgba(255, 224, 130, 0)");
    } else {
      glow.addColorStop(0, "rgba(255, 190, 100, 0.25)");
      glow.addColorStop(1, "rgba(255, 190, 100, 0)");
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy - 48, gateOpen ? 82 : 62, 0, Math.PI * 2);
    ctx.fill();

    // Brass arch frame
    ctx.save();
    ctx.strokeStyle = gateOpen ? "#7ce8df" : "#c79a42";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(gx, goal.y + 46, 40, Math.PI, 0);
    ctx.lineTo(gx + 40, gy);
    ctx.lineTo(gx - 40, gy);
    ctx.closePath();
    ctx.stroke();

    // Locked brass gate bars (hidden once all orbs are collected)
    if (!gateOpen) {
      ctx.strokeStyle = "#8c6528";
      ctx.lineWidth = 4;
      for (let bx = -24; bx <= 24; bx += 16) {
        ctx.beginPath();
        ctx.moveTo(gx + bx, goal.y + 22);
        ctx.lineTo(gx + bx, gy);
        ctx.stroke();
      }
      ctx.strokeRect(gx - 38, goal.y + 52, 76, 8);
    }

    // Spinning windmill crest atop arch
    drawGear(
      gx,
      goal.y + 2,
      18,
      10,
      time * (gateOpen ? 2.2 : 0.6),
      gateOpen ? "#baf7f1" : "#f2cb6d",
      gateOpen ? "#24544f" : "#5e3e12",
      4,
      true
    );

    // Label
    ctx.fillStyle = gateOpen ? "#baf7f1" : "#f5ebd6";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(gateOpen ? "EXIT OPEN" : `${collected}/${gears.length} ORBS`, gx, goal.y + 66);
    ctx.restore();
  }

  function drawCollectibleGears() {
    for (const g of gears) {
      if (g.collected) continue;
      // Soft halo
      const glow = ctx.createRadialGradient(g.x, g.y, 4, g.x, g.y, 30);
      glow.addColorStop(0, "rgba(255, 232, 150, 0.55)");
      glow.addColorStop(0.55, "rgba(124, 232, 223, 0.2)");
      glow.addColorStop(1, "rgba(247, 212, 124, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(g.x, g.y, 30, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting brass ring
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(time * 2.4 + g.phase);
      ctx.strokeStyle = "rgba(242, 203, 109, 0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 7, 0.4, 0, Math.PI * 2);
      ctx.stroke();

      // Luminous orb core
      const orbGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 12);
      orbGrad.addColorStop(0, "#fff8d6");
      orbGrad.addColorStop(0.55, "#f2cb6d");
      orbGrad.addColorStop(1, "#c48426");
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    // Trailing teal scarf
    ctx.save();
    ctx.strokeStyle = "#48a999";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    player.scarf.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();

    const cx = player.x + player.w / 2;
    const bob = player.grounded && Math.abs(player.vx) > 20 ? Math.sin(time * 16) * 2.2 : 0;

    // Legs
    ctx.fillStyle = "#2b1d14";
    const step = player.grounded && Math.abs(player.vx) > 20 ? Math.sin(time * 16) * 5 : 0;
    ctx.fillRect(cx - 8 + step, player.y + 30, 6, 14);
    ctx.fillRect(cx + 2 - step, player.y + 30, 6, 14);

    // Coat / torso
    ctx.fillStyle = "#b85c38";
    ctx.beginPath();
    ctx.roundRect(player.x + 3, player.y + 16 + bob, player.w - 6, 20, 6);
    ctx.fill();
    ctx.strokeStyle = "#422114";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Brass belt buckle
    ctx.fillStyle = "#f2cb6d";
    ctx.fillRect(cx - 3, player.y + 29 + bob, 6, 4);

    // Head
    ctx.fillStyle = "#f0d3b4";
    ctx.beginPath();
    ctx.arc(cx, player.y + 10 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5c3b22";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Workshop cap & brass goggles
    ctx.fillStyle = "#3f2e21";
    ctx.beginPath();
    ctx.arc(cx, player.y + 7 + bob, 11.5, Math.PI, 0);
    ctx.fill();
    const gogX = cx + player.facing * 4;
    ctx.fillStyle = "#e8bc58";
    ctx.beginPath();
    ctx.arc(gogX, player.y + 9 + bob, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#88dce0";
    ctx.beginPath();
    ctx.arc(gogX, player.y + 9 + bob, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles() {
    for (const pt of particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawWindGusts() {
    if (windLullTimer > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(42, 34, 24, 0.82)";
      ctx.strokeStyle = "#b8a386";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(36, 36, 178, 28, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#e8d5b7";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`WIND LULL · ${windLullTimer.toFixed(1)}s`, 125, 50);
      ctx.restore();
    }

    if (windGustStrength <= 0.05) return;

    ctx.save();
    ctx.strokeStyle = `rgba(210, 245, 242, ${windGustStrength * 0.32})`;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (const s of gustStreaks) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + windGustDir * s.len, s.y);
      ctx.stroke();
    }

    // Compact wind gust direction indicator pill in top-left corner
    const label = windGustDir > 0 ? "WIND GUST  →" : "←  WIND GUST";
    ctx.globalAlpha = Math.min(1, windGustStrength * 1.3);
    ctx.fillStyle = "rgba(22, 42, 44, 0.78)";
    ctx.strokeStyle = "#7ce8df";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(36, 36, 138, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#baf7f1";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 105, 50);
    ctx.restore();
  }

  function render() {
    drawBackground();
    drawUpdraft();
    drawWindGusts();
    drawPlatforms();
    drawRotatingGears();
    drawShutterDiscs();
    drawGoal();
    drawCollectibleGears();
    drawPlayer();
    drawParticles();
  }

  // --- Main loop ---
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  applyLevelData(0);
  resetLevel();
  requestAnimationFrame(loop);
})();
