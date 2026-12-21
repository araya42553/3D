import * as THREE from 'three';
import { PlantSpecies } from '../../types/farm';

const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f7d32, roughness: 0.78, metalness: 0.0 });
const darkLeafMat = new THREE.MeshStandardMaterial({ color: 0x26612a, roughness: 0.65, metalness: 0.02 });
const midLeafMat = new THREE.MeshStandardMaterial({ color: 0x3c8f3b, roughness: 0.68, metalness: 0.02 });
const brightLeafMat = new THREE.MeshStandardMaterial({ color: 0x5ca941, roughness: 0.72, metalness: 0.0 });
const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.92, metalness: 0.0 });
const stakeMat = new THREE.MeshStandardMaterial({ color: 0x9c7b55, roughness: 0.88, metalness: 0.0 });
const metalProbeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
const sensorBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.08 });
const sensorDarkCapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.15 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29238, roughness: 0.3, metalness: 0.82 });
const pvcDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.12 });

function makePetalCluster(petalColor: number, centerColor: number, petalCount: number, radius: number, petalScale: [number, number, number]): THREE.Group {
  const g = new THREE.Group();
  const petalMat = new THREE.MeshStandardMaterial({ color: petalColor, roughness: 0.62, metalness: 0.02 });
  const centerMat = new THREE.MeshStandardMaterial({ color: centerColor, roughness: 0.8, metalness: 0.0 });
  const pGeo = new THREE.SphereGeometry(0.11, 8, 6);

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2;
    const p = new THREE.Mesh(pGeo, petalMat);
    p.scale.set(petalScale[0], petalScale[1], petalScale[2]);
    p.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    p.rotation.y = -a;
    p.castShadow = true;
    g.add(p);
  }
  const c = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.68, radius * 0.58, 0.08, 12), centerMat);
  c.castShadow = true;
  g.add(c);
  return g;
}

function makeLeafBlade(len: number, width: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.SphereGeometry(0.5, 8, 6);
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(width, 0.04, len);
  m.castShadow = true;
  return m;
}

export interface PlantBuildResult {
  group: THREE.Group;
  foliageGroup: THREE.Group;
  sensorLedMat: THREE.MeshStandardMaterial;
  selectionRing: THREE.Mesh;
}

