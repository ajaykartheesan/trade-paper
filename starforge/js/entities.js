window.Starforge = window.Starforge || {};

(function () {
  const { WIDTH, HEIGHT, COLORS, PLAYER } = window.Starforge.CONFIG;

  class Star {
    constructor() {
      this.reset(true);
    }

    reset(randomY) {
      this.x = Math.random() * WIDTH;
      this.y = randomY ? Math.random() * HEIGHT : -4;
      this.size = 0.6 + Math.random() * 1.8;
      this.speed = 18 + Math.random() * 52;
      this.alpha = 0.25 + Math.random() * 0.65;
    }

    update(dt) {
      this.y += this.speed * dt;
      if (this.y > HEIGHT + 4) {
        this.reset(false);
      }
    }

    draw(ctx) {
      ctx.fillStyle = "rgba(215, 232, 255, " + this.alpha.toFixed(2) + ")";
      ctx.fillRect(this.x, this.y, this.size, this.size);
    }
  }

  class Player {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = WIDTH / 2;
      this.y = HEIGHT / 2;
      this.vx = 0;
      this.vy = 0;
      this.angle = -Math.PI / 2;
      this.radius = PLAYER.radius;
      this.shield = PLAYER.maxShield;
      this.fireTimer = 0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashDirX = 0;
      this.dashDirY = -1;
      this.invulnTimer = 0;
    }

    tryDash(dx, dy) {
      if (this.dashCooldown > 0 || this.dashTimer > 0) return false;
      const len = Math.hypot(dx, dy);
      if (len > 0) {
        this.dashDirX = dx / len;
        this.dashDirY = dy / len;
      } else {
        this.dashDirX = Math.cos(this.angle);
        this.dashDirY = Math.sin(this.angle);
      }
      this.dashTimer = PLAYER.dashDuration;
      this.dashCooldown = PLAYER.dashCooldown;
      this.invulnTimer = Math.max(this.invulnTimer, PLAYER.dashDuration + 0.08);
      return true;
    }

    update(dt, inputX, inputY, aimX, aimY) {
      this.angle = Math.atan2(aimY - this.y, aimX - this.x);
      this.fireTimer = Math.max(0, this.fireTimer - dt);
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);

      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.vx = this.dashDirX * PLAYER.dashSpeed;
        this.vy = this.dashDirY * PLAYER.dashSpeed;
      } else {
        const len = Math.hypot(inputX, inputY);
        const nx = len > 0 ? inputX / len : 0;
        const ny = len > 0 ? inputY / len : 0;
        this.vx = nx * PLAYER.speed;
        this.vy = ny * PLAYER.speed;
      }

      this.x = Math.max(this.radius, Math.min(WIDTH - this.radius, this.x + this.vx * dt));
      this.y = Math.max(this.radius, Math.min(HEIGHT - this.radius, this.y + this.vy * dt));
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      // Engine glow
      ctx.fillStyle = this.dashTimer > 0 ? "#ffffff" : "rgba(56, 249, 215, 0.7)";
      ctx.beginPath();
      ctx.moveTo(-14, -5);
      ctx.lineTo(-24 - Math.random() * 8, 0);
      ctx.lineTo(-14, 5);
      ctx.closePath();
      ctx.fill();

      // Hull
      ctx.fillStyle = COLORS.player;
      ctx.strokeStyle = COLORS.playerCore;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(-13, -12);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-13, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cockpit core
      ctx.fillStyle = COLORS.playerCore;
      ctx.beginPath();
      ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Bullet {
    constructor(x, y, angle) {
      const speed = 640;
      this.x = x;
      this.y = y;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.radius = 4;
      this.life = 1.6;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      return (
        this.life > 0 &&
        this.x >= -20 &&
        this.x <= WIDTH + 20 &&
        this.y >= -20 &&
        this.y <= HEIGHT + 20
      );
    }

    draw(ctx) {
      ctx.save();
      ctx.fillStyle = COLORS.bullet;
      ctx.shadowColor = COLORS.bullet;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Enemy {
    constructor(type, x, y, wave) {
      this.type = type;
      this.x = x;
      this.y = y;
      this.angle = 0;
      const scale = 1 + (wave - 1) * 0.08;

      if (type === "fast") {
        this.radius = 12;
        this.speed = 165 * Math.min(scale, 1.8);
        this.hp = 1;
        this.score = 150;
        this.damage = 16;
        this.color = COLORS.enemyFast;
      } else if (type === "heavy") {
        this.radius = 22;
        this.speed = 72 * Math.min(scale, 1.5);
        this.hp = 3 + Math.floor(wave / 4);
        this.score = 300;
        this.damage = 28;
        this.color = COLORS.enemyHeavy;
      } else {
        this.radius = 15;
        this.speed = 108 * Math.min(scale, 1.7);
        this.hp = 1 + Math.floor(wave / 6);
        this.score = 100;
        this.damage = 20;
        this.color = COLORS.enemyBasic;
      }
      this.hitFlash = 0;
    }

    update(dt, targetX, targetY) {
      const dx = targetX - this.x;
      const dy = targetY - this.y;
      const dist = Math.hypot(dx, dy) || 1;
      this.angle = Math.atan2(dy, dx);
      this.x += (dx / dist) * this.speed * dt;
      this.y += (dy / dist) * this.speed * dt;
      this.hitFlash = Math.max(0, this.hitFlash - dt);
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      const fill = this.hitFlash > 0 ? "#ffffff" : this.color;
      ctx.fillStyle = fill;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1.5;

      if (this.type === "fast") {
        ctx.beginPath();
        ctx.moveTo(this.radius + 4, 0);
        ctx.lineTo(-this.radius, -this.radius * 0.75);
        ctx.lineTo(-this.radius * 0.4, 0);
        ctx.lineTo(-this.radius, this.radius * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (this.type === "heavy") {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = Math.cos(a) * this.radius;
          const py = Math.sin(a) * this.radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(this.radius, 0);
        ctx.lineTo(0, -this.radius);
        ctx.lineTo(-this.radius, 0);
        ctx.lineTo(0, this.radius);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  class Shard {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.radius = 7;
      this.life = 9;
      this.pulse = Math.random() * Math.PI * 2;
    }

    update(dt, playerX, playerY) {
      this.life -= dt;
      this.pulse += dt * 5;
      const dx = playerX - this.x;
      const dy = playerY - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 130 && dist > 1) {
        const pull = (1 - dist / 130) * 320;
        this.x += (dx / dist) * pull * dt;
        this.y += (dy / dist) * pull * dt;
      }
      return this.life > 0;
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.pulse * 0.6);
      const scale = 0.85 + Math.sin(this.pulse) * 0.18;
      ctx.scale(scale, scale);
      ctx.fillStyle = COLORS.shard;
      ctx.shadowColor = COLORS.shard;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, -this.radius);
      ctx.lineTo(this.radius * 0.75, 0);
      ctx.lineTo(0, this.radius);
      ctx.lineTo(-this.radius * 0.75, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  class Particle {
    constructor(x, y, color, speedMin, speedMax) {
      const a = Math.random() * Math.PI * 2;
      const s = speedMin + Math.random() * (speedMax - speedMin);
      this.x = x;
      this.y = y;
      this.vx = Math.cos(a) * s;
      this.vy = Math.sin(a) * s;
      this.color = color;
      this.life = 0.25 + Math.random() * 0.35;
      this.maxLife = this.life;
      this.size = 2 + Math.random() * 3;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= 0.94;
      this.vy *= 0.94;
      this.life -= dt;
      return this.life > 0;
    }

    draw(ctx) {
      const alpha = Math.max(0, this.life / this.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.color;
      ctx.fillRect(this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
      ctx.globalAlpha = 1;
    }
  }

  window.Starforge.Entities = {
    Star,
    Player,
    Bullet,
    Enemy,
    Shard,
    Particle,
  };
})();
