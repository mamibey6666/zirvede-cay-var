import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  ActiveEffectStatus,
  ChaosEffectId,
  ConnectionStatus,
  FeedItem,
  GameStateSnapshot,
  LeaderboardEntry,
  TriggerEffectPayload,
} from '../shared/types';
import { CHAOS_EFFECTS, getLayerForHeight, TOWER_TARGET_HEIGHT } from '../shared/effects';
import { audioEngine } from './audio';
import { buildConstructionTower, TowerData } from './towerBuilder';
import { createSantiyeUstasiRig, PlayerRig } from './playerController';
import { createConcreteTexture, createSimitTexture, createTntTexture, createWoodPlankTexture } from './textures';

interface PlacedBlock {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  isGold: boolean;
  createdAt: number;
}

interface ActiveProp {
  kind: 'tnt' | 'simit' | 'beton' | 'meteor' | 'marti';
  mesh: THREE.Object3D;
  body?: RAPIER.RigidBody;
  vel?: THREE.Vector3;
  spawnTime: number;
  fuseSec: number;
  exploded: boolean;
  intensity: number;
  username: string;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  spin: THREE.Vector3;
}

export class ZirvedeCayEngine {
  private container: HTMLElement;
  private onState: (snapshot: GameStateSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private world!: RAPIER.World;
  private tower!: TowerData;
  private playerRig!: PlayerRig;
  private playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  private previewBlock!: THREE.Mesh;

  // Shared prop textures/materials
  private matWoodBlock!: THREE.MeshStandardMaterial;
  private matGoldBlock!: THREE.MeshStandardMaterial;
  private matTnt!: THREE.MeshStandardMaterial;
  private matSimit!: THREE.MeshStandardMaterial;
  private matBeton!: THREE.MeshStandardMaterial;

  // Loop & lifecycle
  private rafId: number | null = null;
  private running = false;
  private initialized = false;
  private simTime = 0;
  private lastFrameMs = 0;
  private stateEmitAccum = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Controls
  private keys = new Set<string>();
  private cameraYaw = 0; // radians, 0 = looking -Z
  private cameraPitch = 0.34;
  private isDraggingCam = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private dashCooldown = 0;
  private dashTimer = 0;
  private dashDir = new THREE.Vector3();
  private playerFacingYaw = 0;
  private tumbleAmount = 0;
  private screenShake = 0;
  private grounded = false;

  // Game progression
  private blocksLeft = 18;
  private maxHeight = 0;
  private currentCheckpointIdx = 0;
  private falls = 0;
  private elapsedSec = 0;
  private bestTimeSec: number | null = null;
  private victory = false;
  private placedBlocks: PlacedBlock[] = [];
  private activeProps: ActiveProp[] = [];
  private particles: Particle[] = [];

  // Active timed effects
  private activeTimers = new Map<ChaosEffectId, { remaining: number; total: number; by: string }>();
  private windTargetX = 0;
  private currentWindX = 0;
  private gravityScale = 1.0;

  // Telemetry & social
  private helpTotal = 0;
  private sabotageTotal = 0;
  private likeAccumulator = 0;
  private totalLikes = 0;
  private totalGifts = 0;
  private totalComments = 0;
  private feed: FeedItem[] = [];
  private leaderboard = new Map<string, LeaderboardEntry>();
  private connectionStatus: ConnectionStatus = { state: 'disconnected', message: 'Bağlı değil (Simülatör hazır)' };
  private connectedUsername = '';
  private aspectMode: '9:16' | '16:9' = '9:16';
  private overlayMinimal = false;
  private elevatorBoostTimer = 0;
  private skyColorA = new THREE.Color(0x7dd3fc);
  private skyColorB = new THREE.Color(0x38bdf8);
  private skyColorC = new THREE.Color(0x1e1b4b);

  constructor(container: HTMLElement, onState: (snapshot: GameStateSnapshot) => void) {
    this.container = container;
    this.onState = onState;
    try {
      const saved = localStorage.getItem('zcv_best_time');
      if (saved) this.bestTimeSec = Number(saved);
    } catch {
      // ignore
    }
  }

  public async init(): Promise<void> {
    if (this.initialized) return;

    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -24.0, z: 0 });

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.011);

    // Camera
    this.camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.2, 260);
    this.handleResize();

    // Lighting — sıcak gün ışığı + gökyüzü yarıküre
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x92400e, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.85);
    sun.position.set(28, 68, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 170;
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0xfbbf24, 0.55);
    rimLight.position.set(-22, 42, -26);
    this.scene.add(rimLight);

    // Materials
    this.matWoodBlock = new THREE.MeshStandardMaterial({
      map: createWoodPlankTexture(),
      roughness: 0.72,
    });
    this.matGoldBlock = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.8,
    });
    this.matTnt = new THREE.MeshStandardMaterial({ map: createTntTexture(), roughness: 0.55 });
    this.matSimit = new THREE.MeshStandardMaterial({ map: createSimitTexture(), roughness: 0.7 });
    this.matBeton = new THREE.MeshStandardMaterial({ map: createConcreteTexture(), roughness: 0.88 });

    // Tower
    this.tower = buildConstructionTower(this.world);
    this.scene.add(this.tower.root);

    // Player rig + physics body
    this.playerRig = createSantiyeUstasiRig();
    this.scene.add(this.playerRig.group);

    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 1.55, 2.2)
      .lockRotations()
      .setLinearDamping(1.2);
    this.playerBody = this.world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(0.45, 0.42).setFriction(0.0).setRestitution(0.0);
    this.playerCollider = this.world.createCollider(colDesc, this.playerBody);

    // Ghost preview block for hybrid bridge building
    this.previewBlock = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.45, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.36, wireframe: false })
    );
    const previewWire = new THREE.Mesh(
      new THREE.BoxGeometry(2.54, 0.48, 2.54),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, wireframe: true })
    );
    this.previewBlock.add(previewWire);
    this.scene.add(this.previewBlock);

    // Event bindings
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.initialized = true;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.emitState();
    this.loop(this.lastFrameMs);
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
    this.resizeObserver?.disconnect();
    if (this.renderer && this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
      this.renderer.dispose();
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    const code = e.code;
    this.keys.add(code);
    audioEngine.unlock();

    if (code === 'Space') {
      e.preventDefault();
      this.jumpBufferTimer = 0.14;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      this.tryDash();
    }
    if (code === 'KeyE' || code === 'KeyF' || code === 'KeyB') {
      this.placeBlock();
    }
    if (code === 'KeyR') {
      this.respawnAtCheckpoint(false);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent): void => {
    audioEngine.unlock();
    if (e.button === 2) {
      this.placeBlock();
      return;
    }
    if (e.button === 0) {
      this.isDraggingCam = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.isDraggingCam) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.cameraYaw -= dx * 0.0065;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0045, 0.14, 0.85);
  };

  private onMouseUp = (): void => {
    this.isDraggingCam = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
      this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    }
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
  }

  public handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(200, this.container.clientWidth);
    const h = Math.max(200, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    // Dikey 9:16 ekranda daha geniş FOV ki kule ve kaos rahat sığsın
    this.camera.fov = w / h < 0.8 ? 68 : 56;
    this.camera.updateProjectionMatrix();
  }

  // ─── Dış Kontrol API (Panel & TikTok Köprüsü) ──────────────────────
  public setConnectionMeta(status: ConnectionStatus, username: string): void {
    this.connectionStatus = status;
    this.connectedUsername = username;
  }

  public setDisplayMeta(aspectMode: '9:16' | '16:9', overlayMinimal: boolean): void {
    this.aspectMode = aspectMode;
    this.overlayMinimal = overlayMinimal;
  }

  public recordSocialStats(type: 'like' | 'gift' | 'comment', count = 1, likeAccumulator = 0): void {
    if (type === 'like') this.totalLikes += count;
    if (type === 'gift') this.totalGifts += count;
    if (type === 'comment') this.totalComments += count;
    this.likeAccumulator = likeAccumulator;
  }

  public resetGame(): void {
    // Temizle
    for (const pb of this.placedBlocks) {
      this.scene.remove(pb.mesh);
      this.world.removeRigidBody(pb.body);
    }
    this.placedBlocks = [];

    for (const prop of this.activeProps) {
      this.scene.remove(prop.mesh);
      if (prop.body) this.world.removeRigidBody(prop.body);
    }
    this.activeProps = [];

    this.activeTimers.clear();
    this.windTargetX = 0;
    this.currentWindX = 0;
    this.gravityScale = 1.0;
    this.world.gravity = { x: 0, y: -24, z: 0 };

    this.currentCheckpointIdx = 0;
    this.tower.checkpoints.forEach((cp, idx) => {
      cp.activated = idx === 0;
      const mat = cp.mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(idx === 0 ? 0xfacc15 : 0x0ea5e9);
      mat.emissiveIntensity = idx === 0 ? 0.8 : 0.15;
    });

    this.blocksLeft = 18;
    this.maxHeight = 0;
    this.falls = 0;
    this.elapsedSec = 0;
    this.victory = false;
    this.playerBody.setTranslation({ x: 0, y: 2.2, z: 1.8 }, true);
    this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.cameraYaw = 0;
    this.emitState();
  }

  public respawnAtCheckpoint(countAsFall = true): void {
    const cp = this.tower.checkpoints[this.currentCheckpointIdx] || this.tower.checkpoints[0];
    this.playerBody.setTranslation({ x: cp.spawn.x, y: cp.spawn.y + 0.6, z: cp.spawn.z }, true);
    this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.tumbleAmount = 0;
    if (countAsFall) {
      this.falls += 1;
      audioEngine.playFall();
      this.spawnBurst(cp.spawn, 0x38bdf8, 14, 5);
    }
    this.emitState();
  }

  public getPreviewPlacement(): THREE.Vector3 {
    const t = this.playerBody.translation();
    const forward = new THREE.Vector3(-Math.sin(this.playerFacingYaw), 0, -Math.cos(this.playerFacingYaw));
    return new THREE.Vector3(t.x + forward.x * 2.55, t.y - 0.85, t.z + forward.z * 2.55);
  }

  public placeBlock(isGold = false, customPos?: THREE.Vector3): boolean {
    if (!isGold && this.blocksLeft <= 0) return false;
    const pos = customPos ?? this.getPreviewPlacement();

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.45, 2.5),
      isGold ? this.matGoldBlock : this.matWoodBlock
    );
    mesh.position.copy(pos);
    mesh.rotation.y = this.playerFacingYaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.playerFacingYaw, 0));
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
    );
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.25, 0.225, 1.25).setFriction(0.95), body);

    this.placedBlocks.push({ mesh, body, isGold, createdAt: this.simTime });
    // Maksimum 60 oyuncu bloğu tut (performans)
    if (this.placedBlocks.length > 60) {
      const oldest = this.placedBlocks.shift()!;
      this.scene.remove(oldest.mesh);
      this.world.removeRigidBody(oldest.body);
    }

    if (!isGold) {
      this.blocksLeft -= 1;
      audioEngine.playPlaceBlock();
    }
    this.spawnBurst(pos, isGold ? 0xfacc15 : 0xd97706, isGold ? 10 : 6, 3.5);
    return true;
  }

  private tryDash(): void {
    if (this.dashCooldown > 0) return;
    this.dashCooldown = 1.6;
    this.dashTimer = 0.16;
    this.dashDir.set(-Math.sin(this.playerFacingYaw), 0, -Math.cos(this.playerFacingYaw)).normalize();
    audioEngine.playDash();
    const p = this.playerBody.translation();
    this.spawnBurst(new THREE.Vector3(p.x, p.y, p.z), 0xfef08a, 8, 4.5);
  }

  // ─── KAOS / YARDIM EFEKTLERİ ────────────────────────────────────────
  public triggerEffect(payload: TriggerEffectPayload): void {
    const def = CHAOS_EFFECTS[payload.effectId];
    if (!def) return;
    const intensity = payload.intensity ?? def.defaultIntensity;
    const user = payload.username || 'izleyici';
    const shieldOn = this.activeTimers.has('kalkan');

    // Ses & TTS
    audioEngine.playEffect(def.id);
    if (payload.announceTts) {
      const line = def.ttsTemplate.replace('{user}', user).replace('{effect}', def.name);
      audioEngine.speak(line);
    }

    // Skor & liderlik
    if (def.category === 'help') this.helpTotal += def.scoreValue;
    else this.sabotageTotal += def.scoreValue;

    const lb = this.leaderboard.get(user) ?? { username: user, helpPoints: 0, sabotagePoints: 0, events: 0 };
    lb.events += 1;
    if (def.category === 'help') lb.helpPoints += def.scoreValue;
    else lb.sabotagePoints += def.scoreValue;
    this.leaderboard.set(user, lb);

    // Feed item
    const item: FeedItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      effectId: def.id,
      category: def.category,
      effectName: def.name,
      emoji: def.emoji,
      username: user,
      detail: payload.detail || def.shortLabel,
      timestamp: Date.now(),
    };
    this.feed.unshift(item);
    if (this.feed.length > 10) this.feed.pop();

    const pTrans = this.playerBody.translation();
    const pPos = new THREE.Vector3(pTrans.x, pTrans.y, pTrans.z);

    switch (def.id) {
      case 'blok_paketi':
        this.blocksLeft = Math.min(99, this.blocksLeft + Math.round(5 * intensity));
        this.spawnBurst(pPos, 0xfacc15, 16, 6);
        break;

      case 'kalkan':
      case 'super_ziplama':
      case 'jetpack':
        this.setTimedEffect(def.id, def.defaultDurationSec * Math.min(1.5, intensity), user);
        this.spawnBurst(pPos, new THREE.Color(def.color).getHex(), 18, 5);
        break;

      case 'kaygan':
        this.setTimedEffect('kaygan', def.defaultDurationSec, user);
        this.spawnBurst(pPos, 0xfef08a, 14, 4);
        break;

      case 'lodos':
        this.setTimedEffect('lodos', def.defaultDurationSec, user);
        this.windTargetX = (Math.random() > 0.5 ? 1 : -1) * (10.5 * intensity);
        break;

      case 'yercekimi':
        this.setTimedEffect('yercekimi', def.defaultDurationSec, user);
        this.gravityScale = Math.random() > 0.4 ? 0.42 : 1.72;
        this.world.gravity = { x: 0, y: -24 * this.gravityScale, z: 0 };
        break;

      case 'altin_kopru': {
        const fwd = new THREE.Vector3(-Math.sin(this.playerFacingYaw), 0, -Math.cos(this.playerFacingYaw));
        for (let i = 1; i <= 3; i++) {
          const bp = new THREE.Vector3(
            pPos.x + fwd.x * (i * 2.35),
            pPos.y - 0.85,
            pPos.z + fwd.z * (i * 2.35)
          );
          this.placeBlock(true, bp);
        }
        break;
      }

      case 'asansor': {
        this.setTimedEffect('asansor', 2.0, user);
        this.elevatorBoostTimer = 1.1;
        this.screenShake = Math.max(this.screenShake, 0.25);
        this.spawnBurst(pPos, 0x22c55e, 28, 7.5);
        break;
      }

      case 'marti': {
        const count = Math.max(2, Math.round(3 * intensity));
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const bird = new THREE.Group();
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.35, 0.9),
            new THREE.MeshStandardMaterial({ color: 0xf8fafc })
          );
          const wingL = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 0.09, 0.42),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
          );
          wingL.position.set(-0.7, 0.1, 0);
          const wingR = wingL.clone();
          wingR.position.x = 0.7;
          const beak = new THREE.Mesh(
            new THREE.ConeGeometry(0.12, 0.35, 6),
            new THREE.MeshStandardMaterial({ color: 0xf97316 })
          );
          beak.rotation.x = Math.PI / 2;
          beak.position.set(0, 0, 0.56);
          bird.add(body, wingL, wingR, beak);
          bird.position.set(pPos.x + Math.cos(angle) * 11, pPos.y + 3 + i * 0.8, pPos.z + Math.sin(angle) * 11);
          this.scene.add(bird);
          this.activeProps.push({
            kind: 'marti',
            mesh: bird,
            spawnTime: this.simTime,
            fuseSec: 3.2,
            exploded: false,
            intensity,
            username: user,
          });
        }
        break;
      }

      case 'simit': {
        const simitMesh = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.48, 12, 22), this.matSimit);
        const dir = Math.random() * Math.PI * 2;
        const startPos = new THREE.Vector3(
          pPos.x + Math.cos(dir) * 8.5,
          pPos.y + 3.2,
          pPos.z + Math.sin(dir) * 8.5
        );
        simitMesh.position.copy(startPos);
        simitMesh.castShadow = true;
        this.scene.add(simitMesh);

        const toPlayer = new THREE.Vector3().subVectors(pPos, startPos).normalize();
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(startPos.x, startPos.y, startPos.z)
            .setLinvel(toPlayer.x * 13 * intensity, 2.2, toPlayer.z * 13 * intensity)
        );
        this.world.createCollider(RAPIER.ColliderDesc.ball(1.15).setRestitution(0.5).setDensity(2.5), body);

        this.activeProps.push({
          kind: 'simit',
          mesh: simitMesh,
          body,
          spawnTime: this.simTime,
          fuseSec: 4.5,
          exploded: false,
          intensity,
          username: user,
        });
        break;
      }

      case 'tnt': {
        const tntMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), this.matTnt.clone());
        const offsetX = (Math.random() - 0.5) * 2.4;
        const offsetZ = (Math.random() - 0.5) * 2.4;
        const startPos = new THREE.Vector3(pPos.x + offsetX, pPos.y + 5.8, pPos.z + offsetZ);
        tntMesh.position.copy(startPos);
        tntMesh.castShadow = true;
        this.scene.add(tntMesh);

        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic().setTranslation(startPos.x, startPos.y, startPos.z)
        );
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.55, 0.55, 0.55).setRestitution(0.35), body);

        this.activeProps.push({
          kind: 'tnt',
          mesh: tntMesh,
          body,
          spawnTime: this.simTime,
          fuseSec: 1.2,
          exploded: false,
          intensity,
          username: user,
        });
        break;
      }

      case 'beton': {
        const count = Math.round(5 * intensity);
        for (let i = 0; i < count; i++) {
          const bMesh = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.0, 1.25), this.matBeton);
          const sp = new THREE.Vector3(
            pPos.x + (Math.random() - 0.5) * 7.5,
            pPos.y + 11 + i * 2.2,
            pPos.z + (Math.random() - 0.5) * 7.5
          );
          bMesh.position.copy(sp);
          bMesh.castShadow = true;
          this.scene.add(bMesh);
          const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(sp.x, sp.y, sp.z));
          this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.62, 0.5, 0.62).setRestitution(0.15).setDensity(3.0), body);
          this.activeProps.push({
            kind: 'beton',
            mesh: bMesh,
            body,
            spawnTime: this.simTime,
            fuseSec: 5.5,
            exploded: false,
            intensity,
            username: user,
          });
        }
        break;
      }

      case 'meteor': {
        const mGroup = new THREE.Group();
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(2.1, 0),
          new THREE.MeshStandardMaterial({
            color: 0x451a03,
            emissive: 0xf97316,
            emissiveIntensity: 1.15,
            roughness: 0.7,
          })
        );
        const aura = new THREE.Mesh(
          new THREE.SphereGeometry(2.55, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.35 })
        );
        mGroup.add(rock, aura);
        const target = pPos.clone();
        const startPos = new THREE.Vector3(target.x + 12, target.y + 24, target.z - 8);
        mGroup.position.copy(startPos);
        this.scene.add(mGroup);

        const vel = new THREE.Vector3().subVectors(target, startPos).normalize().multiplyScalar(28);
        this.activeProps.push({
          kind: 'meteor',
          mesh: mGroup,
          vel,
          spawnTime: this.simTime,
          fuseSec: 1.4,
          exploded: false,
          intensity,
          username: user,
        });
        if (!shieldOn) {
          this.screenShake = Math.max(this.screenShake, 0.2);
        }
        break;
      }
    }

    this.emitState();
  }

  private setTimedEffect(id: ChaosEffectId, duration: number, by: string): void {
    this.activeTimers.set(id, { remaining: duration, total: duration, by });
  }

  private applyKnockback(origin: THREE.Vector3, radius: number, strength: number, upwardBoost = 6.5): void {
    const pTrans = this.playerBody.translation();
    const pPos = new THREE.Vector3(pTrans.x, pTrans.y, pTrans.z);
    const dist = pPos.distanceTo(origin);
    if (dist > radius) return;

    // Çelik Kalkan varsa engelle ve parlat!
    if (this.activeTimers.has('kalkan')) {
      this.spawnBurst(pPos, 0x38bdf8, 12, 5.5);
      return;
    }

    const factor = 1 - Math.max(0, dist / radius) * 0.55;
    const dir = new THREE.Vector3().subVectors(pPos, origin);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    dir.normalize();

    this.playerBody.applyImpulse(
      {
        x: dir.x * strength * factor,
        y: upwardBoost * factor,
        z: dir.z * strength * factor,
      },
      true
    );
    this.tumbleAmount = Math.min(1.5, this.tumbleAmount + 0.9 * factor);
    this.screenShake = Math.max(this.screenShake, 0.45 * factor);
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: number, count: number, speed: number): void {
    const geo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2 * speed,
          (Math.random() * 0.9 + 0.35) * speed,
          (Math.random() - 0.5) * 2 * speed
        ),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.5,
        gravity: 16,
        spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
      });
    }
  }

  // ─── Ana Oyun Döngüsü ───────────────────────────────────────────────
  private loop = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.simTime += dt;
    if (!this.victory) this.elapsedSec += dt;

    this.updateTimers(dt);
    this.updatePlayer(dt);
    this.tower.update(this.simTime, dt);
    this.world.step();
    this.updateProps(dt);
    this.updateParticles(dt);
    this.updateCheckpointsAndVictory();
    this.updateSkyAndCamera(dt);

    this.renderer.render(this.scene, this.camera);

    this.stateEmitAccum += dt;
    if (this.stateEmitAccum >= 0.08) {
      this.stateEmitAccum = 0;
      this.emitState();
    }
  };

  private updateTimers(dt: number): void {
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.tumbleAmount > 0) this.tumbleAmount = Math.max(0, this.tumbleAmount - dt * 1.45);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 1.8);

    for (const [id, st] of Array.from(this.activeTimers.entries())) {
      st.remaining -= dt;
      if (st.remaining <= 0) {
        this.activeTimers.delete(id);
        if (id === 'lodos') this.windTargetX = 0;
        if (id === 'yercekimi') {
          this.gravityScale = 1.0;
          this.world.gravity = { x: 0, y: -24, z: 0 };
        }
      }
    }
    this.currentWindX = THREE.MathUtils.lerp(this.currentWindX, this.windTargetX, dt * 3);
  }

  private updatePlayer(dt: number): void {
    // Ok tuşlarıyla kamera döndürme
    if (this.keys.has('ArrowLeft')) this.cameraYaw += dt * 2.1;
    if (this.keys.has('ArrowRight')) this.cameraYaw -= dt * 2.1;

    const pTrans = this.playerBody.translation();
    const lv = this.playerBody.linvel();

    // Downward raycast ground detection
    const ray = new RAPIER.Ray({ x: pTrans.x, y: pTrans.y, z: pTrans.z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 1.08, true, undefined, undefined, this.playerCollider);
    this.grounded = hit !== null;
    if (this.grounded) {
      this.coyoteTimer = 0.14;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Input vector
    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('KeyA')) ix -= 1;
    if (this.keys.has('KeyD')) ix += 1;

    const moveDir = new THREE.Vector3();
    if (ix !== 0 || iz !== 0) {
      const len = Math.hypot(ix, iz);
      ix /= len;
      iz /= len;
      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      moveDir.x = ix * cosY + iz * sinY;
      moveDir.z = -ix * sinY + iz * cosY;
      this.playerFacingYaw = Math.atan2(-moveDir.x, -moveDir.z);
    }

    const slippery = this.activeTimers.has('kaygan');
    const jetpackActive = this.activeTimers.has('jetpack');
    const superJump = this.activeTimers.has('super_ziplama');
    const maxSpeed = this.dashTimer > 0 ? 15.2 : 7.6;
    const accel = this.grounded ? (slippery ? 6.5 : 36.0) : 14.0;

    let targetVx = moveDir.x * maxSpeed + this.currentWindX * (this.grounded ? 0.25 : 0.65);
    let targetVz = moveDir.z * maxSpeed;
    if (this.dashTimer > 0) {
      targetVx = this.dashDir.x * 15.5;
      targetVz = this.dashDir.z * 15.5;
    }

    const newVx = THREE.MathUtils.lerp(lv.x, targetVx, Math.min(1, accel * dt * 0.28 + (moveDir.lengthSq() === 0 && !slippery && this.grounded ? 0.22 : 0)));
    const newVz = THREE.MathUtils.lerp(lv.z, targetVz, Math.min(1, accel * dt * 0.28 + (moveDir.lengthSq() === 0 && !slippery && this.grounded ? 0.22 : 0)));

    let newVy = lv.y;

    // Zıplama + Coyote time + Jump buffer
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      newVy = superJump ? 17.8 : 12.1;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.grounded = false;
      audioEngine.playJump();
      this.spawnBurst(new THREE.Vector3(pTrans.x, pTrans.y - 0.85, pTrans.z), 0xe2e8f0, 5, 2.2);
    }

    // Jetpack Space uçuşu
    if (jetpackActive && this.keys.has('Space')) {
      newVy = THREE.MathUtils.lerp(newVy, 12.8, 0.22);
      if (Math.random() < 0.45) {
        this.spawnBurst(new THREE.Vector3(pTrans.x, pTrans.y - 0.8, pTrans.z), 0x38bdf8, 1, 2.2);
      }
    }

    // Şantiye Asansörü yükselişi
    if (this.elevatorBoostTimer > 0) {
      this.elevatorBoostTimer -= dt;
      newVy = 12.5;
    }

    this.playerBody.setLinvel({ x: newVx, y: newVy, z: newVz }, true);

    // Sync visual rig
    this.playerRig.group.position.set(pTrans.x, pTrans.y - 0.05, pTrans.z);
    this.playerRig.group.rotation.y = this.playerFacingYaw;
    const horizSpeed = Math.hypot(newVx, newVz);
    this.playerRig.setAnimationState(
      this.simTime,
      horizSpeed,
      this.grounded,
      this.tumbleAmount,
      this.activeTimers.has('kalkan'),
      jetpackActive,
      superJump
    );

    // Update ghost placement block
    const prevPos = this.getPreviewPlacement();
    this.previewBlock.position.copy(prevPos);
    this.previewBlock.rotation.y = this.playerFacingYaw;
    this.previewBlock.visible = this.blocksLeft > 0;

    // Max height
    if (pTrans.y > this.maxHeight) this.maxHeight = pTrans.y;

    // Check fall reset (if dropped > 14m below checkpoint or below ground)
    const cpY = this.tower.checkpoints[this.currentCheckpointIdx]?.y ?? 0;
    if (pTrans.y < -3.5 || (this.currentCheckpointIdx > 0 && pTrans.y < cpY - 14.5)) {
      this.respawnAtCheckpoint(true);
    }
  }

  private updateProps(dt: number): void {
    const pTrans = this.playerBody.translation();
    const pPos = new THREE.Vector3(pTrans.x, pTrans.y, pTrans.z);

    for (let i = this.activeProps.length - 1; i >= 0; i--) {
      const prop = this.activeProps[i];
      const age = this.simTime - prop.spawnTime;

      if (prop.kind === 'tnt' && prop.body) {
        const t = prop.body.translation();
        const r = prop.body.rotation();
        prop.mesh.position.set(t.x, t.y, t.z);
        prop.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        // Flash warning
        const flash = Math.sin(age * 28) > 0;
        const mat = (prop.mesh as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(flash ? 0xff4500 : 0x000000);
        mat.emissiveIntensity = flash ? 1.2 : 0;

        if (!prop.exploded && age >= prop.fuseSec) {
          prop.exploded = true;
          const origin = prop.mesh.position.clone();
          this.spawnBurst(origin, 0xf97316, 26, 9.5);
          this.spawnBurst(origin, 0xfef08a, 14, 6.5);
          this.applyKnockback(origin, 7.2, 19 * prop.intensity, 8.5);
          this.removePropAt(i);
        }
      } else if (prop.kind === 'simit' && prop.body) {
        const t = prop.body.translation();
        prop.mesh.position.set(t.x, t.y, t.z);
        prop.mesh.rotation.x += dt * 7;
        prop.mesh.rotation.y += dt * 4;
        if (!prop.exploded && prop.mesh.position.distanceTo(pPos) < 2.2) {
          prop.exploded = true;
          this.applyKnockback(prop.mesh.position.clone(), 4.2, 15.5 * prop.intensity, 5.5);
          this.spawnBurst(prop.mesh.position.clone(), 0xd97706, 16, 6);
        }
        if (age >= prop.fuseSec) this.removePropAt(i);
      } else if (prop.kind === 'beton' && prop.body) {
        const t = prop.body.translation();
        const r = prop.body.rotation();
        prop.mesh.position.set(t.x, t.y, t.z);
        prop.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        if (!prop.exploded && prop.mesh.position.distanceTo(pPos) < 1.8) {
          prop.exploded = true;
          this.applyKnockback(prop.mesh.position.clone(), 3.6, 11.5 * prop.intensity, 3.2);
          this.spawnBurst(prop.mesh.position.clone(), 0x94a3b8, 12, 4.5);
        }
        if (age >= prop.fuseSec) this.removePropAt(i);
      } else if (prop.kind === 'marti') {
        const toPlayer = new THREE.Vector3().subVectors(pPos, prop.mesh.position);
        const dist = toPlayer.length();
        toPlayer.normalize();
        prop.mesh.position.addScaledVector(toPlayer, 12.5 * dt);
        prop.mesh.lookAt(pPos);
        const flap = Math.sin(this.simTime * 18 + i) * 0.55;
        if (prop.mesh.children[1]) prop.mesh.children[1].rotation.z = flap;
        if (prop.mesh.children[2]) prop.mesh.children[2].rotation.z = -flap;
        if (!prop.exploded && dist < 1.6) {
          prop.exploded = true;
          this.applyKnockback(prop.mesh.position.clone(), 3.5, 9.5 * prop.intensity, 4.2);
          this.spawnBurst(prop.mesh.position.clone(), 0xffffff, 10, 4);
          this.removePropAt(i);
        } else if (age >= prop.fuseSec) {
          this.removePropAt(i);
        }
      } else if (prop.kind === 'meteor' && prop.vel) {
        prop.mesh.position.addScaledVector(prop.vel, dt);
        prop.mesh.rotation.x += dt * 4;
        prop.mesh.rotation.y += dt * 3;
        if (Math.random() < 0.7) {
          this.spawnBurst(prop.mesh.position.clone(), 0xf97316, 1, 2.5);
        }
        if (!prop.exploded && (prop.mesh.position.y <= pPos.y + 0.5 || age >= prop.fuseSec)) {
          prop.exploded = true;
          const hitPos = prop.mesh.position.clone();
          this.spawnBurst(hitPos, 0xf97316, 36, 12);
          this.spawnBurst(hitPos, 0xfef08a, 20, 8);
          this.applyKnockback(hitPos, 11, 25 * prop.intensity, 10.5);
          this.screenShake = 0.85;
          // Yakındaki birkaç oyuncu bloğunu kır! (Altın blokları koru)
          for (let bi = this.placedBlocks.length - 1; bi >= 0; bi--) {
            const pb = this.placedBlocks[bi];
            if (!pb.isGold && pb.mesh.position.distanceTo(hitPos) < 5.5) {
              this.spawnBurst(pb.mesh.position.clone(), 0xd97706, 6, 4);
              this.scene.remove(pb.mesh);
              this.world.removeRigidBody(pb.body);
              this.placedBlocks.splice(bi, 1);
            }
          }
          this.removePropAt(i);
        }
      }
    }
  }

  private removePropAt(index: number): void {
    const prop = this.activeProps[index];
    this.scene.remove(prop.mesh);
    if (prop.body) this.world.removeRigidBody(prop.body);
    this.activeProps.splice(index, 1);
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += pt.spin.x * dt;
      pt.mesh.rotation.y += pt.spin.y * dt;
      const ratio = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(ratio);
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }
  }

  private updateCheckpointsAndVictory(): void {
    const pTrans = this.playerBody.translation();
    const pPos = new THREE.Vector3(pTrans.x, pTrans.y, pTrans.z);

    this.tower.checkpoints.forEach((cp, idx) => {
      if (!cp.activated && idx > this.currentCheckpointIdx && pPos.distanceTo(cp.spawn) < 6.0) {
        cp.activated = true;
        this.currentCheckpointIdx = idx;
        this.blocksLeft = Math.min(99, this.blocksLeft + 6);
        const mat = cp.mesh.material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(0x22c55e);
        mat.emissiveIntensity = 1.2;
        audioEngine.playCheckpoint();
        audioEngine.speak(`Harika usta! ${Math.round(cp.y)} metreye ulaştın!`);
        this.spawnBurst(cp.spawn, 0x22c55e, 24, 7);
      }
    });

    if (!this.victory && pPos.y >= 98.5 && pPos.distanceTo(this.tower.goalPos) < 8.5) {
      this.victory = true;
      audioEngine.playVictory();
      audioEngine.speak('TEBRİKLER USTA! Zirveye çıktın ve demli çayı kaptın!');
      if (this.bestTimeSec === null || this.elapsedSec < this.bestTimeSec) {
        this.bestTimeSec = Math.round(this.elapsedSec * 10) / 10;
        try {
          localStorage.setItem('zcv_best_time', String(this.bestTimeSec));
        } catch {
          // ignore
        }
      }
      // Konfeti yağmuru
      const colors = [0xfacc15, 0xef4444, 0x22c55e, 0x38bdf8, 0xf472b6];
      for (const c of colors) {
        this.spawnBurst(this.tower.goalPos.clone().add(new THREE.Vector3(0, 2, 0)), c, 18, 10);
      }
      this.emitState();
    }
  }

  private updateSkyAndCamera(dt: number): void {
    const pTrans = this.playerBody.translation();
    const hRatio = THREE.MathUtils.clamp(pTrans.y / TOWER_TARGET_HEIGHT, 0, 1);

    // Dinamik gökyüzü geçişi
    const sky = new THREE.Color();
    if (hRatio < 0.6) {
      sky.copy(this.skyColorA).lerp(this.skyColorB, hRatio / 0.6);
    } else {
      sky.copy(this.skyColorB).lerp(this.skyColorC, (hRatio - 0.6) / 0.4);
    }
    this.scene.background = sky;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(sky);
    }

    // Yumuşak takip kamerası
    const dist = this.camera.aspect < 0.8 ? 9.8 : 9.0;
    const desired = new THREE.Vector3(
      pTrans.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * dist,
      pTrans.y + 3.0 + Math.sin(this.cameraPitch) * dist * 0.6,
      pTrans.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * dist
    );
    this.camera.position.lerp(desired, Math.min(1, dt * 8.5));

    if (this.screenShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
    }

    this.camera.lookAt(pTrans.x, pTrans.y + 1.5, pTrans.z);
  }

  private emitState(): void {
    const pTrans = this.playerBody ? this.playerBody.translation() : { y: 1.32 };
    const height = Math.max(0, Math.round((pTrans.y - 1.32) * 10) / 10);
    const activeEffects: ActiveEffectStatus[] = Array.from(this.activeTimers.entries()).map(([effectId, st]) => ({
      effectId,
      remainingSec: Math.max(0, Math.round(st.remaining * 10) / 10),
      totalSec: st.total,
      triggeredBy: st.by,
    }));

    const entries = Array.from(this.leaderboard.values());
    const topHelpers = [...entries]
      .filter((e) => e.helpPoints > 0)
      .sort((a, b) => b.helpPoints - a.helpPoints)
      .slice(0, 5);
    const topSaboteurs = [...entries]
      .filter((e) => e.sabotagePoints > 0)
      .sort((a, b) => b.sabotagePoints - a.sabotagePoints)
      .slice(0, 5);

    this.onState({
      height,
      maxHeight: Math.max(0, Math.round((this.maxHeight - 1.32) * 10) / 10),
      targetHeight: TOWER_TARGET_HEIGHT,
      checkpointHeight: this.tower.checkpoints[this.currentCheckpointIdx]?.y ?? 0,
      checkpointIndex: this.currentCheckpointIdx,
      layer: getLayerForHeight(height),
      blocksLeft: this.blocksLeft,
      falls: this.falls,
      elapsedSec: Math.round(this.elapsedSec * 10) / 10,
      bestTimeSec: this.bestTimeSec,
      victory: this.victory,
      helpTotal: this.helpTotal,
      sabotageTotal: this.sabotageTotal,
      likeAccumulator: this.likeAccumulator,
      activeEffects,
      feed: [...this.feed],
      topHelpers,
      topSaboteurs,
      windVectorX: Math.round(this.currentWindX * 10) / 10,
      gravityScale: this.gravityScale,
      connectionStatus: this.connectionStatus,
      connectedUsername: this.connectedUsername,
      aspectMode: this.aspectMode,
      overlayMinimal: this.overlayMinimal,
      totalLikes: this.totalLikes,
      totalGifts: this.totalGifts,
      totalComments: this.totalComments,
    });
  }
}
