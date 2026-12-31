window.Starforge = window.Starforge || {};

(function () {
  const { WIDTH, HEIGHT, STORAGE_KEY, COLORS, PLAYER } = window.Starforge.CONFIG;
  const { Star, Player, Bullet, Enemy, Shard, Particle } = window.Starforge.Entities;
  const SoundEngine = window.Starforge.SoundEngine;

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const ui = {
    score: document.getElementById("hud-score"),
    best: document.getElementById("hud-best"),
    wave: document.getElementById("hud-wave"),
    shieldFill: document.getElementById("hud-shield-fill"),
    multiplier: document.getElementById("hud-multiplier"),
    dash: document.getElementById("hud-dash"),
    overlayStart: document.getElementById("overlay-start"),
    overlayInstructions: document.getElementById("overlay-instructions"),
    overlayExit: document.getElementById("overlay-exit"),
    overlayPause: document.getElementById("overlay-pause"),
    overlayGameOver: document.getElementById("overlay-gameover"),
    menuBest: document.getElementById("menu-best"),
    finalScore: document.getElementById("final-score"),
    finalBest: document.getElementById("final-best"),
    finalWave: document.getElementById("final-wave"),
    btnStart: document.getElementById("btn-start"),
    btnInstructions: document.getElementById("btn-instructions"),
    btnInstructionsBack: document.getElementById("btn-instructions-back"),
    btnInstructionsPlay: document.getElementById("btn-instructions-play"),
    btnExit: document.getElementById("btn-exit"),
    btnExitReturn: document.getElementById("btn-exit-return"),
    btnResume: document.getElementById("btn-resume"),
    btnRestartPause: document.getElementById("btn-restart-pause"),
    btnMenuPause: document.getElementById("btn-menu-pause"),
    btnRestart: document.getElementById("btn-restart"),
    btnMenuGameOver: document.getElementById("btn-menu-gameover"),
    btnMute: document.getElementById("btn-mute"),
    btnPause: document.getElementById("btn-pause"),
  };

  function loadBestScore() {
    try {
      return Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBestScore(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch (_) {
      // Ignore storage errors (private mode / restricted file://)
    }
  }

  const state = {
    mode: "menu", // "menu" | "playing" | "paused" | "gameover"
    score: 0,
    best: loadBestScore(),
    wave: 1,
    multiplier: 1,
    multiplierTimer: 0,
    killsInWave: 0,
    killsPerWave: 8,
    spawnTimer: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    lastTime: 0,
  };

  const sound = new SoundEngine();
  const player = new Player();
  const stars = Array.from({ length: 85 }, function () {
    return new Star();
  });
  let bullets = [];
  let enemies = [];
  let shards = [];
  let particles = [];

  const keys = new Set();
  const mouse = {
    x: WIDTH / 2,
    y: HEIGHT / 3,
    down: false,
  };

  function setOverlay(active) {
    ui.overlayStart.classList.toggle("hidden", active !== "start");
    ui.overlayInstructions.classList.toggle("hidden", active !== "instructions");
    ui.overlayExit.classList.toggle("hidden", active !== "exit");
    ui.overlayPause.classList.toggle("hidden", active !== "pause");
    ui.overlayGameOver.classList.toggle("hidden", active !== "gameover");
  }

  function showMainMenu() {
    state.mode = "menu";
    bullets = [];
    enemies = [];
    shards = [];
    particles = [];
    player.reset();
    ui.menuBest.textContent = state.best.toLocaleString();
    setOverlay("start");
    updateHUD();
  }

  function showInstructions() {
    state.mode = "instructions";
    setOverlay("instructions");
  }

  function exitGame() {
    state.mode = "exit";
    setOverlay("exit");
    try {
      window.close();
    } catch (_) {
      // Browsers may block closing tabs not opened by script; exit screen handles this gracefully
    }
  }

  function updateHUD() {
    ui.score.textContent = state.score.toLocaleString();
    ui.best.textContent = state.best.toLocaleString();
    ui.menuBest.textContent = state.best.toLocaleString();
    ui.wave.textContent = String(state.wave);
    ui.multiplier.textContent = "MULTIPLIER: x" + state.multiplier;

    const pct = Math.max(0, Math.min(100, (player.shield / PLAYER.maxShield) * 100));
    ui.shieldFill.style.width = pct + "%";
    ui.shieldFill.classList.toggle("low", pct <= 30);

    if (player.dashCooldown <= 0) {
      ui.dash.textContent = "DASH: READY";
      ui.dash.style.color = COLORS.player;
    } else {
      ui.dash.textContent = "DASH: " + player.dashCooldown.toFixed(1) + "s";
      ui.dash.style.color = "";
    }
  }

  function spawnBurst(x, y, color, count, speedMax) {
    for (let i = 0; i < count; i++) {
      particles.push(new Particle(x, y, color, 40, speedMax || 220));
    }
  }

  function addShake(duration, intensity) {
    state.shakeTime = Math.max(state.shakeTime, duration);
    state.shakeIntensity = Math.max(state.shakeIntensity, intensity);
  }

  function spawnEnemy() {
    const pad = 28;
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * WIDTH;
      y = -pad;
    } else if (edge === 1) {
      x = WIDTH + pad;
      y = Math.random() * HEIGHT;
    } else if (edge === 2) {
      x = Math.random() * WIDTH;
      y = HEIGHT + pad;
    } else {
      x = -pad;
      y = Math.random() * HEIGHT;
    }

    const roll = Math.random();
    let type = "basic";
    if (state.wave >= 2 && roll > 0.72) type = "fast";
    if (state.wave >= 3 && roll > 0.88) type = "heavy";

    enemies.push(new Enemy(type, x, y, state.wave));
  }

  function startGame() {
    sound.unlock();
    player.reset();
    bullets = [];
    enemies = [];
    shards = [];
    particles = [];
    state.score = 0;
    state.wave = 1;
    state.multiplier = 1;
    state.multiplierTimer = 0;
    state.killsInWave = 0;
    state.killsPerWave = 8;
    state.spawnTimer = 0.5;
    state.shakeTime = 0;
    state.mode = "playing";
    setOverlay(null);
    updateHUD();
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      setOverlay("pause");
    } else if (state.mode === "paused") {
      state.mode = "playing";
      setOverlay(null);
      state.lastTime = performance.now();
    }
  }

  function gameOver() {
    state.mode = "gameover";
    if (state.score > state.best) {
      state.best = state.score;
      saveBestScore(state.best);
    }
    ui.finalScore.textContent = state.score.toLocaleString();
    ui.finalBest.textContent = state.best.toLocaleString();
    ui.finalWave.textContent = String(state.wave);
    setOverlay("gameover");
    updateHUD();
  }

  function getMoveInput() {
    let dx = 0;
    let dy = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
    return { dx, dy };
  }

  function update(dt) {
    for (let i = 0; i < stars.length; i++) {
      stars[i].update(dt);
    }

    if (state.mode !== "playing") return;

    const move = getMoveInput();
    player.update(dt, move.dx, move.dy, mouse.x, mouse.y);

    // Firing
    if ((mouse.down || keys.has("Space")) && player.fireTimer <= 0) {
      const muzzleX = player.x + Math.cos(player.angle) * 18;
      const muzzleY = player.y + Math.sin(player.angle) * 18;
      bullets.push(new Bullet(muzzleX, muzzleY, player.angle));
      player.fireTimer = PLAYER.fireCooldown;
      sound.shoot();
    }

    // Multiplier decay
    if (state.multiplier > 1) {
      state.multiplierTimer -= dt;
      if (state.multiplierTimer <= 0) {
        state.multiplier = Math.max(1, state.multiplier - 1);
        state.multiplierTimer = 3.5;
      }
    }

    // Wave spawner
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy();
      const baseInterval = Math.max(0.32, 1.25 - (state.wave - 1) * 0.09);
      state.spawnTimer = baseInterval * (0.85 + Math.random() * 0.3);
    }

    // Update bullets
    bullets = bullets.filter(function (b) {
      return b.update(dt);
    });

    // Update enemies & collisions
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.update(dt, player.x, player.y);

      // Bullet hits
      let destroyed = false;
      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.radius) {
          bullets.splice(j, 1);
          e.hp -= 1;
          e.hitFlash = 0.08;
          spawnBurst(b.x, b.y, COLORS.bullet, 5, 140);
          if (e.hp <= 0) {
            enemies.splice(i, 1);
            destroyed = true;
            sound.explode();
            addShake(0.12, 5);
            spawnBurst(e.x, e.y, e.color, 16, 260);
            state.score += e.score * state.multiplier;
            state.killsInWave += 1;
            if (Math.random() < 0.65) {
              shards.push(new Shard(e.x, e.y));
            }
            if (state.killsInWave >= state.killsPerWave) {
              state.wave += 1;
              state.killsInWave = 0;
              state.killsPerWave = Math.round(state.killsPerWave * 1.25);
              player.shield = Math.min(PLAYER.maxShield, player.shield + 10);
            }
            break;
          } else {
            sound.hit();
          }
        }
      }
      if (destroyed) continue;

      // Player collision
      if (Math.hypot(e.x - player.x, e.y - player.y) < e.radius + player.radius - 2) {
        enemies.splice(i, 1);
        spawnBurst(e.x, e.y, e.color, 14, 220);
        if (player.invulnTimer <= 0) {
          player.shield -= e.damage;
          player.invulnTimer = PLAYER.invulnDuration;
          state.multiplier = 1;
          sound.damage();
          addShake(0.24, 10);
          if (player.shield <= 0) {
            player.shield = 0;
            spawnBurst(player.x, player.y, COLORS.player, 32, 320);
            gameOver();
            return;
          }
        }
      }
    }

    // Update shards
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      if (!s.update(dt, player.x, player.y)) {
        shards.splice(i, 1);
        continue;
      }
      if (Math.hypot(s.x - player.x, s.y - player.y) < s.radius + player.radius + 6) {
        shards.splice(i, 1);
        state.multiplier = Math.min(8, state.multiplier + 1);
        state.multiplierTimer = 4.5;
        state.score += 50 * state.multiplier;
        player.shield = Math.min(PLAYER.maxShield, player.shield + 4);
        sound.pickup();
        spawnBurst(s.x, s.y, COLORS.shard, 8, 130);
      }
    }

    // Update particles
    particles = particles.filter(function (p) {
      return p.update(dt);
    });

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    if (state.score > state.best) {
      state.best = state.score;
      saveBestScore(state.best);
    }

    updateHUD();
  }

  function render() {
    ctx.save();
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    if (state.shakeTime > 0) {
      const mag = state.shakeIntensity * (state.shakeTime / 0.24);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // Subtle tactical grid
    ctx.strokeStyle = "rgba(91, 140, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= HEIGHT; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }

    for (let i = 0; i < stars.length; i++) {
      stars[i].draw(ctx);
    }

    for (let i = 0; i < shards.length; i++) {
      shards[i].draw(ctx);
    }
    for (let i = 0; i < bullets.length; i++) {
      bullets[i].draw(ctx);
    }
    for (let i = 0; i < enemies.length; i++) {
      enemies[i].draw(ctx);
    }
    if (state.mode !== "gameover") {
      player.draw(ctx);
    }
    for (let i = 0; i < particles.length; i++) {
      particles[i].draw(ctx);
    }

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - state.lastTime) / 1000));
    state.lastTime = now;
    update(dt);
    render();
    window.requestAnimationFrame(loop);
  }

  function updateMousePos(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    mouse.x = (event.clientX - rect.left) * scaleX;
    mouse.y = (event.clientY - rect.top) * scaleY;
  }

  // Event listeners
  window.addEventListener("keydown", function (event) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    keys.add(event.code);

    if (event.code === "KeyP" && (state.mode === "playing" || state.mode === "paused")) {
      togglePause();
    } else if (event.code === "Escape") {
      if (state.mode === "instructions" || state.mode === "exit") {
        showMainMenu();
      } else if (state.mode === "playing" || state.mode === "paused") {
        togglePause();
      }
    } else if (
      (event.code === "ShiftLeft" || event.code === "ShiftRight") &&
      state.mode === "playing"
    ) {
      const move = getMoveInput();
      if (player.tryDash(move.dx, move.dy)) {
        sound.dash();
        spawnBurst(player.x, player.y, COLORS.player, 12, 180);
      }
    }
  });

  window.addEventListener("keyup", function (event) {
    keys.delete(event.code);
  });

  canvas.addEventListener("mousemove", updateMousePos);
  canvas.addEventListener("mousedown", function (event) {
    sound.unlock();
    updateMousePos(event);
    mouse.down = true;
  });
  window.addEventListener("mouseup", function () {
    mouse.down = false;
  });

  ui.btnStart.addEventListener("click", startGame);
  ui.btnInstructions.addEventListener("click", showInstructions);
  ui.btnInstructionsBack.addEventListener("click", showMainMenu);
  ui.btnInstructionsPlay.addEventListener("click", startGame);
  ui.btnExit.addEventListener("click", exitGame);
  ui.btnExitReturn.addEventListener("click", showMainMenu);
  ui.btnResume.addEventListener("click", togglePause);
  ui.btnRestartPause.addEventListener("click", startGame);
  ui.btnMenuPause.addEventListener("click", showMainMenu);
  ui.btnRestart.addEventListener("click", startGame);
  ui.btnMenuGameOver.addEventListener("click", showMainMenu);
  ui.btnPause.addEventListener("click", togglePause);
  ui.btnMute.addEventListener("click", function () {
    sound.unlock();
    const muted = sound.toggleMute();
    ui.btnMute.textContent = muted ? "SFX OFF" : "SFX ON";
  });

  // Initial render
  updateHUD();
  state.lastTime = performance.now();
  window.requestAnimationFrame(loop);
})();
