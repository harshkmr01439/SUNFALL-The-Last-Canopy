class Hero {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.r = 16;
    this.hp = 100;
    this.maxHp = 100;
    this.speed = 255;
    this.facing = 0;

    this.powersUnlocked = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashDir = { x: 0, y: 0 };

    this.attackCooldown = 0;
    this.lanceCooldown = 0;
    this.novaCooldown = 0;
    this.invulnTimer = 0;
    this.slashAnim = 0;
    this.stepTimer = 0;
  }

  takeDamage(dmg, sound) {
    if (this.invulnTimer > 0 || this.dashTimer > 0) return false;
    this.hp = Math.max(0, this.hp - dmg);
    this.invulnTimer = 0.65;
    sound.playHeroVoice('hurt');
    return true;
  }

  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Solar aura when powers unlocked
    if (this.powersUnlocked) {
      const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 38);
      aura.addColorStop(0, 'rgba(250, 204, 21, 0.38)');
      aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shadow under hero
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cloak / Body
    ctx.fillStyle = this.powersUnlocked ? '#d97706' : '#2e6f40';
    ctx.strokeStyle = this.powersUnlocked ? '#fef08a' : '#86efac';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Visor / Facing indicator
    const vx = Math.cos(this.facing) * 10;
    const vy = Math.sin(this.facing) * 10;
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(vx, vy, 5, 0, Math.PI * 2);
    ctx.fill();

    // Slash arc animation
    if (this.slashAnim > 0) {
      ctx.strokeStyle = this.powersUnlocked ? '#fde047' : '#e2e8f0';
      ctx.lineWidth = this.powersUnlocked ? 7 : 4;
      ctx.beginPath();
      ctx.arc(0, 0, this.powersUnlocked ? 54 : 38, this.facing - 1.05, this.facing + 1.05);
      ctx.stroke();
    }

    ctx.restore();
  }
}

class SunEater {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.homeY = y;
    this.r = 46;
    this.hp = 600;
    this.maxHp = 600;
    this.attackTimer = 2.2;
    this.spawnTimer = 6.0;
    this.stunTimer = 0;
    this.hurtFlash = 0;
    this.engaged = false;
  }

  takeDamage(dmg, powersUnlocked) {
    const actual = powersUnlocked ? dmg : Math.max(2, Math.floor(dmg * 0.15));
    this.hp = Math.max(0, this.hp - actual);
    this.hurtFlash = 0.16;
    return actual;
  }

  render(ctx, time) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Writhing shadow tentacles
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + time * 0.7;
      const len = 58 + Math.sin(time * 4 + i * 1.3) * 14;
      ctx.strokeStyle = '#3b0764';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        Math.cos(ang + 0.4) * (len * 0.6),
        Math.sin(ang + 0.4) * (len * 0.6),
        Math.cos(ang) * len,
        Math.sin(ang) * len
      );
      ctx.stroke();
    }

    // Core body
    ctx.fillStyle = this.hurtFlash > 0 ? '#f43f5e' : '#0f0518';
    ctx.strokeStyle = this.stunTimer > 0 ? '#fde047' : '#a855f7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, this.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Devoured Sun Core in chest
    const sunR = 14 + Math.sin(time * 5) * 2.5;
    const sunGrad = ctx.createRadialGradient(0, 6, 2, 0, 6, sunR);
    sunGrad.addColorStop(0, '#fef08a');
    sunGrad.addColorStop(0.6, '#ea580c');
    sunGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, 6, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Crimson Eyes
    ctx.fillStyle = '#f43f5e';
    [
      [-16, -14],
      [16, -14],
      [0, -24],
    ].forEach(([ex, ey]) => {
      ctx.beginPath();
      ctx.arc(ex, ey, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }
}

class ShadowWisp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.r = 13;
    this.hp = 35;
    this.speed = 118;
    this.hurtFlash = 0;
  }

  render(ctx, time) {
    ctx.save();
    ctx.translate(this.x, this.y);
    const pulse = 1 + Math.sin(time * 7 + this.x) * 0.12;
    ctx.fillStyle = this.hurtFlash > 0 ? '#fda4af' : '#4c1d95';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, this.r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(-4, -2, 2.5, 0, Math.PI * 2);
    ctx.arc(4, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
