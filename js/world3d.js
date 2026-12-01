class GameWorld3D {
  constructor(scene) {
    this.scene = scene;
    this.zone = 'canopy'; // 'canopy' | 'cave'

    this.canopyBounds = { minX: -66, maxX: 66, minZ: -50, maxZ: 50 };
    this.caveBounds = { minX: -32, maxX: 32, minZ: -25, maxZ: 25 };

    // Key landmarks in 3D (x, z)
    this.caveEntrance = { x: -36, z: 14, r: 4.5 };
    this.caveExit = { x: 0, z: 20, r: 4.0 };
    this.puzzleAltar = { x: 0, z: -10, r: 4.5 };
    this.monsterThrone = { x: 32, z: -24 };

    this.canopyGroup = new THREE.Group();
    this.caveGroup = new THREE.Group();
    this.caveGroup.visible = false;
    this.scene.add(this.canopyGroup);
    this.scene.add(this.caveGroup);

    this.trees = [];
    this.cavePillars = [];
    this.shadowSpires = [];
    this.kingdomDisc = null;
    this.kingdomRing = null;
    this.skySun = null;
    this.skyShadow = null;
    this.altarRings = [];

    this._buildCanopy();
    this._buildCave();
  }

  get currentBounds() {
    return this.zone === 'canopy' ? this.canopyBounds : this.caveBounds;
  }

  setZone(zone) {
    this.zone = zone;
    this.canopyGroup.visible = zone === 'canopy';
    this.caveGroup.visible = zone === 'cave';
  }

  _buildCanopy() {
    // 3D Forest Ground
    const groundGeo = new THREE.PlaneGeometry(160, 130, 32, 32);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1a3322,
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.canopyGroup.add(ground);

    // Spreading Shadow Kingdom Disc on ground
    const kGeo = new THREE.CircleGeometry(1, 48);
    const kMat = new THREE.MeshBasicMaterial({
      color: 0x2e0b45,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.kingdomDisc = new THREE.Mesh(kGeo, kMat);
    this.kingdomDisc.rotation.x = -Math.PI / 2;
    this.kingdomDisc.position.set(this.monsterThrone.x, 0.04, this.monsterThrone.z);
    this.canopyGroup.add(this.kingdomDisc);

    const ringGeo = new THREE.RingGeometry(0.96, 1.0, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    this.kingdomRing = new THREE.Mesh(ringGeo, ringMat);
    this.kingdomRing.rotation.x = -Math.PI / 2;
    this.kingdomRing.position.set(this.monsterThrone.x, 0.06, this.monsterThrone.z);
    this.canopyGroup.add(this.kingdomRing);

    // 3D Sky Sun & Devouring Eclipse Sphere
    const sunGeo = new THREE.SphereGeometry(7.5, 24, 24);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.skySun = new THREE.Mesh(sunGeo, sunMat);
    this.skySun.position.set(38, 34, -56);
    this.canopyGroup.add(this.skySun);

    const shadowGeo = new THREE.SphereGeometry(7.7, 24, 24);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x090312 });
    this.skyShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.skyShadow.position.set(53, 34, -55);
    this.canopyGroup.add(this.skyShadow);

    // 3D Stone Cave Entrance Archway (West)
    const archGroup = new THREE.Group();
    archGroup.position.set(this.caveEntrance.x, 0, this.caveEntrance.z);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b354a, roughness: 0.85 });
    const pillarGeo = new THREE.BoxGeometry(1.6, 5.2, 2.0);
    const leftP = new THREE.Mesh(pillarGeo, stoneMat);
    leftP.position.set(-2.4, 2.6, 0);
    leftP.castShadow = true;
    const rightP = new THREE.Mesh(pillarGeo, stoneMat);
    rightP.position.set(2.4, 2.6, 0);
    rightP.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.4, 2.4), stoneMat);
    lintel.position.set(0, 5.5, 0);
    lintel.castShadow = true;

    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), portalMat);
    portal.position.set(0, 2.3, 0);

    const caveLight = new THREE.PointLight(0x38bdf8, 3.5, 18);
    caveLight.position.set(0, 3.2, 2.0);

    archGroup.add(leftP, rightP, lintel, portal, caveLight);
    archGroup.rotation.y = Math.PI * 0.25;
    this.canopyGroup.add(archGroup);

    // 3D Lanterns guiding from spawn to Cave
    const lanternPositions = [
      [0, 26],
      [-14, 22],
      [-26, 18],
      [14, 10],
    ];
    for (const [lx, lz] of lanternPositions) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.3, 2.4, 8),
        stoneMat
      );
      post.position.set(lx, 1.2, lz);
      post.castShadow = true;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfde047 })
      );
      orb.position.set(lx, 2.65, lz);
      const lLight = new THREE.PointLight(0xfbbf24, 2.0, 14);
      lLight.position.set(lx, 2.9, lz);
      this.canopyGroup.add(post, orb, lLight);
    }

    // 3D Trees
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2e1f, roughness: 0.9 });
    for (let i = 0; i < 72; i++) {
      const tx = -60 + rand() * 120;
      const tz = -45 + rand() * 90;
      if (Math.hypot(tx - 0, tz - 26) < 8) continue;
      if (Math.hypot(tx - this.caveEntrance.x, tz - this.caveEntrance.z) < 9) continue;
      if (Math.hypot(tx - this.monsterThrone.x, tz - this.monsterThrone.z) < 13) continue;

      const scale = 0.85 + rand() * 0.7;
      const treeGroup = new THREE.Group();
      treeGroup.position.set(tx, 0, tz);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38 * scale, 0.62 * scale, 3.2 * scale, 7),
        trunkMat
      );
      trunk.position.y = 1.6 * scale;
      trunk.castShadow = true;

      const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.85 });
      const cone1 = new THREE.Mesh(
        new THREE.ConeGeometry(2.4 * scale, 4.2 * scale, 7),
        leafMat
      );
      cone1.position.y = 4.2 * scale;
      cone1.castShadow = true;

      const cone2 = new THREE.Mesh(
        new THREE.ConeGeometry(1.8 * scale, 3.2 * scale, 7),
        leafMat
      );
      cone2.position.y = 6.0 * scale;
      cone2.castShadow = true;

      treeGroup.add(trunk, cone1, cone2);
      this.canopyGroup.add(treeGroup);
      this.trees.push({ x: tx, z: tz, r: 0.85 * scale, leafMat });
    }

    // 3D Shadow Spires (erupt as Shadow Kingdom spreads)
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x2e1065,
      emissive: 0x581c87,
      emissiveIntensity: 0.5,
      roughness: 0.4,
    });
    for (let i = 0; i < 24; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 10 + rand() * 68;
      const sx = Math.max(-60, Math.min(60, this.monsterThrone.x + Math.cos(ang) * dist));
      const sz = Math.max(-44, Math.min(44, this.monsterThrone.z + Math.sin(ang) * dist));
      const h = 3.2 + rand() * 3.5;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.95, h, 5), spireMat);
      spire.position.set(sx, -h, sz);
      spire.castShadow = true;
      this.canopyGroup.add(spire);
      this.shadowSpires.push({
        mesh: spire,
        h,
        threshold: Math.min(0.95, dist / 78),
      });
    }
  }

  _buildCave() {
    // Cave Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(72, 58),
      new THREE.MeshStandardMaterial({ color: 0x161224, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.caveGroup.add(floor);

    // Cave Stone Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x241c38, roughness: 0.9 });
    const walls = [
      [0, 3, -27, 72, 6, 3],
      [0, 3, 27, 72, 6, 3],
      [-34, 3, 0, 3, 6, 58],
      [34, 3, 0, 3, 6, 58],
    ];
    for (const [x, y, z, w, h, d] of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z);
      this.caveGroup.add(m);
    }

    // Cave Pillars
    const pGeo = new THREE.CylinderGeometry(1.4, 1.7, 7, 8);
    const pillarCoords = [
      [-14, -6],
      [14, -6],
      [-14, 10],
      [14, 10],
    ];
    for (const [px, pz] of pillarCoords) {
      const p = new THREE.Mesh(pGeo, wallMat);
      p.position.set(px, 3.5, pz);
      p.castShadow = true;
      this.caveGroup.add(p);
      this.cavePillars.push({ x: px, z: pz, r: 1.7 });
    }

    // Glowing 3D Cave Crystals
    const crystalCoords = [
      [-22, -16, 0x38bdf8],
      [22, -16, 0x38bdf8],
      [-22, 16, 0xa855f7],
      [22, 16, 0xa855f7],
      [-7, -10, 0xfacc15],
      [7, -10, 0xfacc15],
    ];
    for (const [cx, cz, col] of crystalCoords) {
      const cMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.2, 0),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.8,
        })
      );
      cMesh.position.set(cx, 1.5, cz);
      cMesh.scale.set(0.8, 1.6, 0.8);
      const cLight = new THREE.PointLight(col, 2.2, 16);
      cLight.position.set(cx, 2.5, cz);
      this.caveGroup.add(cMesh, cLight);
    }

    // 3D Ancient Solar Altar
    const altarBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.8, 1.0, 12),
      new THREE.MeshStandardMaterial({ color: 0x382854, roughness: 0.6 })
    );
    altarBase.position.set(this.puzzleAltar.x, 0.5, this.puzzleAltar.z);
    const altarOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 1),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.0,
      })
    );
    altarOrb.position.set(this.puzzleAltar.x, 2.6, this.puzzleAltar.z);

    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.8, 0.1, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    ring1.position.copy(altarOrb.position);
    this.altarRings.push(ring1, altarOrb);

    const altarLight = new THREE.PointLight(0xfacc15, 3.5, 20);
    altarLight.position.set(this.puzzleAltar.x, 4, this.puzzleAltar.z);
    this.caveGroup.add(altarBase, altarOrb, ring1, altarLight);

    // 3D Cave Exit Portal
    const exitPad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.8, 0.3, 16),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.7 })
    );
    exitPad.position.set(this.caveExit.x, 0.16, this.caveExit.z);
    const exitLight = new THREE.PointLight(0x4ade80, 2.4, 14);
    exitLight.position.set(this.caveExit.x, 2.5, this.caveExit.z);
    this.caveGroup.add(exitPad, exitLight);
  }

  resolveObstacles(entity) {
    const b = this.currentBounds;
    entity.x = Math.max(b.minX + entity.r, Math.min(b.maxX - entity.r, entity.x));
    entity.z = Math.max(b.minZ + entity.r, Math.min(b.maxZ - entity.r, entity.z));

    const obsList = this.zone === 'canopy' ? this.trees : this.cavePillars;
    for (const obs of obsList) {
      const dx = entity.x - obs.x;
      const dz = entity.z - obs.z;
      const dist = Math.hypot(dx, dz);
      const minD = entity.r + obs.r;
      if (dist < minD && dist > 0.001) {
        const push = minD - dist;
        entity.x += (dx / dist) * push;
        entity.z += (dz / dist) * push;
      }
    }
  }

  updateVisuals(corruptionRatio, time) {
    if (this.zone === 'canopy') {
      const radius = 10 + corruptionRatio * 88;
      this.kingdomDisc.scale.set(radius, radius, 1);
      this.kingdomRing.scale.set(radius, radius, 1);

      // Sky eclipse moves across the 3D Sun
      this.skyShadow.position.x = 38 + (1 - corruptionRatio) * 15;

      // Trees turn from lush emerald to corrupted violet when inside Shadow Kingdom
      for (const t of this.trees) {
        const d = Math.hypot(t.x - this.monsterThrone.x, t.z - this.monsterThrone.z);
        t.leafMat.color.setHex(d < radius ? 0x3b1254 : 0x1e5631);
      }

      // Shadow spires rise from the ground
      for (const s of this.shadowSpires) {
        const targetY = corruptionRatio >= s.threshold ? s.h * 0.5 : -s.h;
        s.mesh.position.y += (targetY - s.mesh.position.y) * 0.08;
      }
    } else {
      if (this.altarRings.length >= 2) {
        this.altarRings[0].rotation.x = time * 1.4;
        this.altarRings[0].rotation.y = time * 0.9;
        this.altarRings[1].rotation.y = time * 1.8;
      }
    }
  }
}
