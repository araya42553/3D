import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraPreset,
  FarmState,
  SelectedEntity,
  ZoneId,
} from '../../types/farm';
import {
  buildControlBox,
  buildWaterPump,
  buildWaterTank,
  buildZoneManifold,
} from './equipmentModels';
import {
  buildPlantModel,
  buildSprinklerHead,
  PlantBuildResult,
  SprinklerHandle,
} from './plantModels';
import {
  createGrassTexture,
  createSoftShadowTexture,
  createSoilTexture,
  createStoneTexture,
  createWoodTexture,
} from './proceduralTextures';
import { getMoistureMeta, getZoneAvgMoisture } from '../../utils/moisture';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Eye,
  EyeOff,
  Maximize2,
  OctagonAlert,
  Pause,
  Play,
  Power,
  RefreshCw,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface SmartGarden3DProps {
  state: FarmState;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onToggleMode: () => void;
  onTogglePump: () => void;
  onToggleZoneValve: (zoneId: ZoneId) => void;
  onEmergencyStop: () => void;
  onClearEmergencyStop: () => void;
  onRefillTank: () => void;
  onSetPlantMoisture: (plantId: string, moisture: number) => void;
  onSimulateDryZone: (zoneId: ZoneId) => void;
  onToggleLabels: () => void;
  onToggleSimRunning: () => void;
}

const ZONE_CENTERS: Record<ZoneId, { x: number; z: number }> = {
  A: { x: -4.2, z: -1.4 },
  B: { x: 4.2, z: -1.4 },
  C: { x: -4.2, z: 4.0 },
  D: { x: 4.2, z: 4.0 },
};

const PLANT_OFFSETS: [number, number][] = [
  [-1.35, -0.88],
  [1.35, -0.88],
  [-1.35, 0.88],
  [1.35, 0.88],
];

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  isometric: { pos: [12.5, 10.5, 13.5], target: [0, 0.4, 0.3] },
  overview: { pos: [0, 11.5, 16.5], target: [0, 0.5, 0.2] },
  top: { pos: [0, 21, 0.01], target: [0, 0, 0.2] },
  tank: { pos: [2.8, 5.2, -1.2], target: [-0.4, 1.8, -6.4] },
  zoneA: { pos: [-7.5, 4.8, 2.2], target: [-4.2, 0.5, -1.4] },
  zoneB: { pos: [7.5, 4.8, 2.2], target: [4.2, 0.5, -1.4] },
  zoneC: { pos: [-7.5, 4.8, 7.6], target: [-4.2, 0.5, 4.0] },
  zoneD: { pos: [7.5, 4.8, 7.6], target: [4.2, 0.5, 4.0] },
};

// Reusable math objects (zero GC inside animation loop)
const _projVec = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _dryColor = new THREE.Color(0xa6835e);
const _wetColor = new THREE.Color(0x3a2618);
const _soilTmp = new THREE.Color();
const _tmpColor = new THREE.Color();

interface ParticleStream {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  origins: THREE.Vector3[];
  phases: Float32Array;
  angles: Float32Array;
  speeds: Float32Array;
  zoneId: ZoneId;
  active: boolean;
}

interface PipePulse {
  curve: THREE.CatmullRomCurve3;
  meshes: THREE.Mesh[];
  zoneId: ZoneId | 'MAIN';
  speed: number;
}

