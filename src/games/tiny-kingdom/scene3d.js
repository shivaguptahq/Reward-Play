import * as THREE from 'three';
import { TOWER_DEFS } from './levelsData.js';

export class TinyKingdomScene3D {
  constructor(canvas, levelCfg, totalStars = 0) {
    this.canvas = canvas;
    this.cfg = levelCfg;
    this.totalStars = totalStars;
    this.disposed = false;

    const isNight = levelCfg.theme === 'night';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(isNight ? 0x0f172a : 0xdcfce7);
    this.scene.fog = new THREE.Fog(isNight ? 0x0f172a : 0xdcfce7, 26, 48);

    const w = Math.max(300, canvas.clientWidth || 360);
    const h = Math.max(300, canvas.clientHeight || 420);
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.5, 80);
    this.zoomDist = 20;
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this._updateCamera();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = false; // Keep 60 FPS on mid-range mobile

    // Lights
    const amb = new THREE.AmbientLight(isNight ? 0x94a3b8 : 0xffffff, isNight ? 0.85 : 0.95);
    const sun = new THREE.DirectionalLight(isNight ? 0x60a5fa : 0xfff7ed, isNight ? 0.9 : 1.05);
    sun.position.set(10, 18, 12);
    this.scene.add(amb, sun);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Shared geometries/materials pool for high-FPS reuse & clean disposal
    this.geos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(0.42, 0.52, 0.9, 8),
      turret: new THREE.BoxGeometry(0.45, 0.35, 0.72),
      cone: new THREE.ConeGeometry(0.55, 0.8, 6),
      sphere: new THREE.SphereGeometry(0.2, 8, 6),
      ring: new THREE.RingGeometry(0.95, 1.0, 32),
      pad: new THREE.CylinderGeometry(0.72, 0.78, 0.14, 12),
    };
    this.mats = new Map();

    this.padMeshes = [];
    this.towerGroups = new Map();
    this.zombieGroups = new Map();
    this.projMeshes = [];
    this.fxMeshes = [];
    this.rangeMesh = null;

    this._buildStaticWorld(isNight);
  }

  _getMat(hex, opacity = 1) {
    const key = `${hex}_${opacity}`;
    if (!this.mats.has(key)) {
      const m = new THREE.MeshLambertMaterial({
        color: hex,
        transparent: opacity < 1,
        opacity,
      });
      this.mats.set(key, m);
    }
    return this.mats.get(key);
  }

  _updateCamera() {
    this.camera.position.set(
      this.camTarget.x,
      this.zoomDist * 0.88,
      this.camTarget.z + this.zoomDist * 0.72
    );
    this.camera.lookAt(this.camTarget);
  }

  setZoom(delta) {
    this.zoomDist = Math.max(12, Math.min(27, this.zoomDist + delta));
    this._updateCamera();
  }

  resize() {
    if (this.disposed || !this.canvas) return;
    const w = Math.max(300, this.canvas.clientWidth || 360);
    const h = Math.max(300, this.canvas.clientHeight || 420);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _buildStaticWorld(isNight) {
    // Ground plane
    const groundGeo = new THREE.BoxGeometry(24, 0.4, 24);
    this.geos.ground = groundGeo;
    const ground = new THREE.Mesh(groundGeo, this._getMat(isNight ? 0x14532d : 0x4ade80));
    ground.position.y = -0.22;
    this.scene.add(ground);

    // Stone roads
    const roadMat = this._getMat(isNight ? 0x475569 : 0xd6d3d1);
    for (const path of this.cfg.paths) {
      for (let i = 0; i < path.length - 1; i++) {
        const [x1, z1] = path[i];
        const [x2, z2] = path[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        const segGeo = new THREE.BoxGeometry(1.15, 0.06, len + 0.9);
        this.geos[`road_${Math.random()}`] = segGeo;
        const seg = new THREE.Mesh(segGeo, roadMat);
        seg.position.set((x1 + x2) / 2, 0.03, (z1 + z2) / 2);
        seg.rotation.y = Math.atan2(x2 - x1, z2 - z1);
        this.scene.add(seg);
      }
    }

    // Central Town Castle (visibly grows with Kingdom Stars!)
    const townGroup = new THREE.Group();
    const wallTier = this.totalStars >= 28 ? 2 : this.totalStars >= 2 ? 1 : 0;
    const keepScale = wallTier === 2 ? 1.35 : wallTier === 1 ? 1.15 : 1.0;

    const baseKeep = new THREE.Mesh(this.geos.box, this._getMat(0xe7e5e4));
    baseKeep.scale.set(2.1 * keepScale, 1.35 * keepScale, 2.1 * keepScale);
    baseKeep.position.y = (1.35 * keepScale) / 2;
    const roof = new THREE.Mesh(this.geos.cone, this._getMat(0xdc2626));
    roof.scale.set(1.9 * keepScale, 1.2 * keepScale, 1.9 * keepScale);
    roof.position.y = 1.35 * keepScale + 0.45;
    townGroup.add(baseKeep, roof);

    if (wallTier >= 1) {
      const wall = new THREE.Mesh(this.geos.box, this._getMat(0x78716c));
      wall.scale.set(3.2, 0.55, 3.2);
      wall.position.y = 0.28;
      townGroup.add(wall);
    }
    this.townGroup = townGroup;
    this.scene.add(townGroup);

    // Marked Build Pads
    const padMat = this._getMat(isNight ? 0x38bdf8 : 0xfacc15);
    for (const pad of this.cfg.pads) {
      const m = new THREE.Mesh(this.geos.pad, padMat);
      m.position.set(pad.x, 0.08, pad.z);
      m.userData = { kind: 'pad', padId: pad.id };
      this.scene.add(m);
      this.padMeshes.push(m);
    }

    // Selection range ring
    this.rangeMesh = new THREE.Mesh(
      this.geos.ring,
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
    );
    this.rangeMesh.rotation.x = -Math.PI / 2;
    this.rangeMesh.position.y = 0.14;
    this.rangeMesh.visible = false;
    this.scene.add(this.rangeMesh);
  }

  pickTapTarget(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets = [...Array.from(this.towerGroups.values()), ...this.padMeshes];
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData?.kind === 'tower' || obj.userData?.kind === 'pad') {
          return obj.userData;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  syncAndRender(sim, selectedTowerId = null) {
    if (this.disposed || !sim) return;

    // 1. Sync Towers
    const liveTowerIds = new Set(sim.towers.map((t) => t.id));
    for (const [id, grp] of this.towerGroups.entries()) {
      if (!liveTowerIds.has(id)) {
        this.scene.remove(grp);
        this.towerGroups.delete(id);
      }
    }

    for (const t of sim.towers) {
      let grp = this.towerGroups.get(t.id);
      if (!grp || grp.userData.level !== t.level) {
        if (grp) this.scene.remove(grp);
        grp = new THREE.Group();
        const def = TOWER_DEFS[t.type];
        const baseColor = Number('0x' + def.color.slice(1));
        const body = new THREE.Mesh(this.geos.cyl, this._getMat(0x57534e));
        body.position.y = 0.45;
        body.scale.set(1, 0.9 + t.level * 0.25, 1);

        const head = new THREE.Mesh(this.geos.turret, this._getMat(baseColor));
        head.position.y = 0.95 + t.level * 0.22;
        head.name = 'turret';

        const cap = new THREE.Mesh(this.geos.cone, this._getMat(0xfef08a));
        cap.scale.set(0.55, 0.45, 0.55);
        cap.position.y = head.position.y + 0.35;

        grp.add(body, head, cap);
        grp.position.set(t.x, 0.1, t.z);
        grp.userData = { kind: 'tower', towerId: t.id, level: t.level };
        this.scene.add(grp);
        this.towerGroups.set(t.id, grp);
      }
      const turret = grp.getObjectByName('turret');
      if (turret) turret.rotation.y = t.yaw;
    }

    // Selected Range Ring
    const selTower = sim.towers.find((t) => t.id === selectedTowerId);
    if (selTower) {
      const spec = TOWER_DEFS[selTower.type].levels[selTower.level - 1];
      const r = spec.range * sim.rangeMult;
      this.rangeMesh.scale.set(r, r, 1);
      this.rangeMesh.position.set(selTower.x, 0.16, selTower.z);
      this.rangeMesh.visible = true;
    } else {
      this.rangeMesh.visible = false;
    }

    // 2. Sync Zombies
    const liveZIds = new Set(sim.zombies.map((z) => z.id));
    for (const [id, grp] of this.zombieGroups.entries()) {
      if (!liveZIds.has(id)) {
        this.scene.remove(grp);
        this.zombieGroups.delete(id);
      }
    }

    for (const z of sim.zombies) {
      let grp = this.zombieGroups.get(z.id);
      const hexNum = Number('0x' + z.color.slice(1));
      if (!grp) {
        grp = new THREE.Group();
        const body = new THREE.Mesh(
          this.geos.box,
          this._getMat(hexNum, z.stealth ? 0.38 : 1)
        );
        body.scale.set(0.58 * z.scale, 0.85 * z.scale, 0.58 * z.scale);
        body.position.y = (0.85 * z.scale) / 2;

        const hpBar = new THREE.Mesh(this.geos.box, this._getMat(0x22c55e));
        hpBar.scale.set(0.8 * z.scale, 0.08, 0.08);
        hpBar.position.y = 0.85 * z.scale + 0.35;
        hpBar.name = 'hpBar';

        grp.add(body, hpBar);
        this.scene.add(grp);
        this.zombieGroups.set(z.id, grp);
      }
      grp.position.set(z.x, 0.08, z.z);
      const hpBar = grp.getObjectByName('hpBar');
      if (hpBar) {
        const ratio = Math.max(0.05, z.hp / z.maxHp);
        hpBar.scale.x = 0.8 * z.scale * ratio;
      }
    }

    // 3. Projectiles (pooled reuse)
    while (this.projMeshes.length < sim.projectiles.length) {
      const m = new THREE.Mesh(this.geos.sphere, this._getMat(0xfde047));
      this.scene.add(m);
      this.projMeshes.push(m);
    }
    for (let i = 0; i < this.projMeshes.length; i++) {
      const m = this.projMeshes[i];
      if (i < sim.projectiles.length) {
        m.visible = true;
        m.position.set(sim.projectiles[i].x, 0.9, sim.projectiles[i].z);
      } else {
        m.visible = false;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    Object.values(this.geos).forEach((g) => g?.dispose?.());
    this.mats.forEach((m) => m?.dispose?.());
    this.rangeMesh?.material?.dispose?.();
    this.renderer.dispose();
  }
}
