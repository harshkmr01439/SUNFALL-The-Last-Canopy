class SolarPuzzle {
  constructor(sound, onSolved, level = 1) {
    this.sound = sound;
    this.onSolved = onSolved;
    this.level = level;
    this.solved = false;
    this.isOpen = false;
    this.grid = [];
    this.size = 5;
    this.seals = [];
    this.corePos = [2, 2];

    this.modal = document.getElementById('puzzle-modal');
    this.gridEl = document.getElementById('puzzle-grid');
    this.sealsCountEl = document.getElementById('seals-count');
    this.titleEl = this.modal.querySelector('.puzzle-title');
    this.descEl = this.modal.querySelector('.puzzle-desc');

    // Avoid duplicate listeners if re-instantiated across levels
    const closeBtn = document.getElementById('close-puzzle-btn');
    const resetBtn = document.getElementById('reset-puzzle-btn');
    closeBtn.onclick = () => this.close();
    resetBtn.onclick = () => this.reset();

    this.initGrid();
  }

  initGrid() {
    if (this.level === 1) {
      this._initLevel1Grid();
    } else if (this.level === 2) {
      this._initProceduralGrid(5, 0);
    } else if (this.level === 3) {
      this._initProceduralGrid(6, 4);
    } else {
      this._initProceduralGrid(7, Math.min(8, 4 + this.level));
    }
  }

  _initLevel1Grid() {
    this.size = 5;
    this.corePos = [2, 2];
    const layout = [
      [
        { dirs: ['E', 'S'], fixed: false },
        { dirs: ['E', 'W'], fixed: false },
        { dirs: ['S'], fixed: true, type: 'seal', label: 'BEAM' },
        { dirs: ['E', 'W'], fixed: false },
        { dirs: ['W', 'S'], fixed: false },
      ],
      [
        { dirs: ['N', 'S'], fixed: false },
        { dirs: ['N', 'E'], fixed: false },
        { dirs: ['N', 'S'], fixed: false },
        { dirs: ['N', 'W'], fixed: false },
        { dirs: ['N', 'S'], fixed: false },
      ],
      [
        { dirs: ['S', 'E'], fixed: false },
        { dirs: ['E', 'W'], fixed: false },
        { dirs: ['N', 'E', 'S', 'W'], fixed: true, type: 'core', label: 'SUN' },
        { dirs: ['E', 'W'], fixed: false },
        { dirs: ['S', 'W'], fixed: false },
      ],
      [
        { dirs: ['N', 'S'], fixed: false },
        { dirs: ['N', 'E'], fixed: false },
        { dirs: ['N', 'E', 'W'], fixed: false },
        { dirs: ['N', 'W'], fixed: false },
        { dirs: ['N', 'S'], fixed: false },
      ],
      [
        { dirs: ['N'], fixed: true, type: 'seal', label: 'POWER' },
        { dirs: ['E', 'W'], fixed: false },
        { dirs: ['N', 'E', 'W'], fixed: false },
        { dirs: ['E', 'W'], fixed: false },
        { dirs: ['N'], fixed: true, type: 'seal', label: 'NOVA' },
      ],
    ];

    this.grid = layout.map((row, r) =>
      row.map((cell, c) => ({
        r,
        c,
        baseDirs: cell.dirs,
        fixed: cell.fixed,
        type: cell.type || 'pipe',
        label: cell.label || '',
        rot: cell.fixed ? 0 : Math.floor(Math.random() * 3) + 1,
        powered: false,
      }))
    );

    this.seals = [this.grid[0][2], this.grid[4][0], this.grid[4][4]];
    if (this._evaluatePower() === this.seals.length) {
      this.grid[1][2].rot = (this.grid[1][2].rot + 1) % 4;
      this._evaluatePower();
    }
  }

  _initProceduralGrid(size, blockerCount) {
    this.size = size;
    const cr = Math.floor(size / 2);
    const cc = Math.floor(size / 2);
    this.corePos = [cr, cc];

    const corners = [
      { r: 0, c: 0, label: 'SUN' },
      { r: 0, c: size - 1, label: 'BEAM' },
      { r: size - 1, c: 0, label: 'NOVA' },
      { r: size - 1, c: size - 1, label: 'FURY' },
    ];

    const isReserved = (r, c) =>
      (r === cr && c === cc) || corners.some((k) => k.r === r && k.c === c);

    // Place Shadow Blockers safely (ensuring all 4 corners remain reachable from core)
    const blockers = new Set();
    let attempts = 0;
    while (blockers.size < blockerCount && attempts < 80) {
      attempts++;
      const r = Math.floor(Math.random() * size);
      const c = Math.floor(Math.random() * size);
      const key = `${r},${c}`;
      if (isReserved(r, c) || blockers.has(key)) continue;
      blockers.add(key);
      // Verify BFS from core still reaches all 4 corners
      if (!this._allReachable(size, cr, cc, corners, blockers)) {
        blockers.delete(key);
      }
    }

    // Carve randomized winding paths from Core to each Corner Seal
    const dirSets = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => new Set())
    );

    const deltas = [
      ['N', -1, 0, 'S'],
      ['E', 0, 1, 'W'],
      ['S', 1, 0, 'N'],
      ['W', 0, -1, 'E'],
    ];

    for (const target of corners) {
      const path = this._findRandomizedPath(size, cr, cc, target.r, target.c, blockers);
      for (let i = 0; i < path.length - 1; i++) {
        const [r1, c1] = path[i];
        const [r2, c2] = path[i + 1];
        for (const [dName, dr, dc, opp] of deltas) {
          if (r1 + dr === r2 && c1 + dc === c2) {
            dirSets[r1][c1].add(dName);
            dirSets[r2][c2].add(opp);
            break;
          }
        }
      }
    }

    const fallbackShapes = [
      ['N', 'S'],
      ['E', 'W'],
      ['N', 'E'],
      ['S', 'W'],
      ['N', 'E', 'S'],
    ];

    this.grid = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => {
        const key = `${r},${c}`;
        if (blockers.has(key)) {
          return {
            r,
            c,
            baseDirs: [],
            fixed: true,
            type: 'blocker',
            label: 'DARK',
            rot: 0,
            powered: false,
          };
        }
        if (r === cr && c === cc) {
          return {
            r,
            c,
            baseDirs: ['N', 'E', 'S', 'W'],
            fixed: true,
            type: 'core',
            label: 'SUN',
            rot: 0,
            powered: false,
          };
        }
        const corner = corners.find((k) => k.r === r && k.c === c);
        if (corner) {
          return {
            r,
            c,
            baseDirs: Array.from(dirSets[r][c]),
            fixed: true,
            type: 'seal',
            label: corner.label,
            rot: 0,
            powered: false,
          };
        }

        let dirs = Array.from(dirSets[r][c]);
        if (dirs.length === 0) {
          dirs = fallbackShapes[(r * size + c) % fallbackShapes.length];
        }
        return {
          r,
          c,
          baseDirs: dirs,
          fixed: false,
          type: 'pipe',
          label: '',
          rot: Math.floor(Math.random() * 3) + 1,
          powered: false,
        };
      })
    );

    this.seals = corners.map((k) => this.grid[k.r][k.c]);
    if (this._evaluatePower() === this.seals.length) {
      // Rotate one rotatable pipe adjacent to core so puzzle isn't pre-solved
      for (const [, dr, dc] of deltas) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !this.grid[nr][nc].fixed) {
          this.grid[nr][nc].rot = (this.grid[nr][nc].rot + 1) % 4;
          break;
        }
      }
      this._evaluatePower();
    }
  }

  _allReachable(size, sr, sc, targets, blockers) {
    const visited = new Set([`${sr},${sc}`]);
    const q = [[sr, sc]];
    while (q.length) {
      const [r, c] = q.shift();
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = r + dr;
        const nc = c + dc;
        const k = `${nr},${nc}`;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !blockers.has(k) && !visited.has(k)) {
          visited.add(k);
          q.push([nr, nc]);
        }
      }
    }
    return targets.every((t) => visited.has(`${t.r},${t.c}`));
  }

  _findRandomizedPath(size, sr, sc, tr, tc, blockers) {
    const visited = new Set([`${sr},${sc}`]);
    const parent = new Map();
    const q = [[sr, sc]];
    while (q.length) {
      const [r, c] = q.shift();
      if (r === tr && c === tc) break;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]].sort(() => Math.random() - 0.5);
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        const k = `${nr},${nc}`;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !blockers.has(k) && !visited.has(k)) {
          visited.add(k);
          parent.set(k, [r, c]);
          q.push([nr, nc]);
        }
      }
    }
    const path = [];
    let cur = [tr, tc];
    while (cur) {
      path.unshift(cur);
      cur = parent.get(`${cur[0]},${cur[1]}`);
    }
    return path;
  }

  reset() {
    if (this.solved) return;
    this.initGrid();
    this.sound.playPuzzleRotate();
    this.render();
  }

  open() {
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    if (this.titleEl) {
      this.titleEl.textContent = `SOLAR CONDUIT ALTAR — LEVEL ${this.level}`;
    }
    if (this.descEl) {
      this.descEl.innerHTML = `Rotate the stone conduits to channel golden light from the <strong>Sun Core</strong> to all <strong>${this.seals.length} Power Seals</strong> (${this.size}×${this.size} Grid).`;
    }
    this._evaluatePower();
    this.render();
  }

  close() {
    this.isOpen = false;
    this.modal.classList.add('hidden');
  }

  _rotateDir(dir, times) {
    const order = ['N', 'E', 'S', 'W'];
    const idx = order.indexOf(dir);
    return order[(idx + times) % 4];
  }

  _opposite(dir) {
    return { N: 'S', S: 'N', E: 'W', W: 'E' }[dir];
  }

  getDirs(cell) {
    return cell.baseDirs.map((d) => this._rotateDir(d, cell.rot));
  }

  _evaluatePower() {
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        this.grid[r][c].powered = false;
      }
    }

    const [cr, cc] = this.corePos;
    const queue = [[cr, cc]];
    this.grid[cr][cc].powered = true;

    const deltas = {
      N: [-1, 0],
      E: [0, 1],
      S: [1, 0],
      W: [0, -1],
    };

    while (queue.length > 0) {
      const [r, c] = queue.shift();
      const cell = this.grid[r][c];
      const dirs = this.getDirs(cell);

      for (const d of dirs) {
        const [dr, dc] = deltas[d];
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= this.size || nc < 0 || nc >= this.size) continue;
        const next = this.grid[nr][nc];
        if (next.powered || next.type === 'blocker') continue;
        const nextDirs = this.getDirs(next);
        if (nextDirs.includes(this._opposite(d))) {
          next.powered = true;
          queue.push([nr, nc]);
        }
      }
    }

    const litCount = this.seals.filter((s) => s.powered).length;
    this.sealsCountEl.textContent = `${litCount} / ${this.seals.length}`;
    return litCount;
  }

  rotateTile(r, c) {
    if (this.solved) return;
    const cell = this.grid[r][c];
    if (cell.fixed) return;

    const prevLit = this._evaluatePower();
    cell.rot = (cell.rot + 1) % 4;
    const newLit = this._evaluatePower();

    this.sound.playPuzzleRotate();
    if (newLit > prevLit) {
      this.sound.playPuzzleSeal();
    }

    this.render();

    if (newLit === this.seals.length && !this.solved) {
      this.solved = true;
      this.sound.playPowerAwaken();
      setTimeout(() => {
        this.close();
        this.onSolved();
      }, 650);
    }
  }

  _buildTileSVG(cell) {
    if (cell.type === 'blocker') {
      return `
        <svg viewBox="0 0 100 100">
          <polygon points="50,12 85,35 78,82 22,82 15,35" fill="#1a0b2e" stroke="#6b21a8" stroke-width="4"/>
          <text x="50" y="56" text-anchor="middle" fill="#a855f7" font-size="14" font-weight="900">✕</text>
        </svg>
      `;
    }

    const stroke = cell.powered ? '#fde047' : '#6b5e85';
    const glow = cell.powered ? 'drop-shadow(0 0 6px #facc15)' : 'none';
    const lines = cell.baseDirs
      .map((d) => {
        if (d === 'N') return `<line x1="50" y1="50" x2="50" y2="0" stroke="${stroke}" stroke-width="11" stroke-linecap="round"/>`;
        if (d === 'S') return `<line x1="50" y1="50" x2="50" y2="100" stroke="${stroke}" stroke-width="11" stroke-linecap="round"/>`;
        if (d === 'E') return `<line x1="50" y1="50" x2="100" y2="50" stroke="${stroke}" stroke-width="11" stroke-linecap="round"/>`;
        if (d === 'W') return `<line x1="50" y1="50" x2="0" y2="50" stroke="${stroke}" stroke-width="11" stroke-linecap="round"/>`;
        return '';
      })
      .join('');

    let centerMarkup = `<circle cx="50" cy="50" r="9" fill="${stroke}" />`;
    if (cell.type === 'core') {
      centerMarkup = `
        <circle cx="50" cy="50" r="24" fill="#f59e0b" stroke="#fef08a" stroke-width="4" />
        <text x="50" y="54" text-anchor="middle" fill="#1b0d02" font-size="13" font-weight="900">SUN</text>
      `;
    } else if (cell.type === 'seal') {
      const fill = cell.powered ? '#facc15' : '#3b2459';
      const txtFill = cell.powered ? '#1b0d02' : '#e9d5ff';
      centerMarkup = `
        <polygon points="50,18 80,50 50,82 20,50" fill="${fill}" stroke="#d8b4fe" stroke-width="3"/>
        <text x="50" y="54" text-anchor="middle" fill="${txtFill}" font-size="10" font-weight="800">${cell.label}</text>
      `;
    }

    return `
      <svg viewBox="0 0 100 100" style="transform: rotate(${cell.rot * 90}deg); filter: ${glow};">
        ${lines}
        ${centerMarkup}
      </svg>
    `;
  }

  render() {
    this.gridEl.style.gridTemplateColumns = `repeat(${this.size}, 1fr)`;
    this.gridEl.innerHTML = '';
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const cell = this.grid[r][c];
        const btn = document.createElement('button');
        btn.className = 'puzzle-tile';
        if (cell.powered) btn.classList.add('powered');
        if (cell.fixed) btn.classList.add('fixed');
        if (cell.type === 'seal') btn.classList.add('seal-node');
        if (cell.type === 'blocker') btn.classList.add('blocker-node');
        btn.innerHTML = this._buildTileSVG(cell);
        if (!cell.fixed) {
          btn.addEventListener('click', () => this.rotateTile(r, c));
        }
        this.gridEl.appendChild(btn);
      }
    }
  }
}