export function buildPlantModel(species: PlantSpecies): PlantBuildResult {
  const group = new THREE.Group();
  const foliageGroup = new THREE.Group();
  group.add(foliageGroup);

  // Subtle base soil mound around plant root
  const moundMat = new THREE.MeshStandardMaterial({ color: 0x4f3a29, roughness: 0.96, metalness: 0.0 });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.09, 12), moundMat);
  mound.position.y = 0.045;
  mound.receiveShadow = true;
  group.add(mound);

  switch (species) {
    case 'sunflower': {
      for (let s = 0; s < 2; s++) {
        const ox = s === 0 ? -0.1 : 0.14;
        const oz = s === 0 ? 0.05 : -0.12;
        const h = s === 0 ? 1.15 : 0.85;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, h, 8), stemMat);
        stem.position.set(ox, h / 2, oz);
        stem.castShadow = true;
        foliageGroup.add(stem);

        for (let l = 0; l < 3; l++) {
          const leaf = makeLeafBlade(0.32, 0.2, midLeafMat);
          const a = l * 2.1 + s;
          leaf.position.set(ox + Math.cos(a) * 0.18, 0.28 + l * 0.18, oz + Math.sin(a) * 0.18);
          leaf.rotation.set(0.25, -a, 0);
          foliageGroup.add(leaf);
        }

        const head = makePetalCluster(0xfacc15, 0x451a03, 12, 0.2, [1.1, 0.35, 0.52]);
        head.position.set(ox, h + 0.04, oz + 0.04);
        head.rotation.x = 0.9;
        head.rotation.z = s === 0 ? 0.18 : -0.25;
        foliageGroup.add(head);
      }
      break;
    }

    case 'marigold': {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), darkLeafMat);
      bush.position.y = 0.26;
      bush.scale.set(1.15, 0.82, 1.15);
      bush.castShadow = true;
      foliageGroup.add(bush);

      const offsets: [number, number, number][] = [
        [0, 0.56, 0],
        [-0.2, 0.44, 0.14],
        [0.2, 0.42, 0.1],
        [0.06, 0.46, -0.2],
        [-0.14, 0.4, -0.14],
      ];
      const fMat1 = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
      const fMat2 = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65 });
      offsets.forEach(([x, y, z], i) => {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, y - 0.18, 6), stemMat);
        st.position.set(x * 0.7, (y + 0.18) / 2, z * 0.7);
        foliageGroup.add(st);
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(i === 0 ? 0.13 : 0.1, 1), i % 2 === 0 ? fMat1 : fMat2);
        puff.position.set(x, y, z);
        puff.scale.set(1, 0.82, 1);
        puff.castShadow = true;
        foliageGroup.add(puff);
      });
      break;
    }

    case 'rose': {
      const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), darkLeafMat);
      base.position.y = 0.28;
      base.scale.set(1.0, 0.9, 1.0);
      base.castShadow = true;
      foliageGroup.add(base);

      const roseColors = [0xdc2626, 0xe11d48, 0xb91c1c, 0xf43f5e];
      const pts: [number, number, number][] = [
        [0, 0.68, 0],
        [-0.18, 0.56, 0.15],
        [0.19, 0.54, 0.1],
        [0.05, 0.58, -0.18],
      ];
      pts.forEach(([x, y, z], i) => {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, y - 0.1, 6), stemMat);
        st.position.set(x * 0.65, (y + 0.1) / 2, z * 0.65);
        foliageGroup.add(st);
        const head = makePetalCluster(roseColors[i % roseColors.length], 0x881337, 7, 0.085, [0.9, 0.6, 0.7]);
        head.position.set(x, y, z);
        head.rotation.x = 0.25 * (i % 2 === 0 ? 1 : -1);
        foliageGroup.add(head);
      });
      break;
    }

    case 'tulip': {
      const colors = [0xec4899, 0xf472b6, 0xdb2777, 0xf9a8d4, 0xf43f5e];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.2;
        const ox = Math.cos(a) * r;
        const oz = Math.sin(a) * r;
        const h = 0.52 + (i % 2) * 0.1;

        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, h, 6), midLeafMat);
        st.position.set(ox, h / 2, oz);
        foliageGroup.add(st);

        const leaf = makeLeafBlade(0.36, 0.11, midLeafMat);
        leaf.position.set(ox + Math.cos(a) * 0.08, 0.22, oz + Math.sin(a) * 0.08);
        leaf.rotation.set(-0.95, -a, 0);
        foliageGroup.add(leaf);

        const cupMat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.52, metalness: 0.04 });
        const cup = new THREE.Mesh(new THREE.LatheGeometry([
          new THREE.Vector2(0.02, 0),
          new THREE.Vector2(0.075, 0.05),
          new THREE.Vector2(0.095, 0.13),
          new THREE.Vector2(0.068, 0.19),
        ], 10), cupMat);
        cup.position.set(ox, h - 0.02, oz);
        cup.castShadow = true;
        foliageGroup.add(cup);
      }
      break;
    }

    case 'monstera': {
      const heartMat = new THREE.MeshStandardMaterial({ color: 0x1e6036, roughness: 0.45, metalness: 0.05 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const h = 0.48 + (i % 3) * 0.14;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, h, 6), stemMat);
        stem.position.set(Math.cos(a) * 0.11, h / 2, Math.sin(a) * 0.11);
        stem.rotation.z = -Math.cos(a) * 0.38;
        stem.rotation.x = Math.sin(a) * 0.38;
        foliageGroup.add(stem);

        const leaf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.025, 7), heartMat);
        leaf.scale.set(1.15, 1, 0.92);
        leaf.position.set(Math.cos(a) * 0.28, h + 0.02, Math.sin(a) * 0.28);
        leaf.rotation.set(Math.sin(a) * 0.48, -a, -Math.cos(a) * 0.48);
        leaf.castShadow = true;
        foliageGroup.add(leaf);
      }
      break;
    }

    case 'fern': {
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const tier = i % 2;
        const len = tier === 0 ? 0.56 : 0.42;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.11, len, 5), tier === 0 ? midLeafMat : brightLeafMat);
        frond.scale.set(1, 1, 0.24);
        frond.position.set(Math.cos(a) * 0.22, tier === 0 ? 0.28 : 0.38, Math.sin(a) * 0.22);
        frond.rotation.y = -a + Math.PI / 2;
        frond.rotation.x = tier === 0 ? 1.05 : 0.72;
        frond.castShadow = true;
        foliageGroup.add(frond);
      }
      break;
    }

    case 'snake_plant': {
      const swordMat = new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.48, metalness: 0.04 });
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0xb7c75b, roughness: 0.5, metalness: 0.04 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.13;
        const h = 0.62 + (i % 3) * 0.14;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.024), i % 2 === 0 ? swordMat : edgeMat);
        blade.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
        blade.rotation.y = -a;
        blade.rotation.z = (i === 0 ? 0 : 0.1) * (i % 2 === 0 ? 1 : -1);
        blade.castShadow = true;
        foliageGroup.add(blade);
      }
      break;
    }

    case 'boxwood': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.28, 8), barkMat);
      trunk.position.y = 0.14;
      trunk.castShadow = true;
      foliageGroup.add(trunk);

      const lower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 2), darkLeafMat);
      lower.position.y = 0.46;
      lower.scale.set(1.06, 0.92, 1.06);
      lower.castShadow = true;
      foliageGroup.add(lower);

      const upper = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 2), midLeafMat);
      upper.position.y = 0.84;
      upper.castShadow = true;
      foliageGroup.add(upper);
      break;
    }

    case 'tomato': {
      // Wooden stake
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 1.08, 6), stakeMat);
      stake.position.set(-0.08, 0.54, -0.06);
      stake.castShadow = true;
      foliageGroup.add(stake);

      const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), midLeafMat);
      canopy1.position.set(0.04, 0.38, 0.02);
      canopy1.scale.set(1.1, 0.95, 1.05);
      canopy1.castShadow = true;
      foliageGroup.add(canopy1);

      const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), brightLeafMat);
      canopy2.position.set(0.02, 0.72, 0.04);
      canopy2.castShadow = true;
      foliageGroup.add(canopy2);

      // Ripe red cherry tomatoes
      const tomMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.06 });
      const tPos: [number, number, number][] = [
        [0.24, 0.38, 0.14],
        [-0.14, 0.46, 0.21],
        [0.18, 0.68, 0.17],
        [-0.08, 0.78, 0.19],
        [0.14, 0.56, -0.17],
        [0.22, 0.28, -0.05],
      ];
      tPos.forEach(([x, y, z]) => {
        const tom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), tomMat);
        tom.position.set(x, y, z);
        tom.castShadow = true;
        foliageGroup.add(tom);
      });
      break;
    }

    case 'lettuce': {
      const innerMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.74 });
      for (let ring = 0; ring < 3; ring++) {
        const count = ring === 0 ? 7 : ring === 1 ? 6 : 4;
        const rad = ring === 0 ? 0.22 : ring === 1 ? 0.14 : 0.06;
        const tilt = ring === 0 ? 0.95 : ring === 1 ? 0.55 : 0.25;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + ring * 0.5;
          const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16 - ring * 0.025, 8, 6), ring === 2 ? innerMat : brightLeafMat);
          lf.scale.set(0.9, 0.28, 1.15);
          lf.position.set(Math.cos(a) * rad, 0.12 + ring * 0.06, Math.sin(a) * rad);
          lf.rotation.set(tilt * Math.sin(a), -a, -tilt * Math.cos(a));
          lf.castShadow = true;
          foliageGroup.add(lf);
        }
      }
      break;
    }

    case 'chili': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.34, 7), stemMat);
      trunk.position.y = 0.17;
      foliageGroup.add(trunk);

      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), darkLeafMat);
      bush.position.y = 0.45;
      bush.scale.set(1.1, 0.92, 1.1);
      bush.castShadow = true;
      foliageGroup.add(bush);

      const chiliMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.05 });
      const chPos: [number, number, number][] = [
        [0.2, 0.36, 0.14],
        [-0.2, 0.4, 0.12],
        [0.06, 0.52, 0.24],
        [-0.08, 0.38, -0.22],
        [0.18, 0.5, -0.1],
      ];
      chPos.forEach(([x, y, z], i) => {
        const pod = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.15, 7), chiliMat);
        pod.position.set(x, y, z);
        pod.rotation.x = Math.PI + (i % 2 === 0 ? 0.2 : -0.15);
        pod.rotation.z = (i % 3 - 1) * 0.22;
        pod.castShadow = true;
        foliageGroup.add(pod);
      });
      break;
    }

    case 'basil': {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const ox = Math.cos(a) * 0.14;
        const oz = Math.sin(a) * 0.14;
        const h = 0.42 + (i % 2) * 0.08;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, h, 6), stemMat);
        st.position.set(ox, h / 2, oz);
        foliageGroup.add(st);

        const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 1), midLeafMat);
        top.position.set(ox, h, oz);
        top.scale.set(1.1, 0.85, 1.1);
        top.castShadow = true;
        foliageGroup.add(top);

        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.72 }));
        spike.position.set(ox, h + 0.16, oz);
        foliageGroup.add(spike);
      }
      break;
    }

    case 'mango':
    case 'lemon':
    case 'orange':
    case 'guava': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.105, 0.78, 9), barkMat);
      trunk.position.y = 0.39;
      trunk.castShadow = true;
      foliageGroup.add(trunk);

      // Branch stubs
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.36, 7), barkMat);
      b1.position.set(0.12, 0.72, 0.05);
      b1.rotation.z = -0.58;
      foliageGroup.add(b1);

      const canopyColor =
        species === 'mango' ? 0x256d2c :
        species === 'lemon' ? 0x378532 :
        species === 'orange' ? 0x2d7a2d : 0x458d3c;
      const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.7, metalness: 0.02 });

      const cMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 1), canopyMat);
      cMain.position.set(0, 1.06, 0);
      cMain.scale.set(1.12, 0.92, 1.12);
      cMain.castShadow = true;
      foliageGroup.add(cMain);

      const cSide1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), midLeafMat);
      cSide1.position.set(0.28, 0.98, 0.16);
      cSide1.castShadow = true;
      foliageGroup.add(cSide1);

      const cSide2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), darkLeafMat);
      cSide2.position.set(-0.26, 1.02, -0.14);
      cSide2.castShadow = true;
      foliageGroup.add(cSide2);

      const fruitColor =
        species === 'mango' ? 0xfbbf24 :
        species === 'lemon' ? 0x84cc16 :
        species === 'orange' ? 0xf97316 : 0xa3e635;
      const fruitMat = new THREE.MeshStandardMaterial({ color: fruitColor, roughness: 0.34, metalness: 0.05 });

      const fOffsets: [number, number, number][] = [
        [0.34, 0.88, 0.24],
        [-0.31, 0.92, 0.2],
        [0.14, 0.84, 0.38],
        [-0.16, 1.16, 0.34],
        [0.24, 1.18, -0.22],
        [-0.28, 0.94, -0.26],
      ];
      fOffsets.forEach(([x, y, z]) => {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(species === 'mango' ? 0.075 : 0.068, 10, 8), fruitMat);
        if (species === 'mango') fruit.scale.set(0.85, 1.25, 0.85);
        fruit.position.set(x, y, z);
        fruit.castShadow = true;
        foliageGroup.add(fruit);
      });
      break;
    }
  }

  // Soil Moisture Sensor Probe embedded next to the plant
  const sensor = new THREE.Group();
  sensor.position.set(0.36, 0, 0.24);
  for (const dx of [-0.028, 0.028]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.012), metalProbeMat);
    prong.position.set(dx, 0.1, 0);
    sensor.add(prong);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.075), sensorBodyMat);
  head.position.y = 0.26;
  head.castShadow = true;
  sensor.add(head);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.085), sensorDarkCapMat);
  cap.position.y = 0.35;
  sensor.add(cap);

  const sensorLedMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    emissive: 0x16a34a,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.012), sensorLedMat);
  led.position.set(0, 0.28, 0.042);
  sensor.add(led);
  group.add(sensor);

  // Subtle selection highlight ring on soil surface
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.56, 24),
    new THREE.MeshBasicMaterial({ color: 0x0284c7, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.02;
  selectionRing.visible = false;
  group.add(selectionRing);

  return { group, foliageGroup, sensorLedMat, selectionRing };
}

export interface SprinklerHandle {
  group: THREE.Group;
  rotor: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
}

export function buildSprinklerHead(): SprinklerHandle {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 12), pvcDarkMat);
  base.position.y = 0.04;
  group.add(base);

  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.52, 10), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.25 }));
  riser.position.y = 0.3;
  riser.castShadow = true;
  group.add(riser);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 12), brassMat);
  collar.position.y = 0.56;
  group.add(collar);

  const rotor = new THREE.Group();
  rotor.position.y = 0.62;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12), brassMat);
  rotor.add(hub);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), brassMat);
  arm.rotation.z = Math.PI / 2;
  arm.position.y = 0.015;
  rotor.add(arm);

  for (const sx of [-0.17, 0.17]) {
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 8), pvcDarkMat);
    nozzle.position.set(sx, 0.04, 0);
    nozzle.rotation.z = sx < 0 ? 0.55 : -0.55;
    rotor.add(nozzle);
  }

  const statusMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x000000, emissiveIntensity: 0.0, roughness: 0.3 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), statusMat);
  cap.position.y = 0.06;
  rotor.add(cap);

  group.add(rotor);
  return { group, rotor, statusMat };
}
