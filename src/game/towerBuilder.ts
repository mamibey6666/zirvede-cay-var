import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  createBrickTexture,
  createConcreteTexture,
  createHazardStripeTexture,
  createLabelSprite,
  createRoofTileTexture,
  createSimitTexture,
  createWoodPlankTexture,
} from './textures';

export interface MovingPlatform {
  mesh: THREE.Object3D;
  body: RAPIER.RigidBody;
  basePos: THREE.Vector3;
  axis: 'x' | 'y' | 'z' | 'orbit';
  amplitude: number;
  speed: number;
  phase: number;
  lastPos: THREE.Vector3;
  delta: THREE.Vector3;
}

export interface TowerData {
  root: THREE.Group;
  checkpoints: { y: number; spawn: THREE.Vector3; mesh: THREE.Mesh; activated: boolean; label: string }[];
  movingPlatforms: MovingPlatform[];
  teaSteamPuffs: THREE.Mesh[];
  spinningDecor: { obj: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[];
  ambientSeagulls: { group: THREE.Group; radius: number; y: number; speed: number; angle: number }[];
  goalPos: THREE.Vector3;
  update: (time: number, dt: number) => void;
}

export function buildConstructionTower(world: RAPIER.World): TowerData {
  const root = new THREE.Group();
  const checkpoints: TowerData['checkpoints'] = [];
  const movingPlatforms: MovingPlatform[] = [];
  const teaSteamPuffs: THREE.Mesh[] = [];
  const spinningDecor: TowerData['spinningDecor'] = [];
  const ambientSeagulls: TowerData['ambientSeagulls'] = [];

  // Shared procedural textures
  const hazardTex = createHazardStripeTexture('#facc15', '#1e293b');
  const redHazardTex = createHazardStripeTexture('#ef4444', '#f8fafc');
  const concreteTex = createConcreteTexture();
  const woodTex = createWoodPlankTexture();
  const brickTex = createBrickTexture();
  const simitTex = createSimitTexture();
  const roofTex = createRoofTileTexture();

  // Shared materials
  const matConcrete = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.88, metalness: 0.05 });
  const matWood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.02 });
  const matBrick = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9, metalness: 0.04 });
  const matHazard = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65, metalness: 0.1 });
  const matRedHazard = new THREE.MeshStandardMaterial({ map: redHazardTex, roughness: 0.65, metalness: 0.08 });
  const matSteel = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.75 });
  const matCraneYellow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.35 });
  const matSimit = new THREE.MeshStandardMaterial({ map: simitTex, roughness: 0.72, metalness: 0.05 });
  const matRoof = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85, metalness: 0.05 });
  const matBlueTank = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.15 });
  const matCloud = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95, metalness: 0.0 });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xb45309,
    emissiveIntensity: 0.32,
    roughness: 0.25,
    metalness: 0.85,
  });
  const matMarble = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.12 });
  const matCheckpointOff = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.15,
    roughness: 0.4,
  });

  function addStaticBox(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    material: THREE.Material,
    rotY = 0,
    castShadow = true,
    isCollider = true
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (isCollider) {
      const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0));
      const rbDesc = RAPIER.RigidBodyDesc.fixed()
        .setTranslation(x, y, z)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
      const body = world.createRigidBody(rbDesc);
      const col = RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(0.85);
      world.createCollider(col, body);
    }
    return mesh;
  }

  function addMovingBox(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    material: THREE.Material,
    axis: MovingPlatform['axis'],
    amplitude: number,
    speed: number,
    phase = 0
  ): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z)
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(0.95), body);

    movingPlatforms.push({
      mesh,
      body,
      basePos: new THREE.Vector3(x, y, z),
      axis,
      amplitude,
      speed,
      phase,
      lastPos: new THREE.Vector3(x, y, z),
      delta: new THREE.Vector3(),
    });
  }

  function addScaffoldPole(x: number, y1: number, y2: number, z: number): void {
    const h = y2 - y1;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h, 8), matSteel);
    pole.position.set(x, (y1 + y2) / 2, z);
    root.add(pole);
  }

  function addBarrier(x: number, y: number, z: number, rotY = 0): void {
    const g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.25), matRedHazard);
    bar.position.y = 0.72;
    g.add(bar);
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.35), matSteel);
    leg1.position.set(-0.85, 0.32, 0);
    g.add(leg1);
    const leg2 = leg1.clone();
    leg2.position.x = 0.85;
    g.add(leg2);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    root.add(g);
  }

  function addTrafficCone(x: number, y: number, z: number): void {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.08, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    base.position.y = 0.04;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.68, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
    );
    cone.position.y = 0.4;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.145, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc })
    );
    band.position.y = 0.42;
    g.add(base, cone, band);
    g.position.set(x, y, z);
    root.add(g);
  }

  function addSimitRing(x: number, y: number, z: number, radius: number, tube: number, collider = true): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 14, 28), matSimit);
    mesh.position.set(x, y, z);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (collider) {
      // Simit içi de yürünebilir olsun diye şeffaf sağlam disk collider
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
      world.createCollider(RAPIER.ColliderDesc.cylinder(tube * 0.85, radius + tube * 0.7).setFriction(0.88), body);
      // İç delik görünümü (koyu gölge diski)
      const filler = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - tube * 0.3, radius - tube * 0.3, tube * 0.35, 18),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, opacity: 0.32, transparent: true })
      );
      mesh.add(filler);
      filler.rotation.x = Math.PI / 2;
    }
    return mesh;
  }

  function addCheckpointPlatform(index: number, x: number, y: number, z: number, label: string): void {
    addStaticBox(x, y, z, 8.5, 0.9, 8.5, index === 0 ? matConcrete : matGold, 0, true, true);
    // Uyarı şeritli bordürler
    addStaticBox(x, y + 0.08, z + 4.05, 8.5, 0.78, 0.45, matHazard, 0, false, false);
    addStaticBox(x, y + 0.08, z - 4.05, 8.5, 0.78, 0.45, matHazard, 0, false, false);

    // Checkpoint bayrağı / ışıklı totem
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.8, 10), matSteel);
    pole.position.set(x + 3.2, y + 2.3, z - 3.0);
    root.add(pole);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      matCheckpointOff.clone()
    );
    orb.position.set(x + 3.2, y + 4.35, z - 3.0);
    root.add(orb);
    spinningDecor.push({ obj: orb, speed: 1.8, axis: 'y' });

    const lbl = createLabelSprite(label, 'rgba(15,23,42,0.88)', index === 0 ? '#facc15' : '#38bdf8');
    lbl.position.set(x + 3.2, y + 5.7, z - 3.0);
    lbl.scale.set(5.4, 1.3, 1);
    root.add(lbl);

    checkpoints.push({
      y,
      spawn: new THREE.Vector3(x, y + 2.0, z),
      mesh: orb,
      activated: index === 0,
      label,
    });
  }

  function addSeagull(radius: number, y: number, speed: number, angle: number): void {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.35, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc })
    );
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0 });
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.42), wingMat);
    leftWing.position.set(-0.7, 0.1, 0);
    const rightWing = leftWing.clone();
    rightWing.position.x = 0.7;
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0xf97316 })
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0, 0.56);
    g.add(body, leftWing, rightWing, beak);
    root.add(g);
    ambientSeagulls.push({ group: g, radius, y, speed, angle });
  }

  // ─── ZEMİN VE UZAK ŞEHİR SİLÜETİ ────────────────────────────────────
  const groundMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(85, 95, 2, 32),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 })
  );
  groundMesh.position.set(0, -1.6, 0);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Mahalle / Şehir apartman silüetleri (dekoratif, düşük poligon)
  const buildingColors = [0x475569, 0x64748b, 0x7c2d12, 0x1e3a5f, 0x6b7280, 0x92400e];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    const dist = 29 + (i % 4) * 11;
    const bw = 5 + (i % 3) * 2.5;
    const bh = 8 + ((i * 7) % 19);
    const bMat = new THREE.MeshStandardMaterial({
      color: buildingColors[i % buildingColors.length],
      roughness: 0.9,
    });
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), bMat);
    b.position.set(Math.cos(ang) * dist, bh / 2 - 1, Math.sin(ang) * dist);
    root.add(b);
    // Küçük sarı pencere şeritleri
    if (i % 2 === 0) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.6, 0.8, bw + 0.12),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.28,
        })
      );
      win.position.set(b.position.x, b.position.y + bh * 0.18, b.position.z);
      root.add(win);
    }
  }

  // Dev arka plan kule vinci
  const craneBaseX = -15.5;
  const craneBaseZ = -13.5;
  const craneMast = new THREE.Mesh(new THREE.BoxGeometry(1.8, 72, 1.8), matCraneYellow);
  craneMast.position.set(craneBaseX, 35, craneBaseZ);
  root.add(craneMast);
  const craneArmGroup = new THREE.Group();
  craneArmGroup.position.set(craneBaseX, 71, craneBaseZ);
  const craneJib = new THREE.Mesh(new THREE.BoxGeometry(34, 1.6, 1.6), matCraneYellow);
  craneJib.position.set(9, 0, 0);
  const craneCounter = new THREE.Mesh(new THREE.BoxGeometry(4, 2.2, 2.2), matConcrete);
  craneCounter.position.set(-7, 0.2, 0);
  const craneCab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3, 2.8), matHazard);
  craneCab.position.set(0, -1.6, 0);
  craneArmGroup.add(craneJib, craneCounter, craneCab);
  root.add(craneArmGroup);
  spinningDecor.push({ obj: craneArmGroup, speed: 0.08, axis: 'y' });

  // ─── 0m – BAŞLANGIÇ PLAZASI (ŞANTİYE) ───────────────────────────────
  addCheckpointPlatform(0, 0, 0, 0, 'BAŞLANGIÇ 0m');
  addStaticBox(0, -0.05, 0, 14, 0.8, 14, matConcrete, 0, false, true);
  addBarrier(-5.2, 0.35, 5.5, 0.2);
  addBarrier(5.2, 0.35, 5.5, -0.2);
  addTrafficCone(-4.5, 0.35, -3.5);
  addTrafficCone(4.5, 0.35, 3.8);
  addTrafficCone(-5.8, 0.35, 1.0);
  const startSign = createLabelSprite('☕ ZİRVEDE ÇAY VAR! (100m)', 'rgba(180,83,9,0.94)', '#fef3c7');
  startSign.position.set(0, 5.5, -8.5);
  startSign.scale.set(6.4, 1.38, 1);
  root.add(startSign);

  // ─── SPİRAL KULE YOLU (0m → 100m) ───────────────────────────────────
  // İlk adım oyuncunun tam önünde (-Z yönünde) başlasın ki kamera hiç kapanmasın
  let curY = 0;
  let curAngle = -Math.PI / 2 - 0.45;

  // KAT 1: 0m → 25m — Mahalle Şantiyesi (İskeleler, briketler, ahşap kalaslar)
  const layer1Steps = 14;
  for (let i = 1; i <= layer1Steps; i++) {
    curAngle += 0.48;
    curY += 1.78;
    const radius = 8.4 + Math.sin(i * 0.9) * 0.9;
    const x = Math.cos(curAngle) * radius;
    const z = Math.sin(curAngle) * radius;
    const isBrick = i % 3 === 0;
    const isWide = i % 4 === 0;
    const sx = isWide ? 4.8 : 3.9;
    const sz = isWide ? 4.2 : 3.4;

    addStaticBox(x, curY, z, sx, 0.65, sz, isBrick ? matBrick : matWood, -curAngle, true, true);

    if (i % 2 === 0) {
      addScaffoldPole(x + sx * 0.38, curY - 4.5, curY + 0.3, z + sz * 0.35);
      addScaffoldPole(x - sx * 0.38, curY - 4.5, curY + 0.3, z - sz * 0.35);
    }
    if (i % 5 === 0) {
      addTrafficCone(x + 1.1, curY + 0.33, z);
    }
  }

  // CHECKPOINT 1 (25m)
  const cp1Angle = curAngle + 0.45;
  const cp1Y = 25.0;
  const cp1X = Math.cos(cp1Angle) * 7.8;
  const cp1Z = Math.sin(cp1Angle) * 7.8;
  addCheckpointPlatform(1, cp1X, cp1Y, cp1Z, 'KAT 2 · 25m ✓');
  curAngle = cp1Angle;
  curY = cp1Y;

  // KAT 2: 25m → 50m — Vinç & Dev Simit Köprüleri
  const layer2Steps = 13;
  for (let i = 1; i <= layer2Steps; i++) {
    curAngle += 0.52;
    curY += 1.9;
    const radius = 8.2 + Math.cos(i * 0.7) * 1.1;
    const x = Math.cos(curAngle) * radius;
    const z = Math.sin(curAngle) * radius;

    if (i % 4 === 0) {
      // Dev Susamlı Simit Platform!
      const ring = addSimitRing(x, curY, z, 2.35, 0.68, true);
      spinningDecor.push({ obj: ring, speed: 0.45 * (i % 8 === 0 ? 1 : -1), axis: 'z' });
    } else if (i % 3 === 0) {
      // Hareketli vinç çelik kirişi!
      addMovingBox(x, curY, z, 4.4, 0.65, 2.7, matCraneYellow, i % 2 === 0 ? 'x' : 'z', 1.85, 1.05, i * 0.9);
    } else {
      // İskele ahşap kalas
      addStaticBox(x, curY, z, 4.1, 0.55, 3.0, i % 2 === 0 ? matHazard : matWood, -curAngle + 0.1, true, true);
    }
  }

  // CHECKPOINT 2 (50m)
  const cp2Angle = curAngle + 0.46;
  const cp2Y = 50.0;
  const cp2X = Math.cos(cp2Angle) * 7.6;
  const cp2Z = Math.sin(cp2Angle) * 7.6;
  addCheckpointPlatform(2, cp2X, cp2Y, cp2Z, 'KAT 3 · 50m ✓');
  curAngle = cp2Angle;
  curY = cp2Y;

  // KAT 3: 50m → 75m — Gökdelen Çatıları & Martı Yuvaları
  const layer3Steps = 13;
  for (let i = 1; i <= layer3Steps; i++) {
    curAngle += 0.54;
    curY += 1.9;
    const radius = 7.9 + Math.sin(i * 1.1) * 1.0;
    const x = Math.cos(curAngle) * radius;
    const z = Math.sin(curAngle) * radius;

    if (i % 4 === 0) {
      // Mavi çatı su deposu platformu
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1.8, 16), matBlueTank);
      tank.position.set(x, curY - 0.6, z);
      tank.castShadow = true;
      tank.receiveShadow = true;
      root.add(tank);
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, curY - 0.6, z));
      world.createCollider(RAPIER.ColliderDesc.cylinder(0.9, 2.15).setFriction(0.85), body);
    } else if (i % 3 === 0) {
      // Dikey hareket eden inşaat asansörü
      addMovingBox(x, curY, z, 3.8, 0.55, 3.4, matSteel, 'y', 1.35, 1.25, i * 1.1);
    } else {
      // Kiremitli çatı parçası + küçük baca/klima
      addStaticBox(x, curY, z, 3.9, 0.72, 3.3, matRoof, -curAngle, true, true);
      if (i % 2 === 1) {
        const ac = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.7, 0.5),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
        );
        ac.position.set(x + 1.2, curY + 0.68, z - 0.9);
        root.add(ac);
      }
    }
  }

  // CHECKPOINT 3 (75m)
  const cp3Angle = curAngle + 0.45;
  const cp3Y = 75.0;
  const cp3X = Math.cos(cp3Angle) * 7.2;
  const cp3Z = Math.sin(cp3Angle) * 7.2;
  addCheckpointPlatform(3, cp3X, cp3Y, cp3Z, 'SON KAT · 75m 🔥');
  curAngle = cp3Angle;
  curY = cp3Y;

  // KAT 4: 75m → 100m — Bulutlar & Zirve
  const layer4Steps = 12;
  for (let i = 1; i <= layer4Steps; i++) {
    curAngle += 0.52;
    curY += 1.98;
    const radius = Math.max(3.6, 6.8 - i * 0.25);
    const x = Math.cos(curAngle) * radius;
    const z = Math.sin(curAngle) * radius;

    if (i % 3 === 0) {
      // Hareketli bulut platformu
      addMovingBox(x, curY, z, 3.9, 0.8, 3.5, matCloud, i % 2 === 0 ? 'x' : 'z', 1.6, 1.15, i * 0.7);
    } else if (i % 4 === 0) {
      addSimitRing(x, curY, z, 2.2, 0.62, true);
    } else {
      addStaticBox(x, curY, z, 3.8, 0.75, 3.4, i % 2 === 0 ? matMarble : matGold, -curAngle, true, true);
    }
  }

  // ─── 100m ZİRVE PLATFORMU: DEV İNCE BELLİ ÇAY BARDAĞI & ÇEYREK ALTIN ──
  const summitY = 100.0;
  const goalPos = new THREE.Vector3(0, summitY + 2.2, 0);

  // Altın + mermer yuvarlak zirve platformu
  const summitMesh = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.2, 1.4, 32), matMarble);
  summitMesh.position.set(0, summitY - 0.5, 0);
  summitMesh.receiveShadow = true;
  summitMesh.castShadow = true;
  root.add(summitMesh);

  const summitBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, summitY - 0.5, 0));
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.7, 7.25).setFriction(0.9), summitBody);

  const summitRim = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.28, 12, 48), matGold);
  summitRim.position.set(0, summitY + 0.18, 0);
  summitRim.rotation.x = Math.PI / 2;
  root.add(summitRim);

  // Dev kırmızı-beyaz çay tabağı
  const saucer = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 2.2, 0.35, 28),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
  );
  saucer.position.set(0, summitY + 0.38, 0);
  const saucerStripe = new THREE.Mesh(
    new THREE.TorusGeometry(3.0, 0.1, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 })
  );
  saucerStripe.rotation.x = Math.PI / 2;
  saucerStripe.position.y = 0.16;
  saucer.add(saucerStripe);
  root.add(saucer);

  // Dev İnce Belli Çay Bardağı (LatheGeometry ile gerçek form!)
  const glassPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.05, 0.0),
    new THREE.Vector2(1.22, 0.8),
    new THREE.Vector2(0.84, 1.95), // ince bel
    new THREE.Vector2(1.38, 3.3),
    new THREE.Vector2(1.48, 3.6),
    new THREE.Vector2(1.36, 3.6),
  ];
  const glassGeo = new THREE.LatheGeometry(glassPoints, 28);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    roughness: 0.08,
    metalness: 0.1,
  });
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.set(0, summitY + 0.55, 0);
  root.add(glassMesh);

  // İçindeki tavşan kanı çay
  const teaPoints = [
    new THREE.Vector2(0.0, 0.08),
    new THREE.Vector2(0.95, 0.08),
    new THREE.Vector2(1.1, 0.8),
    new THREE.Vector2(0.75, 1.95),
    new THREE.Vector2(1.22, 3.05),
    new THREE.Vector2(0.0, 3.05),
  ];
  const teaGeo = new THREE.LatheGeometry(teaPoints, 24);
  const teaMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.35,
    roughness: 0.12,
  });
  const teaMesh = new THREE.Mesh(teaGeo, teaMat);
  teaMesh.position.set(0, summitY + 0.55, 0);
  root.add(teaMesh);

  // Buhar baloncukları
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.45 + Math.random() * 0.25, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.48, roughness: 1 })
    );
    puff.position.set((Math.random() - 0.5) * 1.2, summitY + 4.4 + i * 0.8, (Math.random() - 0.5) * 1.2);
    puff.userData = { baseOffset: i / 6, baseX: puff.position.x, baseZ: puff.position.z };
    root.add(puff);
    teaSteamPuffs.push(puff);
  }

  // Dönen Dev Çeyrek Altın
  const coinGroup = new THREE.Group();
  const coinDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.22, 24), matGold);
  coinDisc.rotation.z = Math.PI / 2;
  coinGroup.add(coinDisc);
  coinGroup.position.set(3.9, summitY + 3.2, -1.8);
  root.add(coinGroup);
  spinningDecor.push({ obj: coinGroup, speed: 2.2, axis: 'y' });

  const summitLabel = createLabelSprite('🏆 ZİRVE · ÇAY & ÇEYREK ALTIN!', 'rgba(153,27,27,0.92)', '#fde047');
  summitLabel.position.set(0, summitY + 7.2, 0);
  summitLabel.scale.set(9.2, 2.2, 1);
  root.add(summitLabel);

  // Dekoratif yüzen bulut kümeleri (55m - 108m)
  for (let i = 0; i < 20; i++) {
    const cg = new THREE.Group();
    const parts = 3 + (i % 3);
    for (let p = 0; p < parts; p++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8 + Math.random() * 1.6, 0), matCloud);
      puff.position.set((p - 1) * 1.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.4);
      cg.add(puff);
    }
    const ang = (i / 20) * Math.PI * 2;
    const dist = 16 + (i % 3) * 8;
    cg.position.set(Math.cos(ang) * dist, 52 + (i % 6) * 10, Math.sin(ang) * dist);
    root.add(cg);
  }

  // Dekoratif uçan martılar (3. kat ve üstü)
  for (let i = 0; i < 7; i++) {
    addSeagull(11 + (i % 3) * 4, 48 + i * 7.5, 0.55 + (i % 3) * 0.2, i * 1.1);
  }

  // Güncelleme fonksiyonu
  const update = (time: number, dt: number): void => {
    for (const mp of movingPlatforms) {
      const s = Math.sin(time * mp.speed + mp.phase) * mp.amplitude;
      let nx = mp.basePos.x;
      let ny = mp.basePos.y;
      let nz = mp.basePos.z;
      if (mp.axis === 'x') nx += s;
      else if (mp.axis === 'y') ny += s;
      else if (mp.axis === 'z') nz += s;
      else if (mp.axis === 'orbit') {
        nx += Math.cos(time * mp.speed + mp.phase) * mp.amplitude;
        nz += Math.sin(time * mp.speed + mp.phase) * mp.amplitude;
      }

      mp.delta.set(nx - mp.lastPos.x, ny - mp.lastPos.y, nz - mp.lastPos.z);
      mp.lastPos.set(nx, ny, nz);
      mp.mesh.position.set(nx, ny, nz);
      mp.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    }

    for (const sd of spinningDecor) {
      if (sd.axis === 'x') sd.obj.rotation.x += sd.speed * dt;
      else if (sd.axis === 'y') sd.obj.rotation.y += sd.speed * dt;
      else sd.obj.rotation.z += sd.speed * dt;
    }

    for (const g of ambientSeagulls) {
      g.angle += g.speed * dt;
      const gx = Math.cos(g.angle) * g.radius;
      const gz = Math.sin(g.angle) * g.radius;
      const gy = g.y + Math.sin(time * 2.5 + g.angle) * 0.8;
      g.group.position.set(gx, gy, gz);
      g.group.rotation.y = -g.angle;
      const flap = Math.sin(time * 9 + g.angle * 3) * 0.45;
      if (g.group.children[1]) g.group.children[1].rotation.z = flap;
      if (g.group.children[2]) g.group.children[2].rotation.z = -flap;
    }

    for (const puff of teaSteamPuffs) {
      const p = ((time * 0.42 + (puff.userData.baseOffset as number)) % 1);
      puff.position.y = summitY + 4.0 + p * 4.4;
      puff.position.x = (puff.userData.baseX as number) + Math.sin(time * 2 + p * 5) * 0.45;
      const scale = 0.7 + p * 0.9;
      puff.scale.setScalar(scale);
      (puff.material as THREE.MeshStandardMaterial).opacity = (1 - p) * 0.52;
    }
  };

  return {
    root,
    checkpoints,
    movingPlatforms,
    teaSteamPuffs,
    spinningDecor,
    ambientSeagulls,
    goalPos,
    update,
  };
}
