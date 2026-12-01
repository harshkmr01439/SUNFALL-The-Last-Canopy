class Hero3D {
  constructor(scene, x, z) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.r = 0.85;
    this.hp = 100;
    this.maxHp = 100;
    this.speed = 14.5;
    this.facing = 0; // radians in XZ plane

    this.powersUnlocked = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashDir = { x: 0, z: 0 };

    this.attackCooldown = 0;
    this.lanceCooldown = 0;
    this.novaCooldown = 0;
    this.invulnTimer = 0;
    this.slashAnim = 0;
    this.stepTimer = 0;
    this.walkCycle = 0;

    this.group = new THREE.Group();
    this._buildMesh();
    this.scene.add(this.group);
  }

  _buildMesh() {
    this.armorMat = new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.28, 0.75, 0.28);
    this.leftLeg = new THREE.Mesh(legGeo, darkMat);
    this.leftLeg.position.set(-0.22, 0.38, 0);
    this.leftLeg.castShadow = true;

    this.rightLeg = new THREE.Mesh(legGeo, darkMat);
    this.rightLeg.position.set(0.22, 0.38, 0);
    this.rightLeg.castShadow = true;

    // Torso
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.95, 0.48), this.armorMat);
    this.torso.position.y = 1.22;
    this.torso.castShadow = true;

    // Flowing Cape
    this.capeMat = new THREE.MeshStandardMaterial({ color: 0x166534, side: THREE.DoubleSide });
    this.cape = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.05, 0.08), this.capeMat);
    this.cape.position.set(0, 1.15, -0.32);
    this.cape.rotation.x = 0.22;

    // Head & Hood
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 14), skinMat);
    head.position.y = 1.98;
    head.castShadow = true;

    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.5, 8),
      this.armorMat
    );
    hood.position.set(0, 2.15, -0.05);
    hood.rotation.x = -0.18;

    // Glowing Visor / Eyes
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.1, 0.15),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    visor.position.set(0, 1.98, 0.24);

    // Left Arm
    const armGeo = new THREE.BoxGeometry(0.24, 0.75, 0.24);
    this.leftArm = new THREE.Mesh(armGeo, this.armorMat);
    this.leftArm.position.set(-0.56, 1.25, 0);

    // Right Arm + 3D Blaster/Gun Pivot
    this.swordPivot = new THREE.Group();
    this.swordPivot.position.set(0.56, 1.38, 0.12);

    this.rightArm = new THREE.Mesh(armGeo, this.armorMat);
    this.rightArm.position.set(0, -0.18, 0.15);
    this.rightArm.rotation.x = -0.85;

    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.25,
      emissive: 0x000000,
    });
    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.65), this.bladeMat);
    gunBody.position.set(0, -0.05, 0.55);

    const gunBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 0.75, 8),
      this.bladeMat
    );
    gunBarrel.rotation.x = Math.PI / 2;
    gunBarrel.position.set(0, -0.02, 1.05);

    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    this.muzzleFlash.position.set(0, -0.02, 1.48);
    this.muzzleFlash.visible = false;

    this.swordPivot.add(this.rightArm, gunBody, gunBarrel, this.muzzleFlash);

    // Hero Light Aura
    this.light = new THREE.PointLight(0xfde047, 2.6, 18);
    this.light.position.set(0, 2.5, 0);

    this.group.add(
      this.leftLeg,
      this.rightLeg,
      this.torso,
      this.cape,
      head,
      hood,
      visor,
      this.leftArm,
      this.swordPivot,
      this.light
    );
  }

  unlockPowers() {
    this.powersUnlocked = true;
    this.armorMat.color.setHex(0xd97706);
    this.capeMat.color.setHex(0xb45309);
    this.bladeMat.emissive.setHex(0xf59e0b);
    this.bladeMat.emissiveIntensity = 0.9;
    this.light.intensity = 4.2;
    this.light.distance = 26;
  }

  setGunVisual(colorHex) {
    this.bladeMat.color.setHex(colorHex);
    this.muzzleFlash.material.color.setHex(colorHex);
  }

  resetVisuals() {
    this.powersUnlocked = false;
    this.armorMat.color.setHex(0x2e6f40);
    this.capeMat.color.setHex(0x166534);
    this.bladeMat.emissive.setHex(0x000000);
    this.bladeMat.emissiveIntensity = 0;
    this.light.intensity = 2.6;
    this.light.distance = 18;
  }

  takeDamage(dmg, sound) {
    if (this.invulnTimer > 0 || this.dashTimer > 0) return false;
    this.hp = Math.max(0, this.hp - dmg);
    this.invulnTimer = 0.65;
    sound.playHeroVoice('hurt');
    return true;
  }

  updateMesh(dt, isMoving) {
    this.group.position.set(this.x, 0, this.z);
    // In Three.js, +Z is forward when rotation.y = 0, so atan2(dx, dz) aligns model forward!
    this.group.rotation.y = this.facing;

    if (isMoving) {
      this.walkCycle += dt * 12;
      const swing = Math.sin(this.walkCycle) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.7;
      this.cape.rotation.x = 0.35 + Math.abs(swing) * 0.25;
    } else {
      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
      this.leftArm.rotation.x *= 0.8;
      this.cape.rotation.x = 0.2;
    }

    if (this.slashAnim > 0) {
      this.swordPivot.position.z = -0.12;
      this.swordPivot.rotation.x = -0.18;
      this.muzzleFlash.visible = this.slashAnim > 0.1;
    } else {
      this.swordPivot.position.z += (0.12 - this.swordPivot.position.z) * 0.35;
      this.swordPivot.rotation.x *= 0.75;
      this.muzzleFlash.visible = false;
    }

    this.group.visible =
      this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 18) % 2 === 0;
  }
}

