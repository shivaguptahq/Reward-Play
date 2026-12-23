import * as THREE from 'three';

export class MazeEscapeScene3D {
  constructor(canvas, levelCfg) {
    this.canvas = canvas;
    this.cfg = levelCfg;
    this.disposed = false;

    const theme = levelCfg.theme;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(theme.bgHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.065);

    const w = Math.max(300, canvas.clientWidth || 360);
    const h = Math.max(300, canvas.clientHeight || 420);
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.3, 60);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);

    // Ambient moon/corridor light + dynamic amber player flashlight!
    const amb = new THREE.AmbientLight(0x93c5fd, 0.55);
    this.scene.add(amb);

    this.flashlight = new THREE.PointLight(0xfbbf24, 2.4, 9.5);
    this.flashlight.position.set(1.5, 2.2, 1.5);
    this.scene.add(this.flashlight);

    this.geos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      player: new THREE.CylinderGeometry(0.28, 0.32, 0.9, 10),
      key: new THREE.OctahedronGeometry(0.26, 0),
      cone: new THREE.ConeGeometry(1.6, 3.2, 14, 1, true),
      spike: new THREE.ConeGeometry(0.18, 0.55, 5),
    };
    this.wallMatSolid = new THREE.MeshLambertMaterial({ color: theme.wallHex });
    this.wallMatFaded = new THREE.MeshLambertMaterial({
      color: theme.wallHex,
      transparent: true,
      opacity: 0.24,
    });
    this.mats = new Map();
    this.wallMeshes = [];
    this.keyMeshes = new Map();
    this.switchMeshes = new Map();
    this.fileMeshes = new Map();
    this.itemMeshes = new Map();
    this.enemyGroups = new Map();
    this.spikeMeshes = new Map();

    this._buildWorld(theme);
  }

  _getMat(hex, opacity = 1) {
    const k = `${hex}_${opacity}`;
    if (!this.mats.has(k)) {
      this.mats.set(
        k,
        new THREE.MeshLambertMaterial({
          color: hex,
          transparent: opacity < 1,
          opacity,
        })
      );
    }
    return this.mats.get(k);
  }

  resize() {
    if (this.disposed || !this.canvas) return;
    const w = Math.max(300, this.canvas.clientWidth || 360);
    const h = Math.max(300, this.canvas.clientHeight || 420);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _buildWorld(theme) {
    const S = this.cfg.size;
    // Floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(S, 0.2, S),
      this._getMat(theme.floorHex)
    );
    this.geos.floor = floor.geometry;
    floor.position.set(S / 2, -0.1, S / 2);
    this.scene.add(floor);

    // Walls (stored for dynamic camera occlusion fading)
    for (let z = 0; z < S; z++) {
      for (let x = 0; x < S; x++) {
        if (this.cfg.grid[z * S + x] === 1) {
          const m = new THREE.Mesh(this.geos.box, this.wallMatSolid);
          m.scale.set(1, 1.55, 1);
          m.position.set(x + 0.5, 0.77, z + 0.5);
          m.userData = { gx: x + 0.5, gz: z + 0.5 };
          this.scene.add(m);
          this.wallMeshes.push(m);
        }
      }
    }

    // Guided floor arrows for Level 1 (Section 12C)
    if (this.cfg.guided) {
      for (let i = 1; i <= 3; i++) {
        const arrow = new THREE.Mesh(this.geos.box, this._getMat(0xfde047));
        arrow.scale.set(0.35, 0.04, 0.35);
        arrow.position.set(this.cfg.start.x + 0.5 + i * 0.8, 0.03, this.cfg.start.z + 0.5);
        this.scene.add(arrow);
      }
    }

    // Player character
    const pGrp = new THREE.Group();
    const pBody = new THREE.Mesh(this.geos.player, this._getMat(0x38bdf8));
    pBody.position.y = 0.45;
    const pHat = new THREE.Mesh(this.geos.box, this._getMat(0xfbbf24));
    pHat.scale.set(0.35, 0.16, 0.42);
    pHat.position.set(0, 0.92, 0.1);
    pGrp.add(pBody, pHat);
    this.playerGroup = pGrp;
    this.scene.add(pGrp);

    // Exit portal beacon
    this.exitMesh = new THREE.Mesh(this.geos.box, this._getMat(0xef4444, 0.85));
    this.exitMesh.scale.set(0.85, 1.8, 0.85);
    this.exitMesh.position.set(this.cfg.exit.x + 0.5, 0.9, this.cfg.exit.z + 0.5);
    this.scene.add(this.exitMesh);

    // Collectibles
    for (const k of this.cfg.keys) {
      const m = new THREE.Mesh(this.geos.key, this._getMat(0xfacc15));
      m.position.set(k.x + 0.5, 0.55, k.z + 0.5);
      this.scene.add(m);
      this.keyMeshes.set(k.id, m);
    }
    for (const sw of this.cfg.switches) {
      const m = new THREE.Mesh(this.geos.box, this._getMat(0xf97316));
      m.scale.set(0.45, 0.8, 0.45);
      m.position.set(sw.x + 0.5, 0.4, sw.z + 0.5);
      this.scene.add(m);
      this.switchMeshes.set(sw.id, m);
    }
    for (const f of this.cfg.files) {
      const m = new THREE.Mesh(this.geos.box, this._getMat(0x60a5fa));
      m.scale.set(0.38, 0.12, 0.48);
      m.position.set(f.x + 0.5, 0.35, f.z + 0.5);
      this.scene.add(m);
      this.fileMeshes.set(f.id, m);
    }
    for (const it of this.cfg.items) {
      const m = new THREE.Mesh(this.geos.key, this._getMat(0x34d399));
      m.position.set(it.x + 0.5, 0.48, it.z + 0.5);
      this.scene.add(m);
      this.itemMeshes.set(it.id, m);
    }
    for (const sp of this.cfg.spikes) {
      const m = new THREE.Mesh(this.geos.spike, this._getMat(0xef4444));
      m.position.set(sp.x + 0.5, 0.1, sp.z + 0.5);
      this.scene.add(m);
      this.spikeMeshes.set(sp.id, m);
    }
  }

  syncAndRender(sim, tNow) {
    if (this.disposed || !sim) return;

    // Player & flashlight
    const p = sim.player;
    this.playerGroup.position.set(p.x, 0, p.z);
    this.playerGroup.rotation.y = p.yaw;
    this.flashlight.position.set(p.x, 2.3, p.z);
    this.flashlight.distance = p.batteryUntil > sim.elapsedSec ? 15 : 9.5;
    this.flashlight.intensity = p.batteryUntil > sim.elapsedSec ? 3.4 : 2.3;

    // Camera positioned above and slightly behind player
    const camX = p.x;
    const camY = 7.4;
    const camZ = p.z + 5.1;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(p.x, 0.35, p.z);

    // Fade blocking walls directly in front of player along camera sightline!
    for (const wm of this.wallMeshes) {
      const dx = Math.abs(wm.userData.gx - p.x);
      const dz = wm.userData.gz - p.z;
      const blocksView = dx < 1.35 && dz > 0.2 && dz < 4.6;
      wm.material = blocksView ? this.wallMatFaded : this.wallMatSolid;
    }

    // Animate collectibles & exit portal color
    const bob = Math.sin(tNow * 0.004) * 0.12;
    sim.keys.forEach((k) => {
      const m = this.keyMeshes.get(k.id);
      if (m) {
        m.visible = !k.collected;
        m.rotation.y += 0.04;
        m.position.y = 0.55 + bob;
      }
    });
    sim.switches.forEach((sw) => {
      const m = this.switchMeshes.get(sw.id);
      if (m) m.material = this._getMat(sw.active ? 0x22c55e : 0xf97316);
    });
    sim.files.forEach((f) => {
      const m = this.fileMeshes.get(f.id);
      if (m) m.visible = !f.collected;
    });
    sim.items.forEach((it) => {
      const m = this.itemMeshes.get(it.id);
      if (m) {
        m.visible = !it.collected;
        m.rotation.y -= 0.035;
      }
    });
    sim.spikes.forEach((sp) => {
      const m = this.spikeMeshes.get(sp.id);
      if (m) {
        m.position.y = sp.active ? 0.32 : sp.warning ? 0.14 : -0.15;
      }
    });

    this.exitMesh.material = this._getMat(sim.allObjectivesReady() ? 0x22c55e : 0xef4444, 0.85);

    // Sync Enemies + ground vision cones
    const liveIds = new Set(sim.enemies.map((e) => e.id));
    for (const [id, g] of this.enemyGroups.entries()) {
      if (!liveIds.has(id)) {
        this.scene.remove(g);
        this.enemyGroups.delete(id);
      }
    }

    for (const e of sim.enemies) {
      let grp = this.enemyGroups.get(e.id);
      if (!grp) {
        grp = new THREE.Group();
        const hex =
          e.type === 'warden'
            ? 0x7e22ce
            : e.type === 'chaser'
            ? 0xef4444
            : e.type === 'listener'
            ? 0xf59e0b
            : e.type === 'runner'
            ? 0xfacc15
            : 0x84cc16;
        const body = new THREE.Mesh(this.geos.player, this._getMat(hex));
        body.scale.set(e.type === 'warden' ? 1.45 : 1, e.type === 'warden' ? 1.35 : 1, e.type === 'warden' ? 1.45 : 1);
        body.position.y = 0.5;

        const cone = new THREE.Mesh(
          this.geos.cone,
          new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
        );
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, 0.08, 1.8);
        cone.name = 'cone';

        const stateDot = new THREE.Mesh(this.geos.box, this._getMat(0xfacc15));
        stateDot.scale.set(0.24, 0.24, 0.24);
        stateDot.position.y = 1.45;
        stateDot.name = 'stateDot';

        grp.add(body, cone, stateDot);
        this.scene.add(grp);
        this.enemyGroups.set(e.id, grp);
      }

      grp.position.set(e.x, 0, e.z);
      grp.rotation.y = e.yaw;
      const dot = grp.getObjectByName('stateDot');
      if (dot) {
        dot.visible = e.state === 'chase' || e.state === 'suspicious' || e.state === 'search';
        dot.material = this._getMat(e.state === 'chase' ? 0xef4444 : 0xfacc15);
      }
      const cone = grp.getObjectByName('cone');
      if (cone) {
        cone.visible = e.state !== 'sleep' && e.frozenUntil <= sim.elapsedSec;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    Object.values(this.geos).forEach((g) => g?.dispose?.());
    this.wallMatSolid?.dispose?.();
    this.wallMatFaded?.dispose?.();
    this.mats.forEach((m) => m?.dispose?.());
    this.enemyGroups.forEach((g) => {
      const cone = g.getObjectByName('cone');
      cone?.material?.dispose?.();
    });
    this.renderer.dispose();
  }
}
