(function () {
  const WIDTH = 960;
  const HEIGHT = 600;
  const GRAVITY = 1280;
  const MOVE_SPEED = 240;
  const JUMP_FORCE = -520;

  const COLORS = {
    roomBg: "#fdf9ee",
    gridLine: "rgba(61, 64, 91, 0.06)",
    wall: "#3d405b",
    floorTop: "#52577a",
    coral: "#e07a5f",
    sage: "#81b29a",
    amber: "#f2cc8f",
    blue: "#6b9ac4",
    paper: "#fffdf7",
    paperFold: "#ebe4d1",
    shadow: "rgba(61, 64, 91, 0.14)",
    doorLocked: "#c95b45",
    doorOpen: "#2a9d8f",
  };

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const ui = {
    level: document.getElementById("hud-level"),
    score: document.getElementById("hud-score"),
    door: document.getElementById("hud-door"),
    ruleGravity: document.getElementById("hud-rule-gravity"),
    rulePlatform: document.getElementById("hud-rule-platform"),
    ruleElevator: document.getElementById("hud-rule-elevator"),
    cargoFill: document.getElementById("hud-cargo-fill"),
    cargoPct: document.getElementById("hud-cargo-pct"),
    energy: document.getElementById("hud-energy"),
    hint: document.getElementById("hud-hint"),
    winTitle: document.getElementById("win-title"),
    winSubtitle: document.getElementById("win-subtitle"),
    overlayMenu: document.getElementById("overlay-menu"),
    overlayInstructions: document.getElementById("overlay-instructions"),
    overlayWin: document.getElementById("overlay-win"),
    overlayBroken: document.getElementById("overlay-broken"),
    overlayExit: document.getElementById("overlay-exit"),
    btnPlay: document.getElementById("btn-play"),
    btnInstructions: document.getElementById("btn-instructions"),
    btnBack: document.getElementById("btn-back"),
    btnPlayFromInfo: document.getElementById("btn-play-from-info"),
    btnExit: document.getElementById("btn-exit"),
    btnReturn: document.getElementById("btn-return"),
    btnReset: document.getElementById("btn-reset"),
    btnMenuTop: document.getElementById("btn-menu-top"),
    btnNextLevel: document.getElementById("btn-next-level"),
    btnReplay: document.getElementById("btn-replay"),
    btnMenuWin: document.getElementById("btn-menu-win"),
    btnRetryBroken: document.getElementById("btn-retry-broken"),
    btnMenuBroken: document.getElementById("btn-menu-broken"),
  };

  // Outer walls and floor (all strictly inside the 960x600 viewport)
  const walls = [
    { x: 0, y: 0, w: WIDTH, h: 28, color: COLORS.wall, label: "ceiling" },
    { x: 0, y: 556, w: WIDTH, h: 44, color: COLORS.wall, label: "floor" },
    { x: 0, y: 0, w: 28, h: HEIGHT, color: COLORS.wall, label: "left" },
    { x: 932, y: 0, w: 28, h: HEIGHT, color: COLORS.wall, label: "right" },
  ];

  // Static platforms arranged cleanly across the single-screen room
  const platforms = [
    { x: 28, y: 456, w: 204, h: 20, color: COLORS.coral },  // Spawn ledge (bottom-left)
    { x: 360, y: 410, w: 210, h: 20, color: COLORS.sage },  // Lower-middle stepping platform
    { x: 720, y: 320, w: 212, h: 20, color: COLORS.amber }, // Switch platform (mid-right)
    { x: 100, y: 230, w: 224, h: 20, color: COLORS.blue },  // Upper-left balcony
    { x: 560, y: 155, w: 320, h: 20, color: COLORS.sage },  // Exit platform (top-right)
  ];

  // Interactive paper elevators controlled with E (moves smoothly between stops)
  const elevators = [
    {
      x: 256,
      y: 456,
      w: 84,
      h: 18,
      minY: 230,
      maxY: 456,
      targetY: 456,
      speed: 120,
      dy: 0,
      moving: false,
      tabColor: COLORS.blue,
    },
    {
      x: 604,
      y: 410,
      w: 86,
      h: 18,
      minY: 155,
      maxY: 410,
      targetY: 410,
      speed: 130,
      dy: 0,
      moving: false,
      tabColor: COLORS.coral,
    },
  ];

  // Moving hazard obstacles with fixed patrol patterns (horizontal / vertical)
  const obstacles = [];
  let hitCooldown = 0;
  // Puzzle switch (on Platform C) & exit door (on Platform E)
  const puzzleSwitch = { x: 800, y: 306, w: 48, h: 14, pressed: false };
  const exitDoor = { x: 800, y: 85, w: 50, h: 70 };

  const player = {
    name: "Player 1",
    x: 92,
    y: 418,
    w: 28,
    h: 34,
    vx: 0,
    vy: 0,
    grounded: false,
    facing: 1,
    activeElevator: null,
  };

  // Fragile cargo box that Player 1 can pick up and drop with E
  const cargo = {
    x: 156,
    y: 430,
    w: 26,
    h: 26,
    vx: 0,
    vy: 0,
    maxHealth: 100,
    health: 100,
    carried: false,
    activeElevator: null,
    damageFlash: 0,
  };

  function getTargetScore() {
    if (currentLevel === 5) return 500;
    if (currentLevel === 4) return 300;
    return currentLevel === 3 ? 200 : 100;
  }

  let currentLevel = 1;
  let unlockedLevel = 1;
  try {
    unlockedLevel = Math.max(1, Number(window.localStorage.getItem("paper_lift_unlocked_level")) || 1);
  } catch (_) {
    unlockedLevel = 1;
  }
  const MAX_ELEVATOR_ENERGY = 100;
  let elevatorEnergy = MAX_ELEVATOR_ENERGY;
  let score = 0;
  let scoredPickup = false;
  let scoredRuleSwap = false;

  // Two swappable environmental rules (press Space to swap)
  let ruleSet = 0; // 0 = Normal Gravity + Calm Wind, 1 = Light Gravity + Paper Breeze
  const windSpecks = Array.from({ length: 24 }, function () {
    return {
      x: 28 + Math.random() * (WIDTH - 56),
      y: 28 + Math.random() * (HEIGHT - 72),
      len: 10 + Math.random() * 14,
      speed: 140 + Math.random() * 120,
    };
  });

  let mode = "menu"; // "menu" | "playing" | "instructions" | "win" | "broken" | "exit"
  let lastTime = 0;
  const keys = new Set();

  function setOverlay(active) {
    ui.overlayMenu.classList.toggle("hidden", active !== "menu");
    ui.overlayInstructions.classList.toggle("hidden", active !== "instructions");
    ui.overlayWin.classList.toggle("hidden", active !== "win");
    ui.overlayBroken.classList.toggle("hidden", active !== "broken");
    ui.overlayExit.classList.toggle("hidden", active !== "exit");
  }

  function updateHUD() {
    if (puzzleSwitch.pressed) {
      ui.door.textContent = "DOOR: UNLOCKED";
      ui.door.classList.add("open");
      ui.hint.textContent = "Head up to the top-right door to escape!";
    } else {
      ui.door.textContent = "DOOR: LOCKED";
      ui.door.classList.remove("open");
      ui.hint.textContent = "Press E near the cargo to pick up / drop";
    }

    const pct = Math.max(0, Math.min(100, Math.round((cargo.health / cargo.maxHealth) * 100)));
    ui.cargoFill.style.width = pct + "%";
    ui.cargoFill.classList.toggle("warn", pct > 35 && pct <= 65);
    ui.cargoFill.classList.toggle("low", pct <= 35);
    ui.cargoPct.textContent = pct + "%";

    ui.level.textContent = "LVL " + currentLevel;
    ui.score.textContent = "SCORE: " + score + " / " + getTargetScore();
    ui.energy.textContent = "LIFT: " + elevatorEnergy + "%";
    if (elevatorEnergy <= 0) {
      ui.energy.classList.remove("subtle");
      ui.hint.textContent = "Elevator energy empty! Press R to reset";
    } else {
      ui.energy.classList.add("subtle");
    }

    if (ruleSet === 0) {
      ui.ruleGravity.textContent = "GRAVITY: NORMAL";
      ui.ruleGravity.className = "rule-pill active";
      ui.rulePlatform.textContent = "PLAT: STILL";
      ui.rulePlatform.className = "rule-pill";
      ui.ruleElevator.textContent = "LIFT: UP ↑";
      ui.ruleElevator.className = "rule-pill active";
    } else if (ruleSet === 1) {
      ui.ruleGravity.textContent = "GRAVITY: LIGHT";
      ui.ruleGravity.className = "rule-pill breeze";
      ui.rulePlatform.textContent = "PLAT: RIGHT →";
      ui.rulePlatform.className = "rule-pill breeze";
      ui.ruleElevator.textContent = "LIFT: DOWN ↓";
      ui.ruleElevator.className = "rule-pill";
    } else {
      ui.ruleGravity.textContent = "GRAVITY: NORMAL";
      ui.ruleGravity.className = "rule-pill active";
      ui.rulePlatform.textContent = "PLAT: LEFT ←";
      ui.rulePlatform.className = "rule-pill breeze";
      ui.ruleElevator.textContent = "LIFT: UP ↑";
      ui.ruleElevator.className = "rule-pill active";
    }
  }

  function addScore(points) {
    score = Math.min(getTargetScore(), score + points);
    updateHUD();
  }

  function swapRules() {
    ruleSet = (ruleSet + 1) % 3;
    if (!scoredRuleSwap) {
      scoredRuleSwap = true;
      addScore(20);
    } else {
      updateHUD();
    }
  }

  function applyLevelLayout(lvl) {
    if (lvl === 5) {
      // Level 5 (Finale): Grand 3-floor puzzle with 3 connected lifts, dual routes & 4 obstacles
      platforms.splice(
        0,
        platforms.length,
        { x: 28, y: 476, w: 200, h: 20, color: COLORS.coral },  // Floor 1 West (spawn)
        { x: 356, y: 476, w: 248, h: 20, color: COLORS.amber }, // Floor 1 Center (transfer)
        { x: 728, y: 476, w: 204, h: 20, color: COLORS.blue },  // Floor 1 East
        { x: 96, y: 320, w: 240, h: 20, color: COLORS.sage },   // Floor 2 West (switch route)
        { x: 604, y: 320, w: 260, h: 20, color: COLORS.sage },  // Floor 2 East (express route)
        { x: 220, y: 162, w: 520, h: 20, color: COLORS.amber }  // Floor 3 Grand Exit Deck
      );
      elevators.splice(
        0,
        elevators.length,
        { x: 252, y: 476, w: 80, h: 18, minY: 320, maxY: 476, targetY: 476, speed: 130, dy: 0, moving: false, tabColor: COLORS.sage },
        { x: 626, y: 476, w: 80, h: 18, minY: 320, maxY: 476, targetY: 476, speed: 130, dy: 0, moving: false, tabColor: COLORS.blue },
        { x: 438, y: 320, w: 86, h: 18, minY: 162, maxY: 320, targetY: 320, speed: 135, dy: 0, moving: false, tabColor: COLORS.coral }
      );
      puzzleSwitch.x = 136;
      puzzleSwitch.y = 306;
      exitDoor.x = 656;
      exitDoor.y = 92;
      player.x = 68;
      player.y = 438;
      cargo.x = 142;
      cargo.y = 448;
      obstacles.splice(
        0,
        obstacles.length,
        { x: 380, y: 448, w: 26, h: 26, axis: "x", min: 364, max: 568, speed: 110, dir: 1 },
        { x: 180, y: 292, w: 26, h: 26, axis: "x", min: 186, max: 304, speed: 95, dir: 1 },
        { x: 620, y: 292, w: 26, h: 26, axis: "x", min: 612, max: 828, speed: 115, dir: -1 },
        { x: 340, y: 134, w: 26, h: 26, axis: "x", min: 236, max: 600, speed: 122, dir: 1 }
      );
    } else if (lvl === 4) {
      // Level 4: Challenging 3-floor puzzle with 3 connected lifts & limited energy (80%)
      platforms.splice(
        0,
        platforms.length,
        { x: 28, y: 472, w: 196, h: 20, color: COLORS.coral },  // Floor 1 West (spawn)
        { x: 356, y: 472, w: 220, h: 20, color: COLORS.amber }, // Floor 1 Center
        { x: 716, y: 472, w: 216, h: 20, color: COLORS.blue },  // Floor 1 East
        { x: 100, y: 318, w: 210, h: 20, color: COLORS.sage },  // Floor 2 West
        { x: 560, y: 318, w: 300, h: 20, color: COLORS.amber }, // Floor 2 East (switch!)
        { x: 160, y: 162, w: 500, h: 20, color: COLORS.blue }   // Floor 3 Top (exit West)
      );
      elevators.splice(
        0,
        elevators.length,
        { x: 248, y: 472, w: 80, h: 18, minY: 318, maxY: 472, targetY: 472, speed: 125, dy: 0, moving: false, tabColor: COLORS.sage },
        { x: 604, y: 472, w: 84, h: 18, minY: 318, maxY: 472, targetY: 472, speed: 125, dy: 0, moving: false, tabColor: COLORS.amber },
        { x: 430, y: 318, w: 86, h: 18, minY: 162, maxY: 318, targetY: 318, speed: 130, dy: 0, moving: false, tabColor: COLORS.blue }
      );
      puzzleSwitch.x = 770;
      puzzleSwitch.y = 304;
      exitDoor.x = 220;
      exitDoor.y = 92;
      player.x = 68;
      player.y = 434;
      cargo.x = 140;
      cargo.y = 444;
      obstacles.splice(
        0,
        obstacles.length,
        { x: 380, y: 444, w: 26, h: 26, axis: "x", min: 364, max: 540, speed: 105, dir: 1 },
        { x: 600, y: 290, w: 26, h: 26, axis: "x", min: 572, max: 720, speed: 112, dir: -1 },
        { x: 320, y: 134, w: 26, h: 26, axis: "x", min: 290, max: 620, speed: 118, dir: 1 }
      );
    } else if (lvl === 3) {
      // Level 3: 3-floor room with 3 connected paper elevators & dual cargo paths
      platforms.splice(
        0,
        platforms.length,
        { x: 28, y: 472, w: 220, h: 20, color: COLORS.coral },  // Floor 1 West (spawn)
        { x: 380, y: 472, w: 220, h: 20, color: COLORS.amber }, // Floor 1 Center (cargo transfer)
        { x: 720, y: 472, w: 212, h: 20, color: COLORS.blue },  // Floor 1 East
        { x: 110, y: 318, w: 230, h: 20, color: COLORS.sage },  // Floor 2 West (switch path)
        { x: 560, y: 318, w: 260, h: 20, color: COLORS.sage },  // Floor 2 East (bridge)
        { x: 260, y: 162, w: 460, h: 20, color: COLORS.coral }  // Floor 3 Top (exit deck)
      );
      elevators.splice(
        0,
        elevators.length,
        {
          x: 274,
          y: 472,
          w: 80,
          h: 18,
          minY: 318,
          maxY: 472,
          targetY: 472,
          speed: 125,
          dy: 0,
          moving: false,
          tabColor: COLORS.sage,
        },
        {
          x: 618,
          y: 472,
          w: 80,
          h: 18,
          minY: 318,
          maxY: 472,
          targetY: 472,
          speed: 125,
          dy: 0,
          moving: false,
          tabColor: COLORS.blue,
        },
        {
          x: 446,
          y: 318,
          w: 84,
          h: 18,
          minY: 162,
          maxY: 318,
          targetY: 318,
          speed: 130,
          dy: 0,
          moving: false,
          tabColor: COLORS.coral,
        }
      );
      puzzleSwitch.x = 176;
      puzzleSwitch.y = 304;
      exitDoor.x = 640;
      exitDoor.y = 92;
      player.x = 76;
      player.y = 434;
      cargo.x = 152;
      cargo.y = 444;
      obstacles.splice(
        0,
        obstacles.length,
        { x: 400, y: 444, w: 26, h: 26, axis: "x", min: 388, max: 568, speed: 95, dir: 1 },
        { x: 590, y: 290, w: 26, h: 26, axis: "x", min: 568, max: 790, speed: 110, dir: -1 },
        { x: 350, y: 134, w: 26, h: 26, axis: "x", min: 270, max: 580, speed: 105, dir: 1 }
      );
    } else if (lvl === 2) {
      platforms.splice(
        0,
        platforms.length,
        { x: 28, y: 456, w: 204, h: 20, color: COLORS.coral },
        { x: 340, y: 390, w: 210, h: 20, color: COLORS.sage },
        { x: 720, y: 320, w: 212, h: 20, color: COLORS.amber },
        { x: 100, y: 230, w: 224, h: 20, color: COLORS.blue },
        { x: 560, y: 155, w: 320, h: 20, color: COLORS.sage }
      );
      elevators.splice(
        0,
        elevators.length,
        { x: 256, y: 456, w: 84, h: 18, minY: 230, maxY: 456, targetY: 456, speed: 120, dy: 0, moving: false, tabColor: COLORS.blue },
        { x: 604, y: 410, w: 86, h: 18, minY: 155, maxY: 410, targetY: 410, speed: 130, dy: 0, moving: false, tabColor: COLORS.coral }
      );
      puzzleSwitch.x = 140;
      puzzleSwitch.y = 216;
      exitDoor.x = 800;
      exitDoor.y = 85;
      player.x = 92;
      player.y = 418;
      cargo.x = 172;
      cargo.y = 430;
      obstacles.splice(
        0,
        obstacles.length,
        { x: 380, y: 362, w: 26, h: 26, axis: "x", min: 348, max: 520, speed: 90, dir: 1 },
        { x: 640, y: 127, w: 26, h: 26, axis: "x", min: 568, max: 740, speed: 100, dir: -1 }
      );
    } else {
      // Level 1: Super easy beginner room — wide platforms, no obstacles, switch & door right ahead!
      platforms.splice(
        0,
        platforms.length,
        { x: 28, y: 456, w: 300, h: 20, color: COLORS.coral },  // Wide spawn ledge
        { x: 356, y: 420, w: 250, h: 20, color: COLORS.sage },  // Easy middle step (switch here!)
        { x: 636, y: 384, w: 296, h: 20, color: COLORS.amber }, // Wide exit platform
        { x: 100, y: 240, w: 224, h: 20, color: COLORS.blue },  // Optional upper balcony
        { x: 560, y: 175, w: 320, h: 20, color: COLORS.sage }   // Optional top deck
      );
      elevators.splice(
        0,
        elevators.length,
        { x: 256, y: 456, w: 84, h: 18, minY: 240, maxY: 456, targetY: 456, speed: 120, dy: 0, moving: false, tabColor: COLORS.blue },
        { x: 604, y: 384, w: 86, h: 18, minY: 175, maxY: 384, targetY: 384, speed: 130, dy: 0, moving: false, tabColor: COLORS.coral }
      );
      puzzleSwitch.x = 456;
      puzzleSwitch.y = 406;
      exitDoor.x = 800;
      exitDoor.y = 314;
      player.x = 92;
      player.y = 418;
      cargo.x = 156;
      cargo.y = 430;
      obstacles.splice(0, obstacles.length);
    }
  }

  function winLevel() {
    const target = getTargetScore();
    score = target;
    if (currentLevel < 5 && unlockedLevel < currentLevel + 1) {
      unlockedLevel = currentLevel + 1;
      try {
        window.localStorage.setItem("paper_lift_unlocked_level", String(unlockedLevel));
      } catch (_) {}
    }
    ui.winTitle.textContent = "LEVEL " + currentLevel + " CLEARED!";
    if (currentLevel < 5) {
      const next = currentLevel + 1;
      ui.winSubtitle.textContent = "Score: " + score + " / " + target + " — Level " + next + " is automatically unlocked!";
      ui.btnNextLevel.style.display = "inline-block";
      ui.btnNextLevel.textContent = "PLAY LEVEL " + next;
    } else {
      ui.winSubtitle.textContent = "Score: " + score + " / " + target + " — Grand Finale Complete! You mastered all 5 puzzle rooms!";
      ui.btnNextLevel.style.display = "none";
    }
    mode = "win";
    setOverlay("win");
    updateHUD();
  }

  function resetRoom() {
    elevatorEnergy = currentLevel === 4 ? 80 : MAX_ELEVATOR_ENERGY;
    score = 0;
    scoredPickup = false;
    scoredRuleSwap = false;
    player.vx = 0;
    player.vy = 0;
    player.grounded = false;
    player.facing = 1;
    player.activeElevator = null;
    cargo.vx = 0;
    cargo.vy = 0;
    cargo.health = cargo.maxHealth;
    cargo.carried = false;
    cargo.activeElevator = null;
    cargo.damageFlash = 0;
    puzzleSwitch.pressed = false;
    applyLevelLayout(currentLevel);
    updateHUD();
  }

  function findNearbyElevator() {
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    for (let i = 0; i < elevators.length; i++) {
      const el = elevators[i];
      if (player.activeElevator === el) return el;
      const cx = el.x + el.w / 2;
      const cy = el.y + el.h / 2;
      if (Math.hypot(px - cx, py - cy) <= 78) return el;
    }
    return null;
  }

  function tryActivateElevator(el) {
    const cost = currentLevel === 1 ? 5 : currentLevel === 3 ? 12 : 15;
    if (elevatorEnergy < cost) {
      elevatorEnergy = 0;
      updateHUD();
      return false;
    }
    elevatorEnergy = Math.max(0, elevatorEnergy - cost);
    if (ruleSet === 1) {
      el.targetY = el.maxY; // LIFT: DOWN ↓ rule
    } else {
      el.targetY = Math.abs(el.y - el.minY) < 12 ? el.maxY : el.minY;
    }
    el.moving = true;
    updateHUD();
    return true;
  }

  function interact() {
    // 1. If Player 1 is on or right next to an elevator, toggle it between top & bottom stops
    const el = findNearbyElevator();
    if (el && (player.activeElevator === el || cargo.carried)) {
      tryActivateElevator(el);
      return;
    }

    // 2. Otherwise pick up or drop the fragile cargo if nearby
    if (cargo.carried) {
      cargo.carried = false;
      cargo.x = Math.max(28, Math.min(WIDTH - 28 - cargo.w, player.x + (player.facing > 0 ? player.w + 4 : -cargo.w - 4)));
      cargo.y = player.y + player.h - cargo.h;
      cargo.vx = player.vx * 0.25;
      cargo.vy = Math.min(0, player.vy * 0.25);
      return;
    }

    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    const cx = cargo.x + cargo.w / 2;
    const cy = cargo.y + cargo.h / 2;
    if (Math.hypot(px - cx, py - cy) <= 56) {
      cargo.carried = true;
      cargo.vx = 0;
      cargo.vy = 0;
      cargo.activeElevator = null;
      if (!scoredPickup) {
        scoredPickup = true;
        addScore(20);
      }
      return;
    }

    // 3. Fallback: operate nearby elevator even if not standing on it
    if (el) {
      tryActivateElevator(el);
    }
  }

  function startGame() {
    resetRoom();
    mode = "playing";
    setOverlay(null);
    lastTime = performance.now();
  }

  function showMenu() {
    mode = "menu";
    setOverlay("menu");
  }

  function exitGame() {
    mode = "exit";
    setOverlay("exit");
    try {
      window.close();
    } catch (_) {
      // Fallback handled by exit overlay
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function update(dt) {
    // Move paper elevators smoothly toward their target stop
    for (let i = 0; i < elevators.length; i++) {
      const el = elevators[i];
      const prevY = el.y;
      const diff = el.targetY - el.y;
      if (Math.abs(diff) <= el.speed * dt) {
        el.y = el.targetY;
        el.moving = false;
      } else {
        el.y += Math.sign(diff) * el.speed * dt;
        el.moving = true;
      }
      el.dy = el.y - prevY;
    }

    if (mode !== "playing") return;

    // Carry player along with the elevator they stand on
    if (player.activeElevator) {
      player.y += player.activeElevator.dy;
    }

    // Smooth horizontal movement with acceleration and deceleration
    let moveX = 0;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;
    const targetVx = moveX * MOVE_SPEED;
    const accel = moveX !== 0 ? 1800 : 2100;
    if (player.vx < targetVx) {
      player.vx = Math.min(targetVx, player.vx + accel * dt);
    } else if (player.vx > targetVx) {
      player.vx = Math.max(targetVx, player.vx - accel * dt);
    }
    if (moveX !== 0) player.facing = moveX;

    // Jump (W / Up Arrow; Space swaps environmental rules)
    if ((keys.has("KeyW") || keys.has("ArrowUp")) && player.grounded) {
      player.vy = ruleSet === 1 ? JUMP_FORCE * 0.9 : JUMP_FORCE;
      player.grounded = false;
      player.activeElevator = null;
    }

    // Active environmental rules
    const activeGravity = ruleSet === 1 ? 560 : GRAVITY;
    const windPush = ruleSet === 1 ? 52 : ruleSet === 2 ? -52 : 0;

    // Update drifting paper-breeze lines when wind is active
    if (ruleSet === 1) {
      for (let i = 0; i < windSpecks.length; i++) {
        const ws = windSpecks[i];
        ws.x += ws.speed * dt;
        if (ws.x > WIDTH - 28) {
          ws.x = 28;
          ws.y = 28 + Math.random() * (HEIGHT - 72);
        }
      }
    }

    // Gravity + gentle breeze drift
    player.vy = Math.min(820, player.vy + activeGravity * dt);

    const solids = walls.concat(platforms);

    // Move horizontally & resolve walls/platforms
    player.x += (player.vx + windPush * 0.45) * dt;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (rectsOverlap(player, s)) {
        if (player.vx > 0) player.x = s.x - player.w;
        else if (player.vx < 0) player.x = s.x + s.w;
      }
    }

    // Move vertically & resolve floors/platforms/elevators
    const prevBottom = player.y + player.h;
    player.y += player.vy * dt;
    player.grounded = false;
    player.activeElevator = null;

    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (rectsOverlap(player, s)) {
        if (player.vy > 0) {
          player.y = s.y - player.h;
          player.vy = 0;
          player.grounded = true;
        } else if (player.vy < 0) {
          player.y = s.y + s.h;
          player.vy = 0;
        }
      }
    }

    // One-way top landing for paper elevators
    for (let i = 0; i < elevators.length; i++) {
      const el = elevators[i];
      const withinX = player.x + player.w > el.x + 2 && player.x < el.x + el.w - 2;
      if (player.vy >= 0 && withinX && prevBottom <= el.y + 12 && player.y + player.h >= el.y) {
        player.y = el.y - player.h;
        player.vy = 0;
        player.grounded = true;
        player.activeElevator = el;
      }
    }

    // Check golden switch (Player 1 or dropped cargo can trigger it!)
    if (
      !puzzleSwitch.pressed &&
      (rectsOverlap(player, puzzleSwitch) || (!cargo.carried && rectsOverlap(cargo, puzzleSwitch)))
    ) {
      puzzleSwitch.pressed = true;
      addScore(40);
    }

    // Update fragile cargo
    cargo.damageFlash = Math.max(0, cargo.damageFlash - dt);
    if (cargo.carried) {
      cargo.x = player.x + (player.w - cargo.w) / 2;
      cargo.y = player.y - cargo.h - 2;
    } else {
      if (cargo.activeElevator) {
        cargo.y += cargo.activeElevator.dy;
      }
      cargo.vx = cargo.vx * 0.88 + windPush * 0.14;
      cargo.vy = Math.min(820, cargo.vy + activeGravity * dt);

      // Horizontal cargo collisions
      cargo.x += cargo.vx * dt;
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (rectsOverlap(cargo, s)) {
          if (cargo.vx > 0) cargo.x = s.x - cargo.w;
          else if (cargo.vx < 0) cargo.x = s.x + s.w;
          cargo.vx = 0;
        }
      }

      // Vertical cargo collisions + fall damage
      const prevCargoBottom = cargo.y + cargo.h;
      const impactVy = cargo.vy;
      cargo.y += cargo.vy * dt;
      cargo.activeElevator = null;
      let landed = false;

      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (rectsOverlap(cargo, s)) {
          if (cargo.vy > 0) {
            cargo.y = s.y - cargo.h;
            cargo.vy = 0;
            landed = true;
          } else if (cargo.vy < 0) {
            cargo.y = s.y + s.h;
            cargo.vy = 0;
          }
        }
      }

      for (let i = 0; i < elevators.length; i++) {
        const el = elevators[i];
        const withinX = cargo.x + cargo.w > el.x + 2 && cargo.x < el.x + el.w - 2;
        if (cargo.vy >= 0 && withinX && prevCargoBottom <= el.y + el.h && cargo.y + cargo.h >= el.y) {
          cargo.y = el.y - cargo.h;
          cargo.vy = 0;
          cargo.activeElevator = el;
          landed = true;
        }
      }

      if (landed && impactVy > 320) {
        const dmg = Math.min(40, Math.round((impactVy - 290) / 10));
        cargo.health = Math.max(0, cargo.health - dmg);
        cargo.damageFlash = 0.28;
        updateHUD();
        if (cargo.health <= 0) {
          mode = "broken";
          setOverlay("broken");
          return;
        }
      }
    }

    // Move obstacles continuously in fixed patrol patterns
    hitCooldown = Math.max(0, hitCooldown - dt);
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (ob.axis === "x") {
        ob.x += ob.dir * ob.speed * dt;
        if (ob.x <= ob.min) {
          ob.x = ob.min;
          ob.dir = 1;
        } else if (ob.x >= ob.max) {
          ob.x = ob.max;
          ob.dir = -1;
        }
      } else {
        ob.y += ob.dir * ob.speed * dt;
        if (ob.y <= ob.min) {
          ob.y = ob.min;
          ob.dir = 1;
        } else if (ob.y >= ob.max) {
          ob.y = ob.max;
          ob.dir = -1;
        }
      }
    }

    // Check obstacle collisions with Player 1 and cargo
    if (hitCooldown <= 0) {
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        const hitPlayer = rectsOverlap(player, ob);
        const hitCargo = rectsOverlap(cargo, ob);
        if (hitPlayer || hitCargo) {
          hitCooldown = 0.75;
          if (hitPlayer) {
            player.vy = -260;
            player.vx = ob.dir * 210;
          }
          if (hitCargo || cargo.carried) {
            cargo.health = Math.max(0, cargo.health - 25);
            cargo.damageFlash = 0.35;
            updateHUD();
            if (cargo.health <= 0) {
              mode = "broken";
              setOverlay("broken");
              return;
            }
          }
          break;
        }
      }
    }

    // Check exit door (Levels 3, 4 & 5 require delivering the fragile cargo safely!)
    if (puzzleSwitch.pressed && rectsOverlap(player, exitDoor)) {
      const cargoSafeAtDoor =
        cargo.health > 0 && (cargo.carried || rectsOverlap(cargo, exitDoor));
      if (currentLevel >= 3 && !cargoSafeAtDoor) {
        ui.hint.textContent = "Bring the fragile cargo safely to the exit door!";
      } else {
        winLevel();
      }
    }
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawRoomBackground() {
    // Subtle room tint changes when rules are swapped (golden tint on Level 5 finale)
    ctx.fillStyle = ruleSet === 1 ? "#eef6fb" : currentLevel === 5 ? "#fff4dc" : COLORS.roomBg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Wind streaks when Paper Breeze rule is active
    if (ruleSet === 1) {
      ctx.save();
      ctx.strokeStyle = "rgba(107, 154, 196, 0.35)";
      ctx.lineWidth = 2;
      for (let i = 0; i < windSpecks.length; i++) {
        const ws = windSpecks[i];
        ctx.beginPath();
        ctx.moveTo(ws.x, ws.y);
        ctx.lineTo(ws.x + ws.len, ws.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Light graph-paper grid
    ctx.strokeStyle = COLORS.gridLine;
    ctx.lineWidth = 1;
    for (let x = 28; x < WIDTH - 28; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x, HEIGHT - 44);
      ctx.stroke();
    }
    for (let y = 28; y < HEIGHT - 44; y += 32) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(WIDTH - 28, y);
      ctx.stroke();
    }

    // Decorative dashed cable connecting switch to exit door
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = puzzleSwitch.pressed ? COLORS.doorOpen : "rgba(61, 64, 91, 0.18)";
    ctx.beginPath();
    ctx.moveTo(puzzleSwitch.x + puzzleSwitch.w / 2, puzzleSwitch.y + 6);
    ctx.lineTo(902, puzzleSwitch.y + 6);
    ctx.lineTo(902, exitDoor.y + exitDoor.h / 2);
    ctx.lineTo(exitDoor.x + exitDoor.w, exitDoor.y + exitDoor.h / 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawWalls() {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      ctx.fillStyle = w.color;
      ctx.fillRect(w.x, w.y, w.w, w.h);
    }
    // Crisp floor highlight strip
    ctx.fillStyle = COLORS.floorTop;
    ctx.fillRect(28, 556, WIDTH - 56, 7);
  }

  function drawPlatforms() {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      // Soft paper shadow
      ctx.fillStyle = COLORS.shadow;
      drawRoundedRect(p.x + 5, p.y + 6, p.w, p.h, 6);
      ctx.fill();

      // Platform body
      ctx.fillStyle = p.color;
      ctx.strokeStyle = COLORS.wall;
      ctx.lineWidth = 2.5;
      drawRoundedRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();
      ctx.stroke();

      // Top highlight fold
      ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
      ctx.fillRect(p.x + 8, p.y + 3, p.w - 16, 4);
    }
  }

  function drawElevators() {
    for (let i = 0; i < elevators.length; i++) {
      const el = elevators[i];
      const cx = el.x + el.w / 2;

      // Vertical dashed guide rail
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = "rgba(61, 64, 91, 0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, el.minY + el.h / 2);
      ctx.lineTo(cx, el.maxY + el.h / 2);
      ctx.stroke();
      ctx.restore();

      // Track endpoints
      ctx.fillStyle = el.tabColor;
      ctx.beginPath();
      ctx.arc(cx, el.minY + el.h / 2, 4, 0, Math.PI * 2);
      ctx.arc(cx, el.maxY + el.h / 2, 4, 0, Math.PI * 2);
      ctx.fill();

      // Soft drop shadow
      ctx.fillStyle = COLORS.shadow;
      drawRoundedRect(el.x + 4, el.y + 5, el.w, el.h, 4);
      ctx.fill();

      // Folded paper elevator body
      ctx.fillStyle = COLORS.paper;
      ctx.strokeStyle = COLORS.wall;
      ctx.lineWidth = 2;
      drawRoundedRect(el.x, el.y, el.w, el.h, 4);
      ctx.fill();
      ctx.stroke();

      // Center crease line & side color tabs
      ctx.strokeStyle = COLORS.paperFold;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(el.x + 12, el.y + el.h / 2);
      ctx.lineTo(el.x + el.w - 12, el.y + el.h / 2);
      ctx.stroke();

      ctx.fillStyle = el.tabColor;
      ctx.fillRect(el.x + 2, el.y + 3, 7, el.h - 6);
      ctx.fillRect(el.x + el.w - 9, el.y + 3, 7, el.h - 6);
    }
  }

  function drawSwitchAndDoor() {
    // Golden switch
    const swH = puzzleSwitch.pressed ? 6 : puzzleSwitch.h;
    const swY = puzzleSwitch.pressed ? puzzleSwitch.y + 8 : puzzleSwitch.y;
    ctx.fillStyle = puzzleSwitch.pressed ? COLORS.doorOpen : "#f4b942";
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 2;
    drawRoundedRect(puzzleSwitch.x, swY, puzzleSwitch.w, swH, 4);
    ctx.fill();
    ctx.stroke();

    // Base plate under switch
    ctx.fillStyle = COLORS.wall;
    ctx.fillRect(puzzleSwitch.x - 4, puzzleSwitch.y + puzzleSwitch.h - 2, puzzleSwitch.w + 8, 4);

    // Exit Door
    ctx.fillStyle = COLORS.shadow;
    drawRoundedRect(exitDoor.x + 5, exitDoor.y + 5, exitDoor.w, exitDoor.h, 8);
    ctx.fill();

    ctx.fillStyle = puzzleSwitch.pressed ? COLORS.doorOpen : COLORS.doorLocked;
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 2.5;
    drawRoundedRect(exitDoor.x, exitDoor.y, exitDoor.w, exitDoor.h, 8);
    ctx.fill();
    ctx.stroke();

    // Door inner panel
    ctx.fillStyle = puzzleSwitch.pressed ? "#e6f7f4" : "rgba(255,255,255,0.22)";
    drawRoundedRect(exitDoor.x + 8, exitDoor.y + 10, exitDoor.w - 16, exitDoor.h - 18, 4);
    ctx.fill();

    // Door knob
    ctx.fillStyle = COLORS.wall;
    ctx.beginPath();
    ctx.arc(exitDoor.x + exitDoor.w - 14, exitDoor.y + exitDoor.h / 2 + 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer() {
    // Grounded soft shadow
    ctx.fillStyle = COLORS.shadow;
    drawRoundedRect(player.x + 3, player.y + 4, player.w, player.h, 6);
    ctx.fill();

    // Cute folded-paper character
    ctx.fillStyle = COLORS.paper;
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 2.5;
    drawRoundedRect(player.x, player.y, player.w, player.h, 6);
    ctx.fill();
    ctx.stroke();

    // Folded corner accent
    ctx.fillStyle = COLORS.coral;
    ctx.beginPath();
    ctx.moveTo(player.x + player.w - 10, player.y);
    ctx.lineTo(player.x + player.w, player.y);
    ctx.lineTo(player.x + player.w, player.y + 10);
    ctx.closePath();
    ctx.fill();

    // Eyes facing movement direction
    const eyeOffset = player.facing > 0 ? 3 : -3;
    ctx.fillStyle = COLORS.wall;
    ctx.beginPath();
    ctx.arc(player.x + 10 + eyeOffset, player.y + 14, 2.6, 0, Math.PI * 2);
    ctx.arc(player.x + 18 + eyeOffset, player.y + 14, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Floating name tag ("Player 1")
    ctx.save();
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    const label = player.name;
    const textW = ctx.measureText(label).width;
    const padX = 6;
    const tagW = textW + padX * 2;
    const tagH = 18;
    const tagX = player.x + player.w / 2 - tagW / 2;
    const tagY = player.y - tagH - 6;

    ctx.fillStyle = "rgba(61, 64, 91, 0.88)";
    drawRoundedRect(tagX, tagY, tagW, tagH, 5);
    ctx.fill();

    ctx.fillStyle = COLORS.paper;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, player.x + player.w / 2, tagY + tagH / 2 + 0.5);
    ctx.restore();
  }

  function drawCargo() {
    // Soft shadow
    ctx.fillStyle = COLORS.shadow;
    drawRoundedRect(cargo.x + 3, cargo.y + 4, cargo.w, cargo.h, 5);
    ctx.fill();

    // Box body (flashes coral on impact damage)
    ctx.fillStyle = cargo.damageFlash > 0 ? COLORS.coral : COLORS.amber;
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 2.2;
    drawRoundedRect(cargo.x, cargo.y, cargo.w, cargo.h, 5);
    ctx.fill();
    ctx.stroke();

    // Fragile cross-tape / diagonal mark
    ctx.strokeStyle = "rgba(61, 64, 91, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cargo.x + 5, cargo.y + 5);
    ctx.lineTo(cargo.x + cargo.w - 5, cargo.y + cargo.h - 5);
    ctx.moveTo(cargo.x + cargo.w - 5, cargo.y + 5);
    ctx.lineTo(cargo.x + 5, cargo.y + cargo.h - 5);
    ctx.stroke();

    // Crack line when damaged
    if (cargo.health < 70) {
      ctx.strokeStyle = "#9c2f1f";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cargo.x + 8, cargo.y + 2);
      ctx.lineTo(cargo.x + 13, cargo.y + 12);
      ctx.lineTo(cargo.x + 10, cargo.y + 20);
      ctx.stroke();
    }

    // Small "E" pickup prompt when Player 1 is nearby and not carrying
    if (mode === "playing" && !cargo.carried) {
      const dist = Math.hypot(
        player.x + player.w / 2 - (cargo.x + cargo.w / 2),
        player.y + player.h / 2 - (cargo.y + cargo.h / 2)
      );
      if (dist <= 56) {
        ctx.fillStyle = COLORS.wall;
        drawRoundedRect(cargo.x + cargo.w / 2 - 9, cargo.y - 22, 18, 16, 4);
        ctx.fill();
        ctx.fillStyle = COLORS.paper;
        ctx.font = "800 10px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("E", cargo.x + cargo.w / 2, cargo.y - 13.5);
      }
    }
  }

  function drawObstacles() {
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      // Faint dashed patrol track
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(201, 91, 69, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ob.axis === "x") {
        ctx.moveTo(ob.min + ob.w / 2, ob.y + ob.h / 2);
        ctx.lineTo(ob.max + ob.w / 2, ob.y + ob.h / 2);
      } else {
        ctx.moveTo(ob.x + ob.w / 2, ob.min + ob.h / 2);
        ctx.lineTo(ob.x + ob.w / 2, ob.max + ob.h / 2);
      }
      ctx.stroke();
      ctx.restore();

      // Hazard block body
      ctx.fillStyle = "#c95b45";
      ctx.strokeStyle = COLORS.wall;
      ctx.lineWidth = 2;
      drawRoundedRect(ob.x, ob.y, ob.w, ob.h, 5);
      ctx.fill();
      ctx.stroke();

      // Inner white X hazard mark
      ctx.strokeStyle = "#fffdf7";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ob.x + 6, ob.y + 6);
      ctx.lineTo(ob.x + ob.w - 6, ob.y + ob.h - 6);
      ctx.moveTo(ob.x + ob.w - 6, ob.y + 6);
      ctx.lineTo(ob.x + 6, ob.y + ob.h - 6);
      ctx.stroke();
    }
  }

  function render() {
    drawRoomBackground();
    drawElevators();
    drawPlatforms();
    drawSwitchAndDoor();
    drawObstacles();
    drawWalls();
    drawCargo();
    drawPlayer();
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    window.requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", function (event) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    keys.add(event.code);

    if (event.code === "Space" && mode === "playing") {
      swapRules();
    } else if (event.code === "KeyE" && mode === "playing") {
      interact();
    } else if (event.code === "KeyR" && mode === "playing") {
      resetRoom();
    } else if (event.code === "Escape") {
      if (mode === "instructions" || mode === "exit" || mode === "playing" || mode === "win" || mode === "broken") {
        showMenu();
      }
    }
  });

  window.addEventListener("keyup", function (event) {
    keys.delete(event.code);
  });

  ui.btnPlay.addEventListener("click", startGame);
  ui.btnInstructions.addEventListener("click", function () {
    mode = "instructions";
    setOverlay("instructions");
  });
  ui.btnBack.addEventListener("click", showMenu);
  ui.btnPlayFromInfo.addEventListener("click", startGame);
  ui.btnExit.addEventListener("click", exitGame);
  ui.btnReturn.addEventListener("click", showMenu);
  ui.btnReset.addEventListener("click", function () {
    if (mode === "playing" || mode === "win") {
      startGame();
    }
  });
  ui.btnMenuTop.addEventListener("click", showMenu);
  ui.btnNextLevel.addEventListener("click", function () {
    currentLevel = Math.min(5, currentLevel + 1);
    startGame();
  });
  ui.btnReplay.addEventListener("click", startGame);
  ui.btnMenuWin.addEventListener("click", showMenu);
  ui.btnRetryBroken.addEventListener("click", startGame);
  ui.btnMenuBroken.addEventListener("click", showMenu);

  updateHUD();
  lastTime = performance.now();
  window.requestAnimationFrame(loop);
})();