class SunEater3D {
  constructor(scene, x, z) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.r = 2.6;
    this.hp = 600;
    this.maxHp = 600;
    this.attackTimer = 2.2;
    this.spawnTimer = 6.0;
    this.stunTimer = 0;
    this.hurtFlash = 0;
    this.engaged = false;
    this.facing = 0;
    this.wasWatchingHero = false;
    this.spotRoarCooldown = 0;

    this.group = new THREE.Group();
    this.tentacles = [];
    this._buildMesh();
    this.scene.add(this.group);
  }

  _buildMesh() {
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0f0518,
      emissive: 0x3b0764,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), this.bodyMat);
    core.position.y = 3.0;
    core.castShadow = true;

    // Devoured Sun Core in chest
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    sunCore.position.set(0, 2.8, 1.5);

    // 3 Crimson Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    [
      [-0.7, 3.8, 1.6],
      [0.7, 3.8, 1.6],
      [0, 4.3, 1.5],
    ].forEach(([ex, ey, ez]) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), eyeMat);
      eye.position.set(ex, ey, ez);
      this.group.add(eye);
    });

    // Shadow Crown
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.16, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xa855f7 })
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 5.2;

    // 8 Writhing 3D Tentacles
    const tentMat = new THREE.MeshStandardMaterial({ color: 0x2e0b45, roughness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.6, 6), tentMat);
      tMesh.position.set(Math.cos(ang) * 2.2, 2.2, Math.sin(ang) * 2.2);
      tMesh.rotation.z = -Math.cos(ang) * 0.7;
      tMesh.rotation.x = Math.sin(ang) * 0.7;
      this.group.add(tMesh);
      this.tentacles.push({ mesh: tMesh, ang, idx: i });
    }

    const bossLight = new THREE.PointLight(0xa855f7, 4.0, 26);
    bossLight.position.set(0, 4.5, 0);

    this.group.add(core, sunCore, crown, bossLight);
  }

  takeDamage(dmg, powersUnlocked) {
    const actual = powersUnlocked ? dmg : Math.max(2, Math.floor(dmg * 0.15));
    this.hp = Math.max(0, this.hp - actual);
    this.hurtFlash = 0.16;
    return actual;
  }

  updateMesh(time, visible) {
    this.group.visible = visible;
    if (!visible) return;

    this.group.position.set(this.x, Math.sin(time * 2.5) * 0.35, this.z);
    this.group.rotation.y = this.facing;
    this.bodyMat.emissive.setHex(this.hurtFlash > 0 ? 0xf43f5e : 0x3b0764);

    for (const t of this.tentacles) {
      t.mesh.rotation.y = time * 1.5 + t.idx;
      t.mesh.position.y = 2.0 + Math.sin(time * 4 + t.idx) * 0.5;
    }
  }
}

