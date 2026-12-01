class GameWorld {
  constructor() {
    this.zone = 'canopy'; // 'canopy' | 'cave'
    this.canopySize = { w: 2200, h: 1600 };
    this.caveSize = { w: 1200, h: 900 };

    // Key landmarks
    this.caveEntrance = { x: 380, y: 1120, r: 54 };
    this.caveExit = { x: 600, y: 790, r: 50 };
    this.puzzleAltar = { x: 600, y: 310, r: 58 };
    this.monsterThrone = { x: 1620, y: 390 };

    this.trees = [];
    this.lanterns = [];
    this.shadowSpires = [];
    this.caveCrystals = [];
    this.cavePillars = [];

    this._generateCanopy();
    this._generateCave();
  }

  get currentBounds() {
    return this.zone === 'canopy' ? this.canopySize : this.caveSize;
  }

  _generateCanopy() {
    this.trees = [];
    // Deterministic pseudo-random placement for crisp, collision-safe canopy
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 68; i++) {
      const x = 120 + rand() * (this.canopySize.w - 240);
      const y = 120 + rand() * (this.canopySize.h - 240);
      // Keep clear of spawn, cave entrance, and monster throne
      if (Math.hypot(x - 1100, y - 1250) < 170) continue;
      if (Math.hypot(x - this.caveEntrance.x, y - this.caveEntrance.y) < 170) continue;
      if (Math.hypot(x - this.monsterThrone.x, y - this.monsterThrone.y) < 280) continue;

      this.trees.push({
        x,
        y,
        r: 26 + rand() * 18,
        canopyR: 54 + rand() * 28,
      });
    }

    this.lanterns = [
      { x: 1100, y: 1250 },
      { x: 760, y: 1180 },
      { x: 460, y: 1120 },
      { x: 1220, y: 880 },
      { x: 1420, y: 650 },
    ];

    // Shadow spires that emerge as the Monster's Kingdom spreads
    this.shadowSpires = [];
    for (let i = 0; i < 28; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 160 + rand() * 1350;
      const x = Math.max(80, Math.min(this.canopySize.w - 80, this.monsterThrone.x + Math.cos(angle) * dist * 0.95));
      const y = Math.max(80, Math.min(this.canopySize.h - 80, this.monsterThrone.y + Math.sin(angle) * dist * 0.75));
      this.shadowSpires.push({
        x,
        y,
        threshold: Math.min(0.95, dist / 1500),
        height: 28 + rand() * 34,
      });
    }
  }

  _generateCave() {
    this.caveCrystals = [
      { x: 240, y: 220, color: '#38bdf8' },
      { x: 960, y: 220, color: '#38bdf8' },
      { x: 220, y: 660, color: '#a855f7' },
      { x: 980, y: 660, color: '#a855f7' },
      { x: 470, y: 310, color: '#facc15' },
      { x: 730, y: 310, color: '#facc15' },
    ];

    this.cavePillars = [
      { x: 360, y: 450, r: 30 },
      { x: 840, y: 450, r: 30 },
      { x: 360, y: 630, r: 30 },
      { x: 840, y: 630, r: 30 },
    ];
  }

  isCorruptedAt(x, y, corruptionRatio) {
    if (this.zone !== 'canopy') return false;
    const dist = Math.hypot(x - this.monsterThrone.x, y - this.monsterThrone.y);
    const maxRadius = 2100 * corruptionRatio + 180;
    return dist < maxRadius;
  }

  resolveObstacles(entity) {
    const b = this.currentBounds;
    entity.x = Math.max(entity.r + 24, Math.min(b.w - entity.r - 24, entity.x));
    entity.y = Math.max(entity.r + 24, Math.min(b.h - entity.r - 24, entity.y));

    const obstacles = this.zone === 'canopy' ? this.trees : this.cavePillars;
    for (const obs of obstacles) {
      const dx = entity.x - obs.x;
      const dy = entity.y - obs.y;
      const dist = Math.hypot(dx, dy);
      const minD = entity.r + obs.r;
      if (dist < minD && dist > 0.001) {
        const push = minD - dist;
        entity.x += (dx / dist) * push;
        entity.y += (dy / dist) * push;
      }
    }
  }

  renderBackground(ctx, cam, corruptionRatio, time, puzzleSolved) {
    const b = this.currentBounds;
    if (this.zone === 'canopy') {
      // Base forest floor
      ctx.fillStyle = '#15251a';
      ctx.fillRect(0, 0, b.w, b.h);

      // Subtle grass patches
      ctx.fillStyle = '#1c3323';
      for (let gx = 80; gx < b.w; gx += 160) {
        for (let gy = 80; gy < b.h; gy += 160) {
          ctx.beginPath();
          ctx.arc(gx, gy, 44, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Spreading Monster's Shadow Kingdom!
      const kingdomRadius = 2100 * corruptionRatio + 190;
      const grad = ctx.createRadialGradient(
        this.monsterThrone.x,
        this.monsterThrone.y,
        60,
        this.monsterThrone.x,
        this.monsterThrone.y,
        kingdomRadius
      );
      grad.addColorStop(0, 'rgba(28, 8, 42, 0.96)');
      grad.addColorStop(0.65, 'rgba(42, 10, 58, 0.78)');
      grad.addColorStop(0.92, 'rgba(88, 28, 135, 0.35)');
      grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.monsterThrone.x, this.monsterThrone.y, kingdomRadius, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing corruption veins inside monster kingdom
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.22)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.sin(time * 0.4 + i) * 0.04;
        ctx.beginPath();
        ctx.moveTo(this.monsterThrone.x, this.monsterThrone.y);
        ctx.lineTo(
          this.monsterThrone.x + Math.cos(ang) * kingdomRadius * 0.82,
          this.monsterThrone.y + Math.sin(ang) * kingdomRadius * 0.82
        );
        ctx.stroke();
      }

      // Path from spawn to Cave Entrance
      ctx.strokeStyle = 'rgba(214, 185, 130, 0.16)';
      ctx.lineWidth = 42;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(1100, 1250);
      ctx.quadraticCurveTo(750, 1210, this.caveEntrance.x, this.caveEntrance.y);
      ctx.stroke();

      // Cave Entrance Portal
      const ce = this.caveEntrance;
      ctx.save();
      ctx.fillStyle = '#090710';
      ctx.strokeStyle = puzzleSolved ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ce.x, ce.y, ce.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = puzzleSolved ? '#fde047' : '#bae6fd';
      ctx.font = 'bold 12px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText('MAGICAL CAVE', ce.x, ce.y - ce.r - 12);
      ctx.restore();

      // Sun Lanterns
      for (const l of this.lanterns) {
        ctx.fillStyle = '#5c4b37';
        ctx.beginPath();
        ctx.arc(l.x, l.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(l.x, l.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Emerged Shadow Spires
      for (const s of this.shadowSpires) {
        if (corruptionRatio >= s.threshold) {
          ctx.fillStyle = '#1e0933';
          ctx.strokeStyle = '#9333ea';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y - s.height);
          ctx.lineTo(s.x - 13, s.y + 8);
          ctx.lineTo(s.x + 13, s.y + 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    } else {
      // Magical Cave Sanctum
      ctx.fillStyle = '#100d1c';
      ctx.fillRect(0, 0, b.w, b.h);

      // Stone floor tiles
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.08)';
      ctx.lineWidth = 2;
      for (let x = 0; x < b.w; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, b.h);
        ctx.stroke();
      }
      for (let y = 0; y < b.h; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(b.w, y);
        ctx.stroke();
      }

      // Cave Walls border
      ctx.strokeStyle = '#3b2d59';
      ctx.lineWidth = 24;
      ctx.strokeRect(12, 12, b.w - 24, b.h - 24);

      // Cave Pillars
      for (const p of this.cavePillars) {
        ctx.fillStyle = '#251c38';
        ctx.strokeStyle = '#6d4c9c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Glowing Cave Crystals
      for (const c of this.caveCrystals) {
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y - 18);
        ctx.lineTo(c.x + 10, c.y);
        ctx.lineTo(c.x, c.y + 14);
        ctx.lineTo(c.x - 10, c.y);
        ctx.closePath();
        ctx.fill();
      }

      // Ancient Solar Altar
      const alt = this.puzzleAltar;
      ctx.save();
      ctx.fillStyle = puzzleSolved ? '#422c0c' : '#241838';
      ctx.strokeStyle = puzzleSolved ? '#fde047' : '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(alt.x, alt.y, alt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = puzzleSolved ? '#fef08a' : '#fbbf24';
      ctx.font = 'bold 13px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        puzzleSolved ? 'SOLAR POWERS AWAKENED' : 'SOLAR CONDUIT ALTAR [E]',
        alt.x,
        alt.y - alt.r - 14
      );
      ctx.restore();

      // Cave Exit Portal
      const ex = this.caveExit;
      ctx.save();
      ctx.fillStyle = '#0f291e';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bbf7d0';
      ctx.font = 'bold 12px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT TO CANOPY [E]', ex.x, ex.y + ex.r + 18);
      ctx.restore();
    }
  }

  renderForegroundTrees(ctx, corruptionRatio) {
    if (this.zone !== 'canopy') return;
    for (const t of this.trees) {
      const corrupted = this.isCorruptedAt(t.x, t.y, corruptionRatio);
      // Trunk
      ctx.fillStyle = corrupted ? '#1f1028' : '#3e2723';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();

      // Canopy foliage
      ctx.fillStyle = corrupted ? 'rgba(58, 16, 79, 0.88)' : 'rgba(26, 71, 42, 0.88)';
      ctx.beginPath();
      ctx.arc(t.x, t.y - 10, t.canopyR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = corrupted ? 'rgba(147, 51, 234, 0.35)' : 'rgba(74, 222, 128, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