export function SmartGarden3D({
  state,
  selected,
  onSelect,
  onToggleMode,
  onTogglePump,
  onToggleZoneValve,
  onEmergencyStop,
  onClearEmergencyStop,
  onRefillTank,
  onSetPlantMoisture,
  onSimulateDryZone,
  onToggleLabels,
  onToggleSimRunning,
}: SmartGarden3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<FarmState>(state);
  const selectedRef = useRef<SelectedEntity>(selected);
  const onSelectRef = useRef(onSelect);

  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const zoneTagElsRef = useRef<Record<ZoneId, HTMLDivElement | null>>({
    A: null,
    B: null,
    C: null,
    D: null,
  });

  const cameraGoalRef = useRef<{ pos: [number, number, number]; target: [number, number, number] } | null>(null);
  const controlsApiRef = useRef<{
    zoom: (factor: number) => void;
    setPreset: (preset: CameraPreset) => void;
  } | null>(null);

  const [dockOpen, setDockOpen] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPreset>('isometric');
  const [webglError, setWebglError] = useState<string | null>(null);

  // Sync latest state & callbacks without recreating WebGL context
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('ไม่สามารถเปิดใช้งาน WebGL 3D บนอุปกรณ์นี้ได้ แต่คุณยังใช้งานแดชบอร์ดและระบบควบคุมได้ตามปกติ');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('การแสดงผล 3D ถูกหยุดชั่วคราว กรุณารีเฟรชหน้าเว็บหากภาพไม่กลับมา');
    };
    const handleContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdbeee9);
    scene.fog = new THREE.FogExp2(0xdbeee9, 0.017);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / (container.clientHeight || 500),
      0.2,
      140,
    );
    camera.position.set(...CAMERA_PRESETS.isometric.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.isometric.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.5;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    controlsApiRef.current = {
      zoom: (factor: number) => {
        cameraGoalRef.current = null;
        const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
        const len = THREE.MathUtils.clamp(dir.length() * factor, controls.minDistance, controls.maxDistance);
        dir.normalize().multiplyScalar(len);
        camera.position.copy(controls.target).add(dir);
        controls.update();
      },
      setPreset: (preset: CameraPreset) => {
        cameraGoalRef.current = CAMERA_PRESETS[preset];
      },
    };

    // Lighting rig: warm sunlight + cool sky/ground fill + rim light
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x4d6b41, 0.95);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e3, 1.85);
    sun.position.set(14, 19, 10);
    sun.castShadow = !isSoftwareGl;
    if (sun.castShadow) {
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -16;
      sun.shadow.camera.right = 16;
      sun.shadow.camera.top = 16;
      sun.shadow.camera.bottom = -16;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 50;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.55);
    rim.position.set(-14, 9, -12);
    scene.add(rim);

    // Procedural Textures
    const grassTex = createGrassTexture(maxAnisotropy);
    const soilTex = createSoilTexture(maxAnisotropy);
    const woodTex = createWoodTexture(maxAnisotropy);
    const stoneTex = createStoneTexture(maxAnisotropy);
    const softShadowTex = createSoftShadowTexture();

    // Extended natural outdoor terrain
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(65, 64),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Garden inner lawn deck pad (slightly raised border accent)
    const gardenDeck = new THREE.Mesh(
      new THREE.BoxGeometry(16.6, 0.06, 17.6),
      new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xe3e8e4, roughness: 0.9, metalness: 0.02 }),
    );
    gardenDeck.position.set(0, 0.03, -0.8);
    gardenDeck.receiveShadow = true;
    scene.add(gardenDeck);

    // Central stepping stone cross paths
    const pathMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xd1d8d4, roughness: 0.88, metalness: 0.02 });
    for (let z = -3.6; z <= 6.8; z += 1.05) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.04, 0.78), pathMat);
      stone.position.set(0, 0.08, z);
      stone.receiveShadow = true;
      scene.add(stone);
    }
    for (let x = -6.8; x <= 6.8; x += 1.15) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 1.3), pathMat);
      stone.position.set(x, 0.08, 1.3);
      stone.receiveShadow = true;
      scene.add(stone);
    }

    // Wooden decorative garden fence (low rails so 3D camera stays unobstructed)
    const fenceMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xbf9770, roughness: 0.85, metalness: 0.02 });
    const postGeo = new THREE.BoxGeometry(0.22, 0.95, 0.22);
    for (let x = -8.2; x <= 8.2; x += 2.05) {
      const backPost = new THREE.Mesh(postGeo, fenceMat);
      backPost.position.set(x, 0.48, -9.4);
      backPost.castShadow = true;
      scene.add(backPost);
    }
    const backRail1 = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.12, 0.08), fenceMat);
    backRail1.position.set(0, 0.74, -9.4);
    scene.add(backRail1);
    const backRail2 = backRail1.clone();
    backRail2.position.y = 0.36;
    scene.add(backRail2);

    // Side low garden hedges
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.85 });
    for (let z = -7.8; z <= 6.6; z += 1.8) {
      for (const sx of [-8.4, 8.4]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), hedgeMat);
        bush.position.set(sx, 0.42, z);
        bush.scale.set(0.75, 0.85, 1.25);
        bush.castShadow = true;
        scene.add(bush);
      }
    }

    // Distant perimeter trees using InstancedMesh for natural depth
    const treeCount = 24;
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.28, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b4e36, roughness: 0.92 }),
      treeCount,
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.55, 1),
      new THREE.MeshStandardMaterial({ color: 0x458043, roughness: 0.8 }),
      treeCount,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2 + 0.15;
      const dist = 16.5 + (i % 3) * 4.2;
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;
      const s = 0.85 + (i % 4) * 0.18;
      dummy.position.set(tx, 1.1 * s, tz);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = a;
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 2.85 * s, tz);
      dummy.scale.set(s * 1.1, s * 0.95, s * 1.1);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);

      _tmpColor.setHSL(0.28 + (i % 5) * 0.015, 0.34, 0.34 + (i % 3) * 0.04);
      canopyInst.setColorAt(i, _tmpColor);
    }
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    scene.add(trunkInst);
    scene.add(canopyInst);

    // Clickable Raycast Proxies
    const clickables: THREE.Object3D[] = [];
    const registerClickable = (obj: THREE.Object3D, entity: SelectedEntity) => {
      obj.userData.selectEntity = entity;
      obj.layers.enable(1);
      clickables.push(obj);
    };

    // Equipment Station (North Side)
    const tankHandle = buildWaterTank(stoneTex);
    tankHandle.group.position.set(-2.6, 0.06, -6.5);
    scene.add(tankHandle.group);
    const tankProxy = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.4, 3.2),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    tankProxy.position.set(-2.6, 2.2, -6.5);
    scene.add(tankProxy);
    registerClickable(tankProxy, { kind: 'tank' });

    const pumpHandle = buildWaterPump(maxAnisotropy);
    pumpHandle.group.position.set(0.6, 0.06, -6.5);
    scene.add(pumpHandle.group);
    const pumpProxy = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.8, 1.5),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    pumpProxy.position.set(0.6, 0.9, -6.5);
    scene.add(pumpProxy);
    registerClickable(pumpProxy, { kind: 'pump' });

    const controlBoxHandle = buildControlBox(maxAnisotropy);
    controlBoxHandle.group.position.set(3.6, 0.06, -6.5);
    controlBoxHandle.group.rotation.y = -0.22;
    scene.add(controlBoxHandle.group);
    const ctrlProxy = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.5, 1.1),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    ctrlProxy.position.set(3.6, 1.3, -6.5);
    scene.add(ctrlProxy);
    registerClickable(ctrlProxy, { kind: 'control_box' });

    const manifoldHandle = buildZoneManifold();
    manifoldHandle.group.position.set(0.6, 0.06, -4.5);
    scene.add(manifoldHandle.group);

    // Build 4 Raised Garden Beds, Plants, Sensors, and Sprinklers
    const soilMats: Record<ZoneId, THREE.MeshStandardMaterial> = {} as Record<ZoneId, THREE.MeshStandardMaterial>;
    const plantMap: Record<string, PlantBuildResult> = {};
    const plantPositions: Record<string, THREE.Vector3> = {};
    const sprinklers: Record<ZoneId, SprinklerHandle[]> = { A: [], B: [], C: [], D: [] };
    const particleStreams: ParticleStream[] = [];

    const bedFrameMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xb08053, roughness: 0.84, metalness: 0.02 });
    const cornerPostMat = new THREE.MeshStandardMaterial({ color: 0x5d4029, roughness: 0.88, metalness: 0.02 });
    const bedW = 5.6;
    const bedD = 3.9;
    const bedH = 0.56;

    (['A', 'B', 'C', 'D'] as ZoneId[]).forEach((zid) => {
      const center = ZONE_CENTERS[zid];
      const bedGroup = new THREE.Group();
      bedGroup.position.set(center.x, 0.06, center.z);
      scene.add(bedGroup);

      // Soft contact shadow directly under bed
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(bedW + 0.9, bedD + 0.9),
        new THREE.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.01;
      bedGroup.add(shadowPlane);

      // Wooden frame walls
      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(bedW, bedH, 0.22), bedFrameMat);
      frontWall.position.set(0, bedH / 2, bedD / 2 - 0.11);
      frontWall.castShadow = true;
      frontWall.receiveShadow = true;
      bedGroup.add(frontWall);
      const backWall = frontWall.clone();
      backWall.position.z = -bedD / 2 + 0.11;
      bedGroup.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, bedH, bedD - 0.44), bedFrameMat);
      leftWall.position.set(-bedW / 2 + 0.11, bedH / 2, 0);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;
      bedGroup.add(leftWall);
      const rightWall = leftWall.clone();
      rightWall.position.x = bedW / 2 - 0.11;
      bedGroup.add(rightWall);

      // Corner cap posts
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, bedH + 0.1, 0.28), cornerPostMat);
          cap.position.set(sx * (bedW / 2 - 0.11), (bedH + 0.1) / 2, sz * (bedD / 2 - 0.11));
          cap.castShadow = true;
          bedGroup.add(cap);
        }
      }

      // Dynamic moisture soil slab
      const soilMat = new THREE.MeshStandardMaterial({
        map: soilTex,
        color: _dryColor.clone(),
        roughness: 0.94,
        metalness: 0.0,
      });
      soilMats[zid] = soilMat;
      const soil = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.36, bedH - 0.08, bedD - 0.36), soilMat);
      soil.position.y = (bedH - 0.08) / 2;
      soil.receiveShadow = true;
      bedGroup.add(soil);

      registerClickable(soil, { kind: 'zone', id: zid });

      // Zone accent marker plaque on front lip
      const zoneColor = new THREE.Color(stateRef.current.zones[zid].accentColor);
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.16, 0.06),
        new THREE.MeshStandardMaterial({ color: zoneColor, roughness: 0.4, metalness: 0.1 }),
      );
      plaque.position.set(0, bedH - 0.14, bedD / 2 + 0.02);
      bedGroup.add(plaque);

      // Build 2 rotating sprinklers inside each zone bed
      const spPositions: [number, number][] = [[-0.55, 0], [0.55, 0]];
      const streamOrigins: THREE.Vector3[] = [];
      spPositions.forEach(([ox, oz]) => {
        const sp = buildSprinklerHead();
        sp.group.position.set(ox, bedH - 0.08, oz);
        bedGroup.add(sp.group);
        sprinklers[zid].push(sp);
        streamOrigins.push(new THREE.Vector3(center.x + ox, 0.06 + bedH - 0.08 + 0.66, center.z + oz));

        const spProxy = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.85, 8),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        spProxy.position.set(center.x + ox, 0.06 + bedH + 0.3, center.z + oz);
        scene.add(spProxy);
        registerClickable(spProxy, { kind: 'sprinkler', zoneId: zid });
      });

      // Build droplet spray particle system for this zone
      const count = 160;
      const posArr = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const angles = new Float32Array(count);
      const speeds = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        phases[i] = Math.random();
        angles[i] = Math.random() * Math.PI * 2;
        speeds[i] = 1.65 + Math.random() * 1.15;
        const origin = streamOrigins[i % streamOrigins.length];
        posArr[i * 3] = origin.x;
        posArr[i * 3 + 1] = origin.y;
        posArr[i * 3 + 2] = origin.z;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.13,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const points = new THREE.Points(pGeo, pMat);
      points.frustumCulled = false;
      points.visible = false;
      scene.add(points);
      particleStreams.push({
        points,
        geo: pGeo,
        origins: streamOrigins,
        phases,
        angles,
        speeds,
        zoneId: zid,
        active: false,
      });

      // Place 4 plants inside the raised bed
      const zonePlants = stateRef.current.plants.filter((p) => p.zoneId === zid);
      zonePlants.forEach((plant) => {
        const [ox, oz] = PLANT_OFFSETS[plant.slotIndex % 4];
        const built = buildPlantModel(plant.species);
        built.group.position.set(ox, bedH - 0.08, oz);
        bedGroup.add(built.group);
        plantMap[plant.id] = built;
        plantPositions[plant.id] = new THREE.Vector3(
          center.x + ox,
          0.06 + bedH + 1.05,
          center.z + oz,
        );

        // Simplified invisible hit box for snappy plant clicking
        const hitBox = new THREE.Mesh(
          new THREE.CylinderGeometry(0.68, 0.68, 1.45, 10),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitBox.position.set(center.x + ox, 0.06 + bedH + 0.62, center.z + oz);
        scene.add(hitBox);
        registerClickable(hitBox, { kind: 'plant', id: plant.id });
      });
    });

    // PVC Pipe Network with translucent outer tubes + flowing water beads inside
    const pipeOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.62,
    });
    const pulseMatActive = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    const pulseMatInactive = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.22 });
    const pipePulses: PipePulse[] = [];

    const addPipe = (pts: [number, number, number][], zoneId: ZoneId | 'MAIN', radius = 0.075) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), pipeOuterMat);
      tube.castShadow = true;
      scene.add(tube);

      const beadCount = zoneId === 'MAIN' ? 6 : 9;
      const beadGeo = new THREE.SphereGeometry(radius * 0.72, 8, 6);
      const meshes: THREE.Mesh[] = [];
      for (let i = 0; i < beadCount; i++) {
        const m = new THREE.Mesh(beadGeo, pulseMatInactive);
        scene.add(m);
        meshes.push(m);
      }
      pipePulses.push({ curve, meshes, zoneId, speed: zoneId === 'MAIN' ? 0.48 : 0.34 });
    };

    // Main supply: Tank -> Pump -> Manifold
    addPipe([[-1.45, 1.55, -6.5], [-0.95, 0.56, -6.5], [-0.25, 0.56, -6.5]], 'MAIN', 0.09);
    addPipe([[0.92, 0.56, -6.5], [0.92, 0.54, -5.6], [0.6, 0.54, -4.5]], 'MAIN', 0.085);

    // Branch lines: Manifold -> Zone A, B, C, D
    addPipe([[-0.55, 0.54, -4.5], [-1.3, 0.22, -4.0], [-1.3, 0.22, -1.4], [-4.2, 0.34, -1.4]], 'A', 0.068);
    addPipe([[0.22, 0.54, -4.5], [1.25, 0.22, -4.0], [1.25, 0.22, -1.4], [4.2, 0.34, -1.4]], 'B', 0.068);
    addPipe([[0.98, 0.54, -4.5], [-0.85, 0.2, -3.5], [-0.85, 0.2, 4.0], [-4.2, 0.34, 4.0]], 'C', 0.068);
    addPipe([[1.75, 0.54, -4.5], [0.92, 0.2, -3.5], [0.92, 0.2, 4.0], [4.2, 0.34, 4.0]], 'D', 0.068);

    // Raycasting Setup
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // user orbited/dragged

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0) {
        const entity = hits[0].object.userData.selectEntity as SelectedEntity;
        if (entity) onSelectRef.current(entity);
      } else {
        onSelectRef.current(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    let lastHover = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHover < 65) return;
      lastHover = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop with software WebGL pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastLcdUpdate = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      elapsed += dt;

      const s = stateRef.current;
      const sel = selectedRef.current;

      // Smooth damped camera preset transitions
      if (cameraGoalRef.current) {
        _targetPos.set(...cameraGoalRef.current.pos);
        _targetLook.set(...cameraGoalRef.current.target);
        const lambda = 4.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, lambda, dt);
        if (camera.position.distanceTo(_targetPos) < 0.08 && controls.target.distanceTo(_targetLook) < 0.06) {
          cameraGoalRef.current = null;
        }
      }
      controls.update();

      // Update Tank Water Level
      const tankRatio = THREE.MathUtils.clamp(s.tank.currentL / Math.max(1, s.tank.capacityL), 0.01, 1);
      const targetWH = tankHandle.maxWaterHeight * tankRatio;
      tankHandle.waterMesh.scale.y = targetWH;
      tankHandle.waterMesh.position.y = tankHandle.baseWaterY + targetWH * 0.5;
      tankHandle.waterSurface.position.y = tankHandle.baseWaterY + targetWH + (s.pumpOn ? Math.sin(elapsed * 5) * 0.018 : 0);

      // Update Pump rotor, status beacon & pressure gauge needle
      if (s.pumpOn) {
        pumpHandle.rotor.rotation.x += dt * 16;
        pumpHandle.statusLightMat.color.setHex(0x16a34a);
        pumpHandle.statusLightMat.emissive.setHex(0x16a34a);
        pumpHandle.gaugeNeedle.rotation.z = THREE.MathUtils.damp(
          pumpHandle.gaugeNeedle.rotation.z,
          -0.9 + Math.sin(elapsed * 9) * 0.08,
          6,
          dt,
        );
      } else {
        const isWarn = s.pumpStatus === 'dry_protect';
        const isStop = s.pumpStatus === 'emergency_stop';
        const hex = isStop ? 0xdc2626 : isWarn ? 0xd97706 : 0x64748b;
        pumpHandle.statusLightMat.color.setHex(hex);
        pumpHandle.statusLightMat.emissive.setHex(hex);
        pumpHandle.gaugeNeedle.rotation.z = THREE.MathUtils.damp(pumpHandle.gaugeNeedle.rotation.z, 1.4, 4, dt);
      }

      // Control Box LED & LCD Screen (throttled texture update every ~500ms)
      const cHex = s.pumpStatus === 'emergency_stop' ? 0xdc2626 : s.pumpStatus === 'dry_protect' ? 0xd97706 : s.pumpOn ? 0x16a34a : 0x38bdf8;
      controlBoxHandle.ledMat.color.setHex(cHex);
      controlBoxHandle.ledMat.emissive.setHex(cHex);

      if (now - lastLcdUpdate > 450) {
        lastLcdUpdate = now;
        const avgM = s.plants.reduce((acc, p) => acc + p.moisture, 0) / Math.max(1, s.plants.length);
        const activeZ = (['A', 'B', 'C', 'D'] as ZoneId[]).filter((z) => s.zones[z].valveOpen && s.pumpOn);
        controlBoxHandle.lcd.update({
          mode: s.mode,
          pumpOn: s.pumpOn,
          pumpStatus: s.pumpStatus,
          avgMoisture: avgM,
          tankPct: (s.tank.currentL / Math.max(1, s.tank.capacityL)) * 100,
          tempC: s.environment.temperatureC,
          activeZones: activeZ,
        });
      }

      // Update Zones: soil darkness, valves, sprinklers, droplets
      (['A', 'B', 'C', 'D'] as ZoneId[]).forEach((zid) => {
        const z = s.zones[zid];
        const zAvg = getZoneAvgMoisture(s, zid);
        const wetFactor = THREE.MathUtils.clamp(zAvg / 100, 0, 1);
        _soilTmp.copy(_dryColor).lerp(_wetColor, wetFactor);
        soilMats[zid].color.copy(_soilTmp);
        soilMats[zid].roughness = THREE.MathUtils.lerp(0.97, 0.72, wetFactor);

        const flowing = s.pumpOn && z.valveOpen;

        // Solenoid valve handle angle
        manifoldHandle.valveHandles[zid].rotation.y = THREE.MathUtils.damp(
          manifoldHandle.valveHandles[zid].rotation.y,
          z.valveOpen ? 0 : Math.PI / 2,
          8,
          dt,
        );
        manifoldHandle.valveLightMats[zid].color.setHex(flowing ? 0x0ea5e9 : z.valveOpen ? 0x16a34a : 0x64748b);
        manifoldHandle.valveLightMats[zid].emissive.setHex(flowing ? 0x0284c7 : 0x000000);
        manifoldHandle.valveLightMats[zid].emissiveIntensity = flowing ? 0.9 : 0;

        // Rotate sprinkler heads
        sprinklers[zid].forEach((sp) => {
          if (flowing) {
            sp.rotor.rotation.y += dt * 4.8;
            sp.statusMat.color.setHex(0x38bdf8);
            sp.statusMat.emissive.setHex(0x0284c7);
            sp.statusMat.emissiveIntensity = 0.8;
          } else {
            sp.statusMat.color.setHex(0x94a3b8);
            sp.statusMat.emissive.setHex(0x000000);
            sp.statusMat.emissiveIntensity = 0;
          }
        });
      });

      // Update Pipe Water Flow Pulse Beads
      pipePulses.forEach((pp) => {
        const active =
          pp.zoneId === 'MAIN'
            ? s.pumpOn
            : s.pumpOn && s.zones[pp.zoneId].valveOpen;
        pp.meshes.forEach((m, idx) => {
          m.material = active ? pulseMatActive : pulseMatInactive;
          const u = active ? (idx / pp.meshes.length + elapsed * pp.speed) % 1 : idx / pp.meshes.length;
          pp.curve.getPointAt(u, m.position);
          m.visible = active || idx % 2 === 0;
        });
      });

      // Update Water Spray Particle Streams
      particleStreams.forEach((ps) => {
        const flowing = s.pumpOn && s.zones[ps.zoneId].valveOpen;
        ps.points.visible = flowing;
        if (flowing) {
          const posAttr = ps.geo.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          const count = ps.phases.length;
          for (let i = 0; i < count; i++) {
            ps.phases[i] = (ps.phases[i] + dt * 1.45) % 1;
            const t = ps.phases[i];
            const origin = ps.origins[i % ps.origins.length];
            const a = ps.angles[i] + elapsed * 4.8;
            const r = ps.speeds[i] * t;
            const yArc = 1.05 * t - 2.3 * t * t;
            arr[i * 3] = origin.x + Math.cos(a) * r;
            arr[i * 3 + 1] = Math.max(0.62, origin.y + yArc);
            arr[i * 3 + 2] = origin.z + Math.sin(a) * r;
          }
          posAttr.needsUpdate = true;
        }
      });

      // Update individual plants: subtle breeze sway, sensor LED, selection ring
      s.plants.forEach((p, idx) => {
        const built = plantMap[p.id];
        if (!built) return;
        const meta = getMoistureMeta(p.moisture);
        built.sensorLedMat.color.setHex(meta.threeHex);
        built.sensorLedMat.emissive.setHex(meta.threeHex);

        // Gentle breeze sway + slight droop when severely dry
        const dryDroop = p.moisture <= 25 ? 0.14 : 0;
        built.foliageGroup.rotation.z = dryDroop + Math.sin(elapsed * 1.3 + idx * 0.7) * 0.025;
        built.foliageGroup.rotation.x = Math.cos(elapsed * 1.0 + idx * 0.9) * 0.02;

        const isSel =
          (sel?.kind === 'plant' && sel.id === p.id) ||
          (sel?.kind === 'zone' && sel.id === p.zoneId);
        built.selectionRing.visible = isSel;
      });

      renderer.render(scene, camera);

      // Update 2D projected crisp Thai DOM labels directly (no React re-render per frame!)
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;

      s.plants.forEach((p) => {
        const el = labelElsRef.current[p.id];
        if (!el) return;
        if (!s.showMoistureLabels) {
          el.style.display = 'none';
          return;
        }
        const wp = plantPositions[p.id];
        if (!wp) return;
        _projVec.copy(wp).project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.display = 'none';
          return;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) {
          el.style.display = 'none';
          return;
        }
        el.style.display = 'flex';
        el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      });

      (['A', 'B', 'C', 'D'] as ZoneId[]).forEach((zid) => {
        const el = zoneTagElsRef.current[zid];
        if (!el) return;
        const c = ZONE_CENTERS[zid];
        _projVec.set(c.x, 0.35, c.z + 2.35).project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.display = 'none';
          return;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        el.style.display = 'flex';
        el.style.transform = `translate(-50%, -50%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      });

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  const handlePreset = (p: CameraPreset) => {
    setActivePreset(p);
    controlsApiRef.current?.setPreset(p);
  };

  const tankPct = (state.tank.currentL / Math.max(1, state.tank.capacityL)) * 100;
  const activeZonesCount = (['A', 'B', 'C', 'D'] as ZoneId[]).filter(
    (z) => state.zones[z].valveOpen && state.pumpOn,
  ).length;

  const selectedPlant = selected?.kind === 'plant' ? state.plants.find((p) => p.id === selected.id) : null;
  const selectedZone =
    selected?.kind === 'zone'
      ? state.zones[selected.id]
      : selected?.kind === 'sprinkler'
        ? state.zones[selected.zoneId]
        : null;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-emerald-950/10 bg-[#dbeee9]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {webglError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#f3f7f4]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-emerald-950">โหมดสำรองการแสดงผล 3D</h3>
            <p className="mt-2 text-sm text-slate-600">{webglError}</p>
          </div>
        </div>
      )}

      {/* Projected 2D Soil Moisture Labels (Crisp Thai text over 3D scene) */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {state.plants.map((plant) => {
          const meta = getMoistureMeta(plant.moisture);
          const isSel = selected?.kind === 'plant' && selected.id === plant.id;
          return (
            <button
              key={plant.id}
              type="button"
              ref={(el) => {
                labelElsRef.current[plant.id] = el;
              }}
              onClick={() => onSelect({ kind: 'plant', id: plant.id })}
              style={{
                display: 'none',
                borderColor: isSel ? '#0284c7' : meta.borderColor,
              }}
              className={`pointer-events-auto absolute top-0 left-0 items-center gap-1 rounded-md border bg-white/94 px-1.5 py-0.5 text-[11px] font-medium text-slate-800 shadow-sm transition-shadow hover:shadow-md ${
                isSel ? 'ring-2 ring-sky-500/60' : ''
              }`}
              title={`${plant.name} — ${meta.label}`}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              <span className="font-mono-num font-semibold" style={{ color: meta.textColor }}>
                {Math.round(plant.moisture)}%
              </span>
            </button>
          );
        })}

        {(['A', 'B', 'C', 'D'] as ZoneId[]).map((zid) => {
          const z = state.zones[zid];
          const flowing = state.pumpOn && z.valveOpen;
          return (
            <div
              key={zid}
              ref={(el) => {
                zoneTagElsRef.current[zid] = el;
              }}
              style={{ display: 'none' }}
              className="pointer-events-auto absolute top-0 left-0 cursor-pointer items-center gap-1.5 rounded-md border border-slate-900/12 bg-white/92 px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow-sm"
              onClick={() => onSelect({ kind: 'zone', id: zid })}
            >
              <span className="inline-block h-2 w-2 rounded-xs" style={{ backgroundColor: z.accentColor }} />
              <span className="whitespace-nowrap">Zone {zid}: {z.name}</span>
              {flowing && <span className="text-sky-600">· กำลังรดน้ำ</span>}
            </div>
          );
        })}
      </div>

      {/* Top-Left Compact Telemetry Overlay (solid/rgba surface, no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-emerald-950/12 bg-white/94 px-3 py-1.5 text-xs text-slate-700 shadow-sm">
          <span className="font-semibold text-emerald-950">โหมดจำลอง 3D</span>
          <span className="text-slate-300">|</span>
          <span className="whitespace-nowrap">
            ปั๊ม:{' '}
            <strong
              className={
                state.pumpStatus === 'emergency_stop'
                  ? 'text-red-600'
                  : state.pumpStatus === 'dry_protect'
                    ? 'text-amber-600'
                    : state.pumpOn
                      ? 'text-emerald-700'
                      : 'text-slate-500'
              }
            >
              {state.pumpStatus === 'emergency_stop'
                ? 'หยุดฉุกเฉิน'
                : state.pumpStatus === 'dry_protect'
                  ? 'ป้องกันน้ำแห้ง'
                  : state.pumpOn
                    ? 'กำลังทำงาน'
                    : 'ปิด'}
            </strong>
          </span>
          <span className="text-slate-300">·</span>
          <span className="whitespace-nowrap font-mono-num">
            ถังน้ำ <strong className={tankPct <= state.tank.lowThresholdPct ? 'text-red-600' : 'text-sky-700'}>{tankPct.toFixed(0)}%</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span className="whitespace-nowrap">
            โซนรดน้ำ <strong className="font-mono-num text-emerald-800">{activeZonesCount}/4</strong>
          </span>
        </div>
      </div>

      {/* Top-Right Moisture Legend + Emergency Alert */}
      <div className="pointer-events-none absolute top-3 right-3 z-20 hidden flex-col items-end gap-2 sm:flex">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-emerald-950/12 bg-white/94 px-3 py-1.5 text-[11px] text-slate-700 shadow-sm">
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-red-600" /> 0-30% แห้ง
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-amber-600" /> 31-50% ต่ำ
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> 51-80% เหมาะสม
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-sky-600" /> 81-100% สูง
          </span>
        </div>

        {(state.pumpStatus === 'emergency_stop' || state.pumpStatus === 'dry_protect') && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-red-200 bg-red-50/96 px-3 py-1.5 text-xs font-medium text-red-800 shadow-sm">
            <OctagonAlert className="h-4 w-4 shrink-0" />
            <span>
              {state.pumpStatus === 'emergency_stop'
                ? 'ระบบหยุดฉุกเฉินทำงานอยู่'
                : 'น้ำในถังต่ำกว่าเกณฑ์ ระบบป้องกันปั๊มแห้งล็อกการทำงาน'}
            </span>
            {state.pumpStatus === 'emergency_stop' ? (
              <button
                type="button"
                onClick={onClearEmergencyStop}
                className="ml-1 rounded bg-red-700 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-800"
              >
                ปลดล็อก
              </button>
            ) : (
              <button
                type="button"
                onClick={onRefillTank}
                className="ml-1 rounded bg-sky-700 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-sky-800"
              >
                เติมน้ำเต็ม
              </button>
            )}
          </div>
        )}
      </div>

      {/* Contextual Click-to-Inspect Card (Top-Left below status badge, only when entity selected) */}
      {selected && (
        <div className="absolute top-14 left-3 z-30 w-72 max-w-[calc(100vw-2.5rem)] rounded-xl border border-emerald-950/15 bg-white/97 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-emerald-700">
                {selected.kind === 'plant' && `Zone ${selectedPlant?.zoneId} · เซนเซอร์ ${selectedPlant?.id}`}
                {selected.kind === 'zone' && `จัดการแปลงปลูก · Zone ${selected.id}`}
                {selected.kind === 'sprinkler' && `หัวสปริงเกอร์ · Zone ${selected.zoneId}`}
                {selected.kind === 'tank' && 'อุปกรณ์เก็บน้ำหลัก'}
                {selected.kind === 'pump' && 'อุปกรณ์ขับดันน้ำ'}
                {selected.kind === 'control_box' && 'หน่วยประมวลผล IoT (จำลอง)'}
              </p>
              <h4 className="mt-0.5 text-base font-semibold text-slate-900">
                {selected.kind === 'plant' && selectedPlant?.name}
                {selected.kind === 'zone' && `แปลง${selectedZone?.name}`}
                {selected.kind === 'sprinkler' && `สปริงเกอร์โซน ${selectedZone?.name}`}
                {selected.kind === 'tank' && 'ถังเก็บน้ำสำรอง 500 ลิตร'}
                {selected.kind === 'pump' && 'ปั๊มน้ำหอยโข่ง DC 12V'}
                {selected.kind === 'control_box' && 'ตู้ควบคุม ESP32 & Relay'}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="ปิดหน้าต่างข้อมูล"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selected.kind === 'plant' && selectedPlant && (() => {
            const meta = getMoistureMeta(selectedPlant.moisture);
            return (
              <div className="mt-3 space-y-3 text-xs text-slate-600">
                <p className="italic text-slate-500">{selectedPlant.scientificName}</p>
                <p>{selectedPlant.description}</p>
                <div className="rounded-lg border p-2.5" style={{ backgroundColor: meta.bgSoft, borderColor: meta.borderColor }}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">ความชื้นในดิน</span>
                    <span className="font-mono-num text-base font-bold" style={{ color: meta.textColor }}>
                      {selectedPlant.moisture.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/80">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${selectedPlant.moisture}%`, backgroundColor: meta.color }}
                    />
                  </div>
                  <p className="mt-1 font-medium" style={{ color: meta.textColor }}>
                    {meta.label} · {meta.actionHint}
                  </p>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-slate-700">ทดสอบปรับค่าเซนเซอร์</span>
                    <span className="font-mono-num text-slate-500">{Math.round(selectedPlant.moisture)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selectedPlant.moisture)}
                    onChange={(e) => onSetPlantMoisture(selectedPlant.id, Number(e.target.value))}
                    className="farm-slider w-full"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <span>น้ำสะสม: {selectedPlant.totalWaterReceivedL.toFixed(1)} L</span>
                  <span>ล่าสุด: {selectedPlant.lastWateredAt}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleZoneValve(selectedPlant.zoneId)}
                  className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                    state.zones[selectedPlant.zoneId].valveOpen
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-sky-600 hover:bg-sky-700'
                  }`}
                >
                  {state.zones[selectedPlant.zoneId].valveOpen
                    ? `ปิดวาล์วรดน้ำ Zone ${selectedPlant.zoneId}`
                    : `เปิดวาล์วรดน้ำ Zone ${selectedPlant.zoneId}`}
                </button>
              </div>
            );
          })()}

          {(selected.kind === 'zone' || selected.kind === 'sprinkler') && selectedZone && (() => {
            const avg = getZoneAvgMoisture(state, selectedZone.id);
            const meta = getMoistureMeta(avg);
            return (
              <div className="mt-3 space-y-3 text-xs text-slate-600">
                <p>{selectedZone.description}</p>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-[11px] text-slate-500">ความชื้นเฉลี่ย</div>
                    <div className="font-mono-num text-base font-bold" style={{ color: meta.textColor }}>
                      {avg.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-[11px] text-slate-500">ใช้น้ำวันนี้</div>
                    <div className="font-mono-num text-base font-bold text-sky-700">
                      {selectedZone.waterUsedTodayL.toFixed(1)} L
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  เกณฑ์รดน้ำอัตโนมัติ: <strong className="font-mono-num text-slate-700">{selectedZone.targetMin}% – {selectedZone.targetMax}%</strong>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleZoneValve(selectedZone.id)}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                      selectedZone.valveOpen ? 'bg-slate-700 hover:bg-slate-800' : 'bg-sky-600 hover:bg-sky-700'
                    }`}
                  >
                    {selectedZone.valveOpen ? 'ปิดสปริงเกอร์' : 'เปิดสปริงเกอร์'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulateDryZone(selectedZone.id)}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
                  >
                    จำลองดินแห้ง
                  </button>
                </div>
              </div>
            );
          })()}

          {selected.kind === 'tank' && (
            <div className="mt-3 space-y-3 text-xs text-slate-600">
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sky-900">ระดับน้ำปัจจุบัน</span>
                  <span className="font-mono-num text-lg font-bold text-sky-700">{tankPct.toFixed(0)}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white">
                  <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${tankPct}%` }} />
                </div>
                <p className="mt-1.5 font-mono-num text-[11px] text-sky-800">
                  {state.tank.currentL.toFixed(1)} / {state.tank.capacityL} ลิตร · ตัดการทำงานที่ {state.tank.lowThresholdPct}%
                </p>
              </div>
              <button
                type="button"
                onClick={onRefillTank}
                className="w-full rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                เติมน้ำถังเต็ม (500 ลิตร)
              </button>
            </div>
          )}

          {selected.kind === 'pump' && (
            <div className="mt-3 space-y-3 text-xs text-slate-600">
              <p>ควบคุมแรงดันน้ำผ่านท่อ PVC ไปยังวาล์วโซน A–D พร้อมระบบตัดไฟเมื่อระดับน้ำในถังต่ำกว่าเกณฑ์</p>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-slate-50 p-2">
                  <div className="text-[11px] text-slate-500">เปิดใช้งานวันนี้</div>
                  <div className="font-mono-num text-base font-bold text-emerald-700">{state.pumpTotalRunsToday} ครั้ง</div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <div className="text-[11px] text-slate-500">เวลาสะสม</div>
                  <div className="font-mono-num text-base font-bold text-slate-800">
                    {Math.round(state.pumpActiveSecondsToday)} วิ.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onTogglePump}
                className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                  state.pumpOn ? 'bg-slate-700 hover:bg-slate-800' : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {state.pumpOn ? 'ปิดปั๊มน้ำ' : 'เปิดปั๊มน้ำ'}
              </button>
            </div>
          )}

          {selected.kind === 'control_box' && (
            <div className="mt-3 space-y-2.5 text-xs text-slate-600">
              <p>จำลองบอร์ดไมโครคอนโทรลเลอร์ ESP32 เชื่อมต่อเซนเซอร์ DHT22, Soil Moisture 4 ช่อง และโมดูล Relay ควบคุมปั๊ม/วาล์ว</p>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                หมายเหตุ: ขณะนี้ทำงานใน<strong>โหมดจำลอง</strong> ยังไม่ได้เชื่อมต่อฮาร์ดแวร์จริง
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-mono-num text-[11px]">
                <span>อุณหภูมิ DHT22: {state.environment.temperatureC.toFixed(1)}°C</span>
                <span>อากาศ: {Math.round(state.environment.airHumidityPct)}% RH</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="pointer-events-none absolute right-0 bottom-3 left-0 z-20 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1 rounded-full border border-emerald-950/12 bg-white/94 px-3 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:bg-white"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span className="whitespace-nowrap">{dockOpen ? 'ซ่อนแถบควบคุม 3D' : 'แสดงแถบควบคุม 3D'}</span>
        </button>

        {dockOpen && (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-emerald-950/12 bg-white/95 px-2.5 py-2 shadow-lg">
            {/* Camera Presets */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100/90 p-0.5">
              {(
                [
                  { id: 'isometric', label: 'Isometric' },
                  { id: 'top', label: 'Top View' },
                  { id: 'tank', label: 'ถัง/ปั๊ม' },
                ] as { id: CameraPreset; label: string }[]
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handlePreset(cam.id)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    activePreset === cam.id
                      ? 'bg-white text-emerald-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            {/* Zoom & Reset */}
            <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
              <button
                type="button"
                onClick={() => controlsApiRef.current?.zoom(0.8)}
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                title="ขยาย (Zoom In)"
                aria-label="ขยายมุมมอง"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => controlsApiRef.current?.zoom(1.25)}
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                title="ย่อ (Zoom Out)"
                aria-label="ย่อมุมมอง"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handlePreset('isometric')}
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                title="รีเซ็ตมุมกล้อง"
                aria-label="รีเซ็ตมุมกล้อง"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleLabels}
                className={`rounded-md p-1.5 transition-colors ${
                  state.showMoistureLabels
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
                title="แสดง/ซ่อนค่าความชื้นบนต้นไม้"
                aria-label="สลับป้ายความชื้น"
              >
                {state.showMoistureLabels ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
            </div>

            {/* Sim & Mode Controls */}
            <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2">
              <button
                type="button"
                onClick={onToggleSimRunning}
                className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {state.simRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{state.simRunning ? 'พักเวลา' : 'เดินเวลา'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleMode}
                className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  state.mode === 'auto'
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-sky-700 text-white hover:bg-sky-800'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>{state.mode === 'auto' ? 'Auto' : 'Manual'}</span>
              </button>
              <button
                type="button"
                onClick={onTogglePump}
                className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  state.pumpOn
                    ? 'bg-sky-600 text-white hover:bg-sky-700'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>{state.pumpOn ? 'ปิดปั๊ม' : 'เปิดปั๊ม'}</span>
              </button>
              <button
                type="button"
                onClick={state.emergencyStop ? onClearEmergencyStop : onEmergencyStop}
                className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold text-white transition-colors ${
                  state.emergencyStop
                    ? 'bg-slate-700 hover:bg-slate-800'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                <OctagonAlert className="h-3.5 w-3.5" />
                <span>{state.emergencyStop ? 'ปลดล็อก' : 'หยุดฉุกเฉิน'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Discreet hint */}
      <div className="pointer-events-none absolute right-3 bottom-3 z-10 hidden items-center gap-1 text-[10px] text-slate-600/80 xl:flex">
        <Tag className="h-3 w-3" />
        <span>ลากหมุน · เลื่อนซูม · คลิกต้นไม้/อุปกรณ์เพื่อดูข้อมูล</span>
        <Maximize2 className="ml-1 h-3 w-3" />
        <Droplets className="ml-1 h-3 w-3 text-sky-600" />
      </div>
    </div>
  );
}