class ShadowWisp3D {
  constructor(scene, x, z, { speed = 6.8, hp = 38, color = 0x4c1d95, scale = 1.0 } = {}) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.r = 0.75 * scale;
    this.hp = hp;
    this.speed = speed;
    this.baseColor = color;
    this.hurtFlash = 0;
    this.slowTimer = 0;

    this.group = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.75,
    });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.7 * scale, 0), this.mat);
    orb.position.y = 1.2 * scale;
    this.group.add(orb);
    this.scene.add(this.group);
  }

  updateMesh(time) {
    this.group.position.set(this.x, Math.sin(time * 6 + this.x) * 0.2, this.z);
    this.group.rotation.y = time * 2.5;
    if (this.hurtFlash > 0) {
      this.mat.emissive.setHex(0xf43f5e);
    } else if (this.slowTimer > 0) {
      this.mat.emissive.setHex(0x38bdf8);
    } else {
      this.mat.emissive.setHex(this.baseColor);
    }
  }

  destroy() {
    this.scene.remove(this.group);
  }
}

class Companion3D {
  constructor(scene, x, z) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.facing = 0;
    this.fireCooldown = 0;
    this.walkCycle = 0;
    this.active = false;

    this.group = new THREE.Group();
    this._buildMesh();
    this.group.visible = false;
    this.scene.add(this.group);
  }

  _buildMesh() {
    const armorMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfad4b8, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });

    const legGeo = new THREE.BoxGeometry(0.24, 0.7, 0.24);
    this.leftLeg = new THREE.Mesh(legGeo, armorMat);
    this.leftLeg.position.set(-0.18, 0.35, 0);
    this.rightLeg = new THREE.Mesh(legGeo, armorMat);
    this.rightLeg.position.set(0.18, 0.35, 0);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.88, 0.4), armorMat);
    torso.position.y = 1.16;
    torso.castShadow = true;

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.44), goldMat);
    chestPlate.position.y = 1.32;

    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.0, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, side: THREE.DoubleSide })
    );
    cape.position.set(0, 1.1, -0.26);
    cape.rotation.x = 0.22;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 14), skinMat);
    head.position.y = 1.88;

    // Flowing hair + golden circlet
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 12), hairMat);
    hair.position.set(0, 1.9, -0.08);
    const hairTail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 8), hairMat);
    hairTail.position.set(0, 1.55, -0.25);
    hairTail.rotation.x = 0.45;

    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.04, 6, 16), goldMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 2.02;

    // Glowing Solar Bow/Blaster in hand
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 12, Math.PI), goldMat);
    bow.position.set(0.48, 1.28, 0.35);
    bow.rotation.y = Math.PI / 2;

    const aura = new THREE.PointLight(0xfda4af, 2.0, 14);
    aura.position.set(0, 2.2, 0);

    this.group.add(
      this.leftLeg,
      this.rightLeg,
      torso,
      chestPlate,
      cape,
      head,
      hair,
      hairTail,
      circlet,
      bow,
      aura
    );
  }

  setActive(val, x = 0, z = 0) {
    this.active = val;
    this.group.visible = val;
    if (val) {
      this.x = x;
      this.z = z;
    }
  }

  updateMesh(dt, isMoving) {
    this.group.visible = this.active;
    if (!this.active) return;

    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.facing;
    if (isMoving) {
      this.walkCycle += dt * 12;
      const s = Math.sin(this.walkCycle) * 0.5;
      this.leftLeg.rotation.x = s;
      this.rightLeg.rotation.x = -s;
    } else {
      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
    }
  }
}
