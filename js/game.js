const GUN_CATALOG = [
  {
    id: 'pistol',
    name: 'Warden Pistol',
    cost: 0,
    dmg: 22,
    poweredDmg: 38,
    cd: 0.3,
    speed: 32,
    pellets: 1,
    color: 0x38bdf8,
    desc: 'Balanced starter energy pistol.',
  },
  {
    id: 'smg',
    name: 'Twin Sunfire SMG',
    cost: 100,
    dmg: 18,
    poweredDmg: 30,
    cd: 0.14,
    speed: 38,
    pellets: 1,
    color: 0xf97316,
    desc: 'Ultra-fast rapid fire blaster.',
  },
  {
    id: 'shotgun',
    name: 'Eclipse Scattergun',
    cost: 200,
    dmg: 16,
    poweredDmg: 26,
    cd: 0.42,
    speed: 30,
    pellets: 3,
    color: 0xe879f9,
    desc: 'Fires a 3-bolt spread fan.',
  },
  {
    id: 'frost',
    name: 'Frostbite Plasma Rifle',
    cost: 300,
    dmg: 26,
    poweredDmg: 44,
    cd: 0.28,
    speed: 36,
    pellets: 1,
    slow: true,
    color: 0x22d3ee,
    desc: 'Chills and slows chasing monsters.',
  },
  {
    id: 'railcannon',
    name: 'Solar Railcannon',
    cost: 400,
    dmg: 58,
    poweredDmg: 95,
    cd: 0.52,
    speed: 52,
    pellets: 1,
    color: 0xfef08a,
    desc: 'High-velocity heavy sniper cannon.',
  },
  {
    id: 'phoenix',
    name: 'Phoenix Dragon Launcher',
    cost: 550,
    dmg: 48,
    poweredDmg: 82,
    cd: 0.48,
    speed: 28,
    pellets: 1,
    explosive: true,
    color: 0xfb7185,
    desc: 'Explosive fireballs hit nearby foes.',
  },
];

class SunfallGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.level = 1;
    this.sound = new SoundEngine();
    this.puzzle = new SolarPuzzle(this.sound, () => this.onPuzzleSolved(), this.level);

    // Three.js Setup
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1614);
    this.scene.fog = new THREE.FogExp2(0x0b1614, 0.016);

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.5,
      220
    );
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;

    // 3D Lighting
    this.ambientLight = new THREE.AmbientLight(0x8899aa, 0.9);
    this.sunLight = new THREE.DirectionalLight(0xfff1c2, 1.5);
    this.sunLight.position.set(25, 42, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.scene.add(this.ambientLight, this.sunLight);

    this.world = new GameWorld3D(this.scene);
    this.hero = new Hero3D(this.scene, 0, 26);
    this.ally = new Companion3D(this.scene, -3, 28);
    this.boss = new SunEater3D(
      this.scene,
      this.world.monsterThrone.x,
      this.world.monsterThrone.z
    );
    this.wavePhase = 'puzzle'; // 'puzzle' | 'pack' | 'boss'
    this.bossStepTimer = 0;
    this.allyTask = 'guard'; // 'guard' | 'hunt' | 'boss'
    this.allyHealTimer = 8.0;

    this.level = 1;
    this.coins = 0;
    this.unlockedGuns = ['pistol'];
    this.equippedGun = 'pistol';
    this._loadProgress();

    this.SUN_DURATION = this._getLevelDuration(this.level);
    this.sunRemaining = this.SUN_DURATION;
    this.state = 'title';
    this.time = 0;
    this.shake = 0;

    this.hero.setGunVisual(this.currentGun.color);

    // Interactive Guided Tutorial
    this.tutorialActive = false;
    this.tutStep = 0; // 0: move, 1: attack, 2: dash, 3: done/head to cave
    this.tutMovedDist = 0;

    this.wisps = [];
    this.projectiles = [];
    this.particles = [];
    this.novas = [];

    this.keys = {};
    this.mouse = { x: 0, y: 0, lastMoved: 0 };
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.moveTarget = null;
    this.moveMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.7, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
    );
    this.moveMarker.rotation.x = -Math.PI / 2;
    this.moveMarker.position.y = 0.08;
    this.moveMarker.visible = false;
    this.scene.add(this.moveMarker);

    this.triggeredMilestones = new Set();
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

    this._bindEvents();
    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (this.state === 'playing') this.sound.init();
      const k = e.key.toLowerCase();
      this.keys[k] = true;

      if (k === 'escape') {
        const tutModal = document.getElementById('tutorial-modal');
        const armModal = document.getElementById('armory-modal');
        const setModal = document.getElementById('settings-modal');
        if (!setModal.classList.contains('hidden')) {
          this.closeSettings();
        } else if (!armModal.classList.contains('hidden')) {
          this.closeArmory();
        } else if (!tutModal.classList.contains('hidden')) {
          tutModal.classList.add('hidden');
        } else if (this.puzzle.isOpen) {
          this.puzzle.close();
        } else if (this.state === 'playing') {
          this.pauseGame();
        } else if (this.state === 'paused') {
          this.resumeGame();
        }
        return;
      }

      if (this.state !== 'playing' || this.puzzle.isOpen) return;

      if (k === 'shift') {
        e.preventDefault();
        this.heroDash();
      } else if (k === ' ' || k === 'j') {
        e.preventDefault();
        this.heroSlash();
      } else if (k === 'f' || k === 'k') {
        this.heroLance(true);
      } else if (k === 'q') {
        this.heroNova();
      } else if (k === 'e') {
        this.handleInteract();
      } else if (k === 't') {
        this.cycleAllyTask();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.lastMoved = performance.now();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing' || this.puzzle.isOpen) return;
      this.sound.init();
      if (e.button === 0) {
        this._setMoveTargetFromMouse(e.clientX, e.clientY);
      } else if (e.button === 2) {
        this.heroSlash(true);
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.getElementById('interact-prompt').addEventListener('click', () => {
      if (this.state === 'playing' && !this.puzzle.isOpen) this.handleInteract();
    });
    document.getElementById('power-slash').addEventListener('click', () => {
      if (this.state === 'playing' && !this.puzzle.isOpen) this.heroSlash();
    });
    document.getElementById('power-lance').addEventListener('click', () => {
      if (this.state === 'playing' && !this.puzzle.isOpen) this.heroLance(true);
    });
    document.getElementById('power-nova').addEventListener('click', () => {
      if (this.state === 'playing' && !this.puzzle.isOpen) this.heroNova();
    });

    // Mobile Touch Action Buttons
    const bindMob = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.state === 'playing' && !this.puzzle.isOpen) {
          this.sound.init();
          fn();
        }
      });
    };
    bindMob('mob-shoot-btn', () => this.heroSlash(true));
    bindMob('mob-dash-btn', () => this.heroDash());
    bindMob('mob-beam-btn', () => this.heroLance(true));
    bindMob('mob-nova-btn', () => this.heroNova());

    // Title & Tutorial Buttons
    document.getElementById('start-btn').addEventListener('click', () => this.startGame(true));
    document.getElementById('open-tutorial-btn').addEventListener('click', () => {
      document.getElementById('tutorial-modal').classList.remove('hidden');
    });
    document.getElementById('close-tutorial-btn').addEventListener('click', () => {
      document.getElementById('tutorial-modal').classList.add('hidden');
    });
    document.getElementById('tut-start-btn').addEventListener('click', () => {
      document.getElementById('tutorial-modal').classList.add('hidden');
      this.startGame(true);
    });
    document.getElementById('skip-tut-btn').addEventListener('click', () => this.endTutorial());

    document.getElementById('ally-task-btn').addEventListener('click', () => this.cycleAllyTask());
    document.getElementById('open-armory-title-btn').addEventListener('click', () => this.openArmory());
    document.getElementById('open-armory-end-btn').addEventListener('click', () => this.openArmory());
    document.getElementById('armory-hud-btn').addEventListener('click', () => this.openArmory());
    document.getElementById('close-armory-btn').addEventListener('click', () => this.closeArmory());

    document.getElementById('open-settings-title-btn').addEventListener('click', () => this.openSettings());
    document.getElementById('settings-hud-btn').addEventListener('click', () => this.openSettings());
    document.getElementById('close-settings-btn').addEventListener('click', () => this.closeSettings());
    document.getElementById('toggle-music-btn').addEventListener('click', () => {
      this.sound.init();
      this.sound.toggleMusic();
      this._syncSettingsUI();
    });
    document.getElementById('toggle-sfx-btn').addEventListener('click', () => {
      this.sound.init();
      this.sound.toggleSfx();
      this._syncSettingsUI();
    });
    this._syncSettingsUI();

    document.getElementById('next-level-btn').addEventListener('click', () => this.startNextLevel());
    document.getElementById('restart-btn').addEventListener('click', () => this.restartGame(this.level));
    document.getElementById('resume-btn').addEventListener('click', () => this.resumeGame());
    document.getElementById('pause-btn').addEventListener('click', () => this.pauseGame());
  }

  _syncSettingsUI() {
    const mBtn = document.getElementById('toggle-music-btn');
    const sBtn = document.getElementById('toggle-sfx-btn');
    if (mBtn) {
      mBtn.textContent = this.sound.musicEnabled ? 'ON' : 'OFF';
      mBtn.classList.toggle('on', this.sound.musicEnabled);
    }
    if (sBtn) {
      sBtn.textContent = this.sound.sfxEnabled ? 'ON' : 'OFF';
      sBtn.classList.toggle('on', this.sound.sfxEnabled);
    }
  }

  openSettings() {
    if (this.state === 'playing') {
      this._wasPlayingBeforeSettings = true;
      this.state = 'paused';
    } else {
      this._wasPlayingBeforeSettings = false;
    }
    this._syncSettingsUI();
    document.getElementById('settings-modal').classList.remove('hidden');
  }

  closeSettings() {
    document.getElementById('settings-modal').classList.add('hidden');
    if (this._wasPlayingBeforeSettings) {
      this.state = 'playing';
      this._wasPlayingBeforeSettings = false;
    }
  }

  get currentGun() {
    return GUN_CATALOG.find((g) => g.id === this.equippedGun) || GUN_CATALOG[0];
  }

  _getLevelDuration(lvl) {
    return Math.max(95, 180 - (lvl - 1) * 25);
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem('sunfall_save_v1');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.coins === 'number') this.coins = data.coins;
      if (Array.isArray(data.unlockedGuns)) this.unlockedGuns = data.unlockedGuns;
      if (typeof data.equippedGun === 'string') this.equippedGun = data.equippedGun;
    } catch (_) {}
  }

  _saveProgress() {
    try {
      localStorage.setItem(
        'sunfall_save_v1',
        JSON.stringify({
          coins: this.coins,
          unlockedGuns: this.unlockedGuns,
          equippedGun: this.equippedGun,
        })
      );
    } catch (_) {}
  }

  addCoins(amount) {
    this.coins += amount;
    this._saveProgress();
    const badge = document.getElementById('coins-badge');
    if (badge) badge.textContent = `🪙 ${this.coins}`;
  }

  openArmory() {
    if (this.state === 'playing') {
      this._wasPlayingBeforeArmory = true;
      this.state = 'paused';
    } else {
      this._wasPlayingBeforeArmory = false;
    }
    this.renderArmory();
    document.getElementById('armory-modal').classList.remove('hidden');
  }

  closeArmory() {
    document.getElementById('armory-modal').classList.add('hidden');
    if (this._wasPlayingBeforeArmory) {
      this.state = 'playing';
      this._wasPlayingBeforeArmory = false;
    }
  }

  renderArmory() {
    document.getElementById('armory-coins-text').textContent = `🪙 ${this.coins} Coins`;
    const grid = document.getElementById('armory-grid');
    grid.innerHTML = '';

    for (const gun of GUN_CATALOG) {
      const unlocked = this.unlockedGuns.includes(gun.id);
      const equipped = this.equippedGun === gun.id;
      const card = document.createElement('div');
      card.className = `gun-card${equipped ? ' equipped' : ''}`;

      let btnHtml = '';
      if (equipped) {
        btnHtml = `<button class="gun-btn equipped-btn" disabled>✓ EQUIPPED</button>`;
      } else if (unlocked) {
        btnHtml = `<button class="gun-btn equip" data-gun="${gun.id}">EQUIP GUN</button>`;
      } else if (this.coins >= gun.cost) {
        btnHtml = `<button class="gun-btn buy" data-gun="${gun.id}">UNLOCK (🪙 ${gun.cost})</button>`;
      } else {
        btnHtml = `<button class="gun-btn locked-btn" disabled>NEED 🪙 ${gun.cost}</button>`;
      }

      card.innerHTML = `
        <div>
          <div class="gun-title">${gun.name}</div>
          <div class="gun-stats">
            ${gun.desc}<br/>
            Damage: <strong>${gun.dmg}</strong> (${gun.poweredDmg} Solar) &nbsp;|&nbsp; Shots: <strong>${gun.pellets}</strong>
          </div>
        </div>
        ${btnHtml}
      `;

      const btn = card.querySelector('button');
      if (btn && !btn.disabled) {
        btn.addEventListener('click', () => {
          if (unlocked) {
            this.equippedGun = gun.id;
            this.sound.playPuzzleSeal();
          } else if (this.coins >= gun.cost) {
            this.coins -= gun.cost;
            this.unlockedGuns.push(gun.id);
            this.equippedGun = gun.id;
            this.sound.playPowerAwaken();
          }
          this.hero.setGunVisual(this.currentGun.color);
          this._saveProgress();
          const badge = document.getElementById('coins-badge');
          if (badge) badge.textContent = `🪙 ${this.coins}`;
          this.renderArmory();
        });
      }
      grid.appendChild(card);
    }
  }

  startNextLevel() {
    this.restartGame(this.level + 1);
  }

  startGame(withTutorial = true) {
    this.sound.init();
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('level-badge').textContent = `LVL ${this.level}`;
    document.getElementById('coins-badge').textContent = `🪙 ${this.coins}`;
    this.state = 'playing';

    if (withTutorial) {
      this.tutorialActive = true;
      this.tutStep = 0;
      this.tutMovedDist = 0;
      this._updateTutorialUI();
    }

    this.sound.playHeroVoice(
      'battle',
      'सूरज डूब रहा है! मुझे जल्दी से जादुई गुफा में जाकर शक्तियाँ जगानी होंगी!'
    );
    setTimeout(() => {
      if (this.state === 'playing') {
        this.sound.playMonsterVoice(
          'सूरज अब मेरा है! इस जंगल पर अंधेरा छा जाएगा, भागो जितना भाग सकते हो!',
          1.1
        );
      }
    }, 4500);
  }

  cycleAllyTask() {
    if (!this.ally.active) return;
    const order = ['guard', 'hunt', 'boss'];
    const idx = order.indexOf(this.allyTask);
    this.allyTask = order[(idx + 1) % order.length];
    const btn = document.getElementById('ally-task-btn');
    if (this.allyTask === 'guard') {
      if (btn) btn.textContent = '💖 Lyra: Guard & Heal [T]';
      this.sound.playGirlVoice('मैं तुम्हारी रक्षा करूँगी और तुम्हें हील करती रहूँगी!');
    } else if (this.allyTask === 'hunt') {
      if (btn) btn.textContent = '⚔️ Lyra: Hunt Pack [T]';
      this.sound.playGirlVoice('मैं आगे बढ़कर इन छोटे राक्षसों का शिकार करती हूँ!');
    } else {
      if (btn) btn.textContent = '⚡ Lyra: Slow Boss [T]';
      this.sound.playGirlVoice('मैं बड़े राक्षस पर निशाना साधकर उसे धीमा करूँगी!');
    }
  }

  _updateTutorialUI() {
    const banner = document.getElementById('tutorial-banner');
    const txt = document.getElementById('tut-text');
    if (!this.tutorialActive) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    if (this.tutStep === 0) {
      txt.innerHTML = '<strong>Step 1/3:</strong> <strong>Left-Click anywhere</strong> on the ground (or use <strong>WASD</strong>) to move your 3D hero!';
    } else if (this.tutStep === 1) {
      txt.innerHTML = '<strong>Step 2/3:</strong> Press <strong>Space</strong> (or Right-Click) to fire your <strong>3D Gun</strong>!';
    } else if (this.tutStep === 2) {
      txt.innerHTML = '<strong>Step 3/3:</strong> Press <strong>Shift</strong> to Dash! (Timer starts right after)';
    }
  }

  _setMoveTargetFromMouse(clientX, clientY) {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      const b = this.world.currentBounds;
      const tx = Math.max(b.minX + 1, Math.min(b.maxX - 1, hit.x));
      const tz = Math.max(b.minZ + 1, Math.min(b.maxZ - 1, hit.z));
      this.moveTarget = { x: tx, z: tz };
      this.moveMarker.position.set(tx, 0.08, tz);
      this.moveMarker.visible = true;
    }
  }

  endTutorial() {
    this.tutorialActive = false;
    document.getElementById('tutorial-banner').classList.add('hidden');
  }

  restartGame(targetLevel = 1) {
    this.level = targetLevel;
    this.SUN_DURATION = this._getLevelDuration(this.level);
    this.world.setZone('canopy');
    this.puzzle = new SolarPuzzle(this.sound, () => this.onPuzzleSolved(), this.level);
    this.sunRemaining = this.SUN_DURATION;
    this.hero.x = 0;
    this.hero.z = 26;
    this.hero.hp = this.hero.maxHp;
    this.hero.resetVisuals();
    this.hero.setGunVisual(this.currentGun.color);

    this.boss.x = this.world.monsterThrone.x;
    this.boss.z = this.world.monsterThrone.z;
    this.boss.maxHp = 600 + (this.level - 1) * 300;
    this.boss.hp = this.boss.maxHp;
    this.boss.engaged = false;

    for (const w of this.wisps) w.destroy();
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const n of this.novas) this.scene.remove(n.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.wisps = [];
    this.projectiles = [];
    this.novas = [];
    this.particles = [];
    this.triggeredMilestones.clear();
    this.tutorialActive = false;
    this.wavePhase = 'puzzle';

    // Unlock Brave Girl Companion Lyra from Level 2 onwards!
    const allyBtn = document.getElementById('ally-task-btn');
    if (this.level >= 2) {
      this.ally.setActive(true, this.hero.x - 3, this.hero.z + 2);
      if (allyBtn) allyBtn.classList.remove('hidden');
    } else {
      this.ally.setActive(false);
      if (allyBtn) allyBtn.classList.add('hidden');
    }

    document.getElementById('end-screen').classList.add('hidden');
    document.getElementById('next-level-btn').classList.add('hidden');
    document.getElementById('boss-hud').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('level-badge').textContent = `LVL ${this.level}`;
    document.getElementById('coins-badge').textContent = `🪙 ${this.coins}`;
    ['power-lance', 'power-nova', 'mob-beam-btn', 'mob-nova-btn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.add('locked');
    });

    this.state = 'playing';
    if (this.level === 2) {
      this.sound.playGirlVoice('मैं लारा हूँ! अब हम दोनों साथ मिलकर इन राक्षसों को खत्म करेंगे!');
    } else {
      this.sound.playMonsterVoice(`लेवल ${this.level}... क्या तुम इस अंधेरे का सामना कर पाओगे?`, 1.0);
    }
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    document.getElementById('end-title').textContent = 'VIGIL PAUSED';
    document.getElementById('end-subtitle').textContent =
      'The Sun-Eater waits in the encroaching dark.';
    document.getElementById('end-stats').innerHTML = `
      Level: <strong>${this.level}</strong> &nbsp;|&nbsp;
      Sun Remaining: <strong>${Math.ceil(this.sunRemaining)}s</strong><br/>
      Coins: <strong>🪙 ${this.coins}</strong> &nbsp;|&nbsp;
      Gun: <strong>${this.currentGun.name}</strong>
    `;
    document.getElementById('resume-btn').classList.remove('hidden');
    document.getElementById('next-level-btn').classList.add('hidden');
    document.getElementById('end-screen').classList.remove('hidden');
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    document.getElementById('end-screen').classList.add('hidden');
    document.getElementById('resume-btn').classList.add('hidden');
    this.state = 'playing';
  }

  endGame(victory) {
    this.state = victory ? 'victory' : 'defeat';
    document.getElementById('resume-btn').classList.add('hidden');
    const title = document.getElementById('end-title');
    const sub = document.getElementById('end-subtitle');
    const stats = document.getElementById('end-stats');
    const nextBtn = document.getElementById('next-level-btn');

    let rewardHtml = '';
    if (victory) {
      const baseReward = 50 * this.level;
      const speedBonus = Math.floor(this.sunRemaining * 2);
      const totalEarned = baseReward + speedBonus;
      this.addCoins(totalEarned);

      title.textContent = `LEVEL ${this.level} CLEARED!`;
      sub.textContent =
        'Vaelkor shatters into fading embers! Golden dawn pours back over the Last Canopy.';
      nextBtn.textContent = `NEXT LEVEL (LVL ${this.level + 1})`;
      nextBtn.classList.remove('hidden');
      rewardHtml = `<br/>Level Reward: <strong>+🪙 ${baseReward}</strong> &nbsp;|&nbsp; Early Speed Bonus: <strong>+🪙 ${speedBonus}</strong>`;
      this.sound.playPowerAwaken();
      this.sound.playHeroVoice('battle', 'The Canopy endures! Rise again, O Sun!');
    } else {
      title.textContent = 'ETERNAL NIGHTFALL';
      sub.textContent =
        'Vaelkor devoured the final ember of the Sun. The Monster’s Shadow Kingdom claims the world.';
      nextBtn.classList.add('hidden');
      this.sound.playEclipseRoar();
      this.sound.playMonsterVoice('Light is no more. All belongs to the Maw.', 1.3);
    }

    const elapsed = Math.round(this.SUN_DURATION - this.sunRemaining);
    stats.innerHTML = `
      Level: <strong>${this.level}</strong> &nbsp;|&nbsp;
      Time Elapsed: <strong>${elapsed}s</strong> &nbsp;|&nbsp;
      Sun Left: <strong>${Math.ceil(this.sunRemaining)}s</strong>
      ${rewardHtml}<br/>
      Total Coins: <strong>🪙 ${this.coins}</strong>
    `;
    document.getElementById('end-screen').classList.remove('hidden');
  }

  onPuzzleSolved() {
    this.hero.unlockPowers();
    this.hero.hp = this.hero.maxHp;
    this.shake = 0.6;

    const earlyPuzzleBonus = this.sunRemaining / this.SUN_DURATION > 0.7 ? 20 : 0;
    this.addCoins(30 + earlyPuzzleBonus);

    ['power-slash', 'power-lance', 'power-nova', 'mob-beam-btn', 'mob-nova-btn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('locked');
    });
    document.getElementById('boss-hud').classList.remove('hidden');

    if (this.level >= 2) {
      this.wavePhase = 'pack';
      const packCount = Math.min(8, 2 + this.level);
      for (let i = 0; i < packCount; i++) {
        const ang = (i / packCount) * Math.PI * 2;
        this.wisps.push(
          new ShadowWisp3D(
            this.scene,
            this.world.caveEntrance.x + 12 + Math.cos(ang) * 8,
            this.world.caveEntrance.z + Math.sin(ang) * 8,
            { speed: 9.2, hp: 45 + this.level * 10, color: 0xe11d48, scale: 1.15 }
          )
        );
      }
      this.sound.playMonsterApproachingAlarm();
      this.sound.playHeroVoice('battle', 'सूर्य की शक्ति जाग गई! बाहर राक्षसों का झुंड है—तेज़ी से लड़ो!');
    } else {
      this.wavePhase = 'boss';
      this.sound.playHeroVoice('battle', 'सूर्य की शक्ति जाग गई! अब वैल्कोर का अंत निश्चित है!');
    }
  }

  handleInteract() {
    this.moveTarget = null;
    this.moveMarker.visible = false;
    if (this.world.zone === 'canopy') {
      const ce = this.world.caveEntrance;
      if (Math.hypot(this.hero.x - ce.x, this.hero.z - ce.z) < ce.r + 3.0) {
        this.world.setZone('cave');
        this.hero.x = this.world.caveExit.x;
        this.hero.z = this.world.caveExit.z - 5.0;
        if (this.ally.active) {
          this.ally.x = this.hero.x - 2.5;
          this.ally.z = this.hero.z + 1.5;
        }
        this.sound.playPuzzleSeal();
        document.getElementById('zone-label').textContent = 'Location: The Magical Cave';
      }
    } else {
      const alt = this.world.puzzleAltar;
      const ex = this.world.caveExit;
      if (Math.hypot(this.hero.x - alt.x, this.hero.z - alt.z) < alt.r + 3.2) {
        if (!this.puzzle.solved) {
          this.puzzle.open();
        }
      } else if (Math.hypot(this.hero.x - ex.x, this.hero.z - ex.z) < ex.r + 3.0) {
        this.world.setZone('canopy');
        this.hero.x = this.world.caveEntrance.x + 5.0;
        this.hero.z = this.world.caveEntrance.z + 2.0;
        if (this.ally.active) {
          this.ally.x = this.hero.x - 2.5;
          this.ally.z = this.hero.z + 2.0;
        }
        this.sound.playHeroDash();
        document.getElementById('zone-label').textContent = 'Location: The Last Canopy';
      }
    }
  }

  heroDash() {
    if (this.hero.dashCooldown > 0) return;
    let dx = 0;
    let dz = 0;
    if (this.keys['w'] || this.keys['arrowup']) dz -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) dz += 1;
    if (this.keys['a'] || this.keys['arrowleft']) dx -= 1;
    if (this.keys['d'] || this.keys['arrowright']) dx += 1;

    if (dx === 0 && dz === 0) {
      dx = Math.sin(this.hero.facing);
      dz = Math.cos(this.hero.facing);
    } else {
      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;
    }

    this.hero.dashDir = { x: dx, z: dz };
    this.hero.dashTimer = 0.16;
    this.hero.dashCooldown = 0.75;
    this.sound.playHeroDash();
    this.spawnParticles(this.hero.x, this.hero.z, this.hero.powersUnlocked ? 0xfde047 : 0x86efac, 10);

    if (this.tutorialActive && this.tutStep === 2) {
      this.endTutorial();
    }
  }

  heroSlash(autoAim = true) {
    if (this.hero.attackCooldown > 0) return;
    const gun = this.currentGun;
    const powered = this.hero.powersUnlocked;
    this.hero.attackCooldown = powered ? gun.cd * 0.8 : gun.cd;
    this.hero.slashAnim = 0.18;
    this.sound.playGunshot(gun.id, powered);

    if (this.tutorialActive && this.tutStep === 1) {
      this.tutStep = 2;
      this._updateTutorialUI();
    }

    let ang = this.hero.facing;
    if (autoAim && this.world.zone === 'canopy') {
      let bestDist = Infinity;
      let target = null;
      for (const w of this.wisps) {
        const d = Math.hypot(w.x - this.hero.x, w.z - this.hero.z);
        if (d < bestDist && d < 30) {
          bestDist = d;
          target = w;
        }
      }
      const dBoss = Math.hypot(this.boss.x - this.hero.x, this.boss.z - this.hero.z);
      if (dBoss < bestDist && dBoss < 40) target = this.boss;
      if (target) {
        ang = Math.atan2(target.x - this.hero.x, target.z - this.hero.z);
        this.hero.facing = ang;
      }
    }

    const dmg = powered ? gun.poweredDmg : gun.dmg;
    const spd = gun.speed;
    const col = powered ? 0xfde047 : gun.color;
    for (let i = 0; i < gun.pellets; i++) {
      const spread = (i - (gun.pellets - 1) / 2) * 0.18;
      const shotAng = ang + spread;
      this._spawnProjectile(
        true,
        this.hero.x + Math.sin(shotAng) * 1.2,
        this.hero.z + Math.cos(shotAng) * 1.2,
        Math.sin(shotAng) * spd,
        Math.cos(shotAng) * spd,
        dmg,
        col,
        { slow: !!gun.slow, explosive: !!gun.explosive }
      );
    }
  }

  heroLance(autoAim = false) {
    if (!this.hero.powersUnlocked || this.hero.lanceCooldown > 0) return;
    this.hero.lanceCooldown = 0.55;
    this.sound.playSunbeam();

    let ang = this.hero.facing;
    if (autoAim && this.world.zone === 'canopy') {
      let bestDist = Infinity;
      let target = null;
      for (const w of this.wisps) {
        const d = Math.hypot(w.x - this.hero.x, w.z - this.hero.z);
        if (d < bestDist && d < 36) {
          bestDist = d;
          target = w;
        }
      }
      const dBoss = Math.hypot(this.boss.x - this.hero.x, this.boss.z - this.hero.z);
      if (dBoss < bestDist && dBoss < 48) target = this.boss;
      if (target) {
        ang = Math.atan2(target.x - this.hero.x, target.z - this.hero.z);
        this.hero.facing = ang;
      }
    }

    this._spawnProjectile(
      true,
      this.hero.x + Math.sin(ang) * 1.2,
      this.hero.z + Math.cos(ang) * 1.2,
      Math.sin(ang) * 32,
      Math.cos(ang) * 32,
      36,
      0xfde047
    );
  }

  heroNova() {
    if (!this.hero.powersUnlocked || this.hero.novaCooldown > 0) return;
    this.hero.novaCooldown = 4.5;
    this.sound.playSolarNova();
    this.sound.playHeroVoice('battle');
    this.shake = 0.7;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.3, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.hero.x, 0.3, this.hero.z);
    this.scene.add(ring);
    this.novas.push({ mesh: ring, r: 1, maxR: 13 });

    for (let i = this.wisps.length - 1; i >= 0; i--) {
      const w = this.wisps[i];
      if (Math.hypot(w.x - this.hero.x, w.z - this.hero.z) < 13) {
        this.spawnParticles(w.x, w.z, 0xfde047, 10);
        w.destroy();
        this.wisps.splice(i, 1);
      }
    }

    if (this.world.zone === 'canopy') {
      if (Math.hypot(this.boss.x - this.hero.x, this.boss.z - this.hero.z) < 13.5) {
        this.boss.takeDamage(85, true);
        this.boss.stunTimer = 1.6;
        this.spawnParticles(this.boss.x, this.boss.z, 0xfde047, 20);
      }
    }
  }

  _spawnProjectile(fromHero, x, z, vx, vz, dmg, colorHex, opts = {}) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(opts.explosive ? 0.62 : 0.42, 10, 10),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    mesh.position.set(x, 1.4, z);
    this.scene.add(mesh);
    this.projectiles.push({
      fromHero,
      x,
      z,
      vx,
      vz,
      r: opts.explosive ? 0.8 : 0.55,
      dmg,
      life: 1.6,
      slow: !!opts.slow,
      explosive: !!opts.explosive,
      mesh,
    });
  }

  spawnParticles(x, z, colorHex, count) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6.5;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 1.2, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 2 + Math.random() * 4,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
      });
    }
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (this.state === 'playing' && !this.puzzle.isOpen) {
      this.update(dt);
    }
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    this.time += dt;
    if (!this.tutorialActive) {
      this.sunRemaining = Math.max(0, this.sunRemaining - dt);
    }
    const corruptionRatio = 1 - this.sunRemaining / this.SUN_DURATION;

    if (this.sunRemaining <= 0) {
      this.endGame(false);
      return;
    }

    // Dynamic 3D Fog & Sun Lighting darkening as time runs out
    this.scene.fog.density = this.world.zone === 'cave' ? 0.022 : 0.012 + corruptionRatio * 0.022;
    this.sunLight.intensity = this.world.zone === 'cave' ? 0.6 : 1.5 - corruptionRatio * 0.95;

    // Milestone horror voice events
    const pctLeft = this.sunRemaining / this.SUN_DURATION;
    if (pctLeft < 0.75 && !this.triggeredMilestones.has(75)) {
      this.triggeredMilestones.add(75);
      this.sound.playMonsterVoice('A quarter of the Sun is mine. My shadow roots dig deeper.', 1.05);
    } else if (pctLeft < 0.5 && !this.triggeredMilestones.has(50)) {
      this.triggeredMilestones.add(50);
      this.sound.playEclipseRoar();
      this.sound.playMonsterVoice('Half the sky is drowned! Can you feel your heartbeat?', 1.15);
    } else if (pctLeft < 0.25 && !this.triggeredMilestones.has(25)) {
      this.triggeredMilestones.add(25);
      this.sound.playEclipseRoar();
      this.sound.playMonsterVoice('Soon, the Last Canopy will choke in eternal dark!', 1.25);
    }

    this.sound.updateAmbience(corruptionRatio, this.world.zone === 'cave');

    // Hero cooldowns
    this.hero.dashCooldown = Math.max(0, this.hero.dashCooldown - dt);
    this.hero.attackCooldown = Math.max(0, this.hero.attackCooldown - dt);
    this.hero.lanceCooldown = Math.max(0, this.hero.lanceCooldown - dt);
    this.hero.novaCooldown = Math.max(0, this.hero.novaCooldown - dt);
    this.hero.invulnTimer = Math.max(0, this.hero.invulnTimer - dt);
    this.hero.slashAnim = Math.max(0, this.hero.slashAnim - dt);
    this.shake = Math.max(0, this.shake - dt * 1.5);

    // Hero 3D Movement
    let isMoving = false;
    if (this.hero.dashTimer > 0) {
      this.hero.dashTimer -= dt;
      this.hero.x += this.hero.dashDir.x * 38 * dt;
      this.hero.z += this.hero.dashDir.z * 38 * dt;
      isMoving = true;
    } else {
      let mx = 0;
      let mz = 0;
      if (this.keys['w'] || this.keys['arrowup']) mz -= 1;
      if (this.keys['s'] || this.keys['arrowdown']) mz += 1;
      if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
      if (this.keys['d'] || this.keys['arrowright']) mx += 1;

      if (mx !== 0 || mz !== 0) {
        // Keyboard movement overrides click-to-move target
        this.moveTarget = null;
        this.moveMarker.visible = false;
      } else if (this.moveTarget) {
        const dx = this.moveTarget.x - this.hero.x;
        const dz = this.moveTarget.z - this.hero.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45) {
          mx = dx / dist;
          mz = dz / dist;
        } else {
          this.moveTarget = null;
          this.moveMarker.visible = false;
        }
      }

      if (mx !== 0 || mz !== 0) {
        isMoving = true;
        const len = Math.hypot(mx, mz);
        mx /= len;
        mz /= len;
        this.hero.x += mx * this.hero.speed * dt;
        this.hero.z += mz * this.hero.speed * dt;
        this.hero.facing = Math.atan2(mx, mz);

        if (this.tutorialActive && this.tutStep === 0) {
          this.tutMovedDist += this.hero.speed * dt;
          if (this.tutMovedDist > 10) {
            this.tutStep = 1;
            this._updateTutorialUI();
          }
        }

        this.hero.stepTimer -= dt;
        if (this.hero.stepTimer <= 0) {
          this.hero.stepTimer = 0.28;
          this.sound.playFootstep(this.world.zone === 'cave');
        }
      }
    }

    this.world.resolveObstacles(this.hero);
    this.hero.updateMesh(dt, isMoving);

    // Brave Girl Companion (Lyra) Co-op AI with Assigned Tasks
    if (this.ally.active) {
      let targetX = this.hero.x - Math.cos(this.hero.facing) * 2.8;
      let targetZ = this.hero.z + Math.sin(this.hero.facing) * 2.8;

      if (this.allyTask === 'guard') {
        this.allyHealTimer -= dt;
        if (this.allyHealTimer <= 0) {
          this.allyHealTimer = 8.0;
          if (this.hero.hp < this.hero.maxHp) {
            this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 10);
            this.spawnParticles(this.hero.x, this.hero.z, 0x4ade80, 12);
            this.sound.playPuzzleSeal();
          }
        }
      } else if (this.allyTask === 'hunt' && this.world.zone === 'canopy' && this.wisps.length > 0) {
        // Hunt down nearest shadow monster
        let bestW = this.wisps[0];
        let bestD = Infinity;
        for (const w of this.wisps) {
          const d = Math.hypot(w.x - this.ally.x, w.z - this.ally.z);
          if (d < bestD) {
            bestD = d;
            bestW = w;
          }
        }
        if (bestW && bestD > 5) {
          targetX = bestW.x;
          targetZ = bestW.z;
        }
      }

      const adx = targetX - this.ally.x;
      const adz = targetZ - this.ally.z;
      const adist = Math.hypot(adx, adz);
      let allyMoving = false;
      if (adist > 1.6) {
        allyMoving = true;
        this.ally.x += (adx / adist) * 14.0 * dt;
        this.ally.z += (adz / adist) * 14.0 * dt;
        this.ally.facing = Math.atan2(adx, adz);
      }

      this.ally.fireCooldown = Math.max(0, this.ally.fireCooldown - dt);
      if (this.world.zone === 'canopy' && this.ally.fireCooldown <= 0) {
        let nearest = null;
        let bestD = 32;
        if (this.allyTask === 'boss') {
          const dBoss = Math.hypot(this.boss.x - this.ally.x, this.boss.z - this.ally.z);
          if (dBoss < 38) nearest = this.boss;
        } else {
          for (const w of this.wisps) {
            const d = Math.hypot(w.x - this.ally.x, w.z - this.ally.z);
            if (d < bestD) {
              bestD = d;
              nearest = w;
            }
          }
          const dBoss = Math.hypot(this.boss.x - this.ally.x, this.boss.z - this.ally.z);
          if (!nearest && dBoss < 34 && this.hero.powersUnlocked) {
            nearest = this.boss;
          }
        }
        if (nearest) {
          this.ally.fireCooldown = 0.6;
          const bang = Math.atan2(nearest.x - this.ally.x, nearest.z - this.ally.z);
          this.ally.facing = bang;
          this._spawnProjectile(
            true,
            this.ally.x + Math.sin(bang) * 1.0,
            this.ally.z + Math.cos(bang) * 1.0,
            Math.sin(bang) * 34,
            Math.cos(bang) * 34,
            18,
            this.allyTask === 'boss' ? 0x22d3ee : 0xfda4af,
            { slow: this.allyTask === 'boss' }
          );
        }
      }
      this.ally.updateMesh(dt, allyMoving);
    } else {
      this.ally.updateMesh(dt, false);
    }

    // Smooth 3D Follow Camera
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sz = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const camTargetX = this.hero.x + sx;
    const camTargetY = 17;
    const camTargetZ = this.hero.z + 19 + sz;
    this.camera.position.x += (camTargetX - this.camera.position.x) * 0.12;
    this.camera.position.y += (camTargetY - this.camera.position.y) * 0.12;
    this.camera.position.z += (camTargetZ - this.camera.position.z) * 0.12;
    this.camera.lookAt(this.hero.x, 1.2, this.hero.z - 1.5);

    this.world.updateVisuals(corruptionRatio, this.time);

    // Boss & Wisps in Canopy
    const inCanopy = this.world.zone === 'canopy';
    this.boss.updateMesh(this.time, inCanopy);

    if (inCanopy) {
      this.boss.hurtFlash = Math.max(0, this.boss.hurtFlash - dt);
      this.boss.stunTimer = Math.max(0, this.boss.stunTimer - dt);

      if (!this.tutorialActive) {
        this.boss.spawnTimer -= dt;
        if (this.boss.spawnTimer <= 0 && this.wisps.length < 6) {
          this.boss.spawnTimer = Math.max(3.5, 6.8 - corruptionRatio * 3.0);
          const ang = Math.random() * Math.PI * 2;
          this.wisps.push(
            new ShadowWisp3D(
              this.scene,
              this.boss.x + Math.cos(ang) * 7,
              this.boss.z + Math.sin(ang) * 7
            )
          );
        }
      }

      this.boss.spotRoarCooldown = Math.max(0, this.boss.spotRoarCooldown - dt);
      const distToHero = Math.hypot(this.hero.x - this.boss.x, this.hero.z - this.boss.z);
      const watchingHero = distToHero < 26;
      if (watchingHero) {
        this.boss.facing = Math.atan2(this.hero.x - this.boss.x, this.hero.z - this.boss.z);
        if (this.boss.spotRoarCooldown <= 0) {
          this.boss.spotRoarCooldown = 6;
          this.shake = 0.75;
          this.sound.playEclipseRoar();
          this.sound.playMonsterApproachingAlarm();
          this.sound.showVoiceBanner(
            'VAELKOR, THE SUN-EATER',
            'गर्जना! राक्षस पास आ रहा है — इसे जल्दी खत्म करो!',
            false,
            4000
          );
        }
      }
      this.boss.wasWatchingHero = watchingHero;

      // Level 2+ Pack -> Boss wave transition
      if (this.wavePhase === 'pack') {
        if (this.wisps.length === 0) {
          this.wavePhase = 'boss';
          this.sound.playMonsterApproachingAlarm();
          this.sound.playEclipseRoar();
          // Spawn big group alongside Big Boss Vaelkor
          const escortCount = Math.min(6, 2 + this.level);
          for (let i = 0; i < escortCount; i++) {
            const ang = (i / escortCount) * Math.PI * 2;
            this.wisps.push(
              new ShadowWisp3D(
                this.scene,
                this.boss.x + Math.cos(ang) * 6,
                this.boss.z + Math.sin(ang) * 6,
                { speed: 8.5, hp: 40 + this.level * 10, color: 0x9333ea }
              )
            );
          }
          if (this.ally.active) {
            this.sound.playGirlVoice('Big group incoming with Vaelkor! Stay sharp—we fight together!');
          }
        }
      }

      if (this.hero.powersUnlocked || distToHero < 22) {
        this.boss.engaged = true;
      }

      if (this.boss.engaged && this.boss.stunTimer <= 0) {
        // Temple-Run style relentless chase toward the Hero!
        if (distToHero > 4.2 && distToHero < 55) {
          const ang = Math.atan2(this.hero.x - this.boss.x, this.hero.z - this.boss.z);
          const spd = this.hero.powersUnlocked ? 6.6 + this.level * 0.55 : 3.6;
          this.boss.x += Math.sin(ang) * spd * dt;
          this.boss.z += Math.cos(ang) * spd * dt;

          // Heavy Temple-Run monster footsteps getting louder when closer
          if (distToHero < 28) {
            this.bossStepTimer -= dt;
            if (this.bossStepTimer <= 0) {
              this.bossStepTimer = Math.max(0.26, distToHero / 45);
              this.sound.playMonsterFootstep(Math.max(0.15, 1 - distToHero / 28));
            }
          }
        }

        this.boss.attackTimer -= dt;
        if (this.boss.attackTimer <= 0 && distToHero < 34) {
          this.boss.attackTimer = this.hero.powersUnlocked ? 1.85 : 2.5;
          const baseAng = Math.atan2(this.hero.x - this.boss.x, this.hero.z - this.boss.z);
          const count = Math.min(7, (this.hero.powersUnlocked ? 5 : 3) + (this.level - 1));
          for (let i = 0; i < count; i++) {
            const spread = (i - (count - 1) / 2) * 0.25;
            this._spawnProjectile(
              false,
              this.boss.x,
              this.boss.z,
              Math.sin(baseAng + spread) * 15,
              Math.cos(baseAng + spread) * 15,
              14,
              0xc026d3
            );
          }
          if (Math.random() < 0.35) this.sound.playMonsterVoice(null, 0.85);
        }
      }

      for (const w of this.wisps) {
        w.hurtFlash = Math.max(0, w.hurtFlash - dt);
        w.slowTimer = Math.max(0, w.slowTimer - dt);
        w.updateMesh(this.time);
        const d = Math.hypot(this.hero.x - w.x, this.hero.z - w.z);
        if (d < 34) {
          const ang = Math.atan2(this.hero.x - w.x, this.hero.z - w.z);
          const spd = w.slowTimer > 0 ? w.speed * 0.45 : w.speed;
          w.x += Math.sin(ang) * spd * dt;
          w.z += Math.cos(ang) * spd * dt;
        }
        if (d < w.r + this.hero.r) {
          if (this.hero.takeDamage(10, this.sound)) this.shake = 0.4;
        }
      }

      if (distToHero < this.boss.r + this.hero.r) {
        if (this.hero.takeDamage(18, this.sound)) this.shake = 0.55;
      }
    } else {
      for (const w of this.wisps) w.group.visible = false;
    }

    if (inCanopy) {
      for (const w of this.wisps) w.group.visible = true;
    }

    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.life -= dt;
      p.mesh.position.set(p.x, 1.4, p.z);

      let remove = p.life <= 0;
      if (p.fromHero) {
        for (let j = this.wisps.length - 1; j >= 0; j--) {
          const w = this.wisps[j];
          if (Math.hypot(p.x - w.x, p.z - w.z) < p.r + w.r) {
            w.hp -= p.dmg;
            w.hurtFlash = 0.15;
            if (p.slow) w.slowTimer = 2.5;
            this.spawnParticles(w.x, w.z, p.explosive ? 0xf97316 : 0xfde047, p.explosive ? 14 : 8);
            if (p.explosive) {
              this.sound.playExplosion();
              for (let k = this.wisps.length - 1; k >= 0; k--) {
                if (k !== j && Math.hypot(p.x - this.wisps[k].x, p.z - this.wisps[k].z) < 4.5) {
                  this.wisps[k].hp -= Math.floor(p.dmg * 0.65);
                }
              }
            }
            const killed = w.hp <= 0;
            this.sound.playHitmarker(killed);
            if (killed) {
              w.destroy();
              this.wisps.splice(j, 1);
              this.addCoins(5);
            }
            remove = true;
            break;
          }
        }
        if (!remove && inCanopy) {
          if (Math.hypot(p.x - this.boss.x, p.z - this.boss.z) < p.r + this.boss.r) {
            this.boss.takeDamage(p.dmg, this.hero.powersUnlocked);
            if (p.explosive) this.sound.playExplosion();
            this.sound.playHitmarker(this.boss.hp <= 0);
            this.spawnParticles(p.x, p.z, p.explosive ? 0xf97316 : 0xfde047, 12);
            remove = true;
          }
        }
      } else if (inCanopy) {
        if (Math.hypot(p.x - this.hero.x, p.z - this.hero.z) < p.r + this.hero.r) {
          if (this.hero.takeDamage(p.dmg, this.sound)) this.shake = 0.45;
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Novas
    for (let i = this.novas.length - 1; i >= 0; i--) {
      const n = this.novas[i];
      n.r += 26 * dt;
      n.mesh.scale.set(n.r, n.r, 1);
      n.mesh.material.opacity = Math.max(0, 1 - n.r / n.maxR);
      if (n.r >= n.maxR) {
        this.scene.remove(n.mesh);
        this.novas.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.vy -= 12 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }

    if (this.boss.hp <= 0) {
      this.endGame(true);
      return;
    }
    if (this.hero.hp <= 0) {
      this.endGame(false);
      return;
    }

    this._updateHUD(corruptionRatio);
    this._renderMinimap(corruptionRatio);
  }

  _updateHUD(corruptionRatio) {
    document.getElementById('hp-bar').style.width = `${(this.hero.hp / this.hero.maxHp) * 100}%`;
    document.getElementById('hp-text').textContent = `${this.hero.hp}`;

    const mins = Math.floor(this.sunRemaining / 60);
    const secs = Math.floor(this.sunRemaining % 60);
    document.getElementById('timer-display').textContent =
      `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    document.getElementById('sun-bar').style.width = `${(this.sunRemaining / this.SUN_DURATION) * 100}%`;
    document.getElementById('corruption-label').textContent =
      `Shadow Kingdom: ${Math.round(corruptionRatio * 100)}%`;

    const sunShadow = document.getElementById('live-sun-shadow');
    if (sunShadow) {
      sunShadow.style.transform = `translateX(${(1 - corruptionRatio) * 100}%)`;
    }

    document.getElementById('boss-bar').style.width = `${(this.boss.hp / this.boss.maxHp) * 100}%`;
    document.getElementById('power-lance').classList.toggle('cooldown', this.hero.lanceCooldown > 0);
    document.getElementById('power-nova').classList.toggle('cooldown', this.hero.novaCooldown > 0);

    const promptEl = document.getElementById('interact-prompt');
    let showPrompt = false;
    if (this.world.zone === 'canopy') {
      const ce = this.world.caveEntrance;
      if (Math.hypot(this.hero.x - ce.x, this.hero.z - ce.z) < ce.r + 3.0) {
        promptEl.innerHTML = 'Press <kbd>E</kbd> or Click to Enter Magical Cave';
        showPrompt = true;
      }
    } else {
      const alt = this.world.puzzleAltar;
      const ex = this.world.caveExit;
      if (!this.puzzle.solved && Math.hypot(this.hero.x - alt.x, this.hero.z - alt.z) < alt.r + 3.2) {
        promptEl.innerHTML = 'Press <kbd>E</kbd> or Click to Solve Solar Puzzle';
        showPrompt = true;
      } else if (Math.hypot(this.hero.x - ex.x, this.hero.z - ex.z) < ex.r + 3.0) {
        promptEl.innerHTML = 'Press <kbd>E</kbd> or Click to Return to Canopy';
        showPrompt = true;
      }
    }
    promptEl.classList.toggle('hidden', !showPrompt);
  }

  _renderMinimap(corruptionRatio) {
    const mctx = this.minimapCtx;
    if (!mctx) return;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const b = this.world.currentBounds;
    const toMX = (wx) => ((wx - b.minX) / (b.maxX - b.minX)) * mw;
    const toMZ = (wz) => ((wz - b.minZ) / (b.maxZ - b.minZ)) * mh;

    mctx.clearRect(0, 0, mw, mh);

    if (this.world.zone === 'canopy') {
      mctx.fillStyle = '#152c1c';
      mctx.fillRect(0, 0, mw, mh);

      const kr = ((10 + corruptionRatio * 88) / (b.maxX - b.minX)) * mw;
      mctx.fillStyle = 'rgba(88, 28, 135, 0.72)';
      mctx.beginPath();
      mctx.arc(toMX(this.world.monsterThrone.x), toMZ(this.world.monsterThrone.z), kr, 0, Math.PI * 2);
      mctx.fill();

      // Sun Location (North-East Sky)
      const sunX = mw - 14;
      const sunY = 12;
      mctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      mctx.beginPath();
      mctx.arc(sunX, sunY, 8.5, 0, Math.PI * 2);
      mctx.fill();
      mctx.fillStyle = '#fde047';
      mctx.beginPath();
      mctx.arc(sunX, sunY, 4.5, 0, Math.PI * 2);
      mctx.fill();

      mctx.fillStyle = '#38bdf8';
      mctx.beginPath();
      mctx.arc(toMX(this.world.caveEntrance.x), toMZ(this.world.caveEntrance.z), 4, 0, Math.PI * 2);
      mctx.fill();

      mctx.fillStyle = '#f43f5e';
      mctx.beginPath();
      mctx.arc(toMX(this.boss.x), toMZ(this.boss.z), 4.5, 0, Math.PI * 2);
      mctx.fill();
    } else {
      mctx.fillStyle = '#130e24';
      mctx.fillRect(0, 0, mw, mh);

      mctx.fillStyle = '#facc15';
      mctx.beginPath();
      mctx.arc(toMX(this.world.puzzleAltar.x), toMZ(this.world.puzzleAltar.z), 4.5, 0, Math.PI * 2);
      mctx.fill();

      mctx.fillStyle = '#4ade80';
      mctx.beginPath();
      mctx.arc(toMX(this.world.caveExit.x), toMZ(this.world.caveExit.z), 4, 0, Math.PI * 2);
      mctx.fill();
    }

    if (this.ally.active) {
      mctx.fillStyle = '#fda4af';
      mctx.beginPath();
      mctx.arc(toMX(this.ally.x), toMZ(this.ally.z), 2.8, 0, Math.PI * 2);
      mctx.fill();
    }

    mctx.fillStyle = '#fffbeb';
    mctx.strokeStyle = '#f59e0b';
    mctx.lineWidth = 1.5;
    mctx.beginPath();
    mctx.arc(toMX(this.hero.x), toMZ(this.hero.z), 3.2, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SunfallGame();
});
