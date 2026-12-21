import * as THREE from 'three';
import { ZoneId } from '../../types/farm';
import { createControlBoxLcd, createPressureGaugeTexture, LcdScreenHandle } from './proceduralTextures';

export interface TankHandle {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  waterSurface: THREE.Mesh;
  maxWaterHeight: number;
  baseWaterY: number;
}

export function buildWaterTank(stoneTex: THREE.CanvasTexture): TankHandle {
  const group = new THREE.Group();

  // Elevated concrete pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.28, 3.2),
    new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xdbe2de, roughness: 0.9, metalness: 0.02 }),
  );
  pad.position.y = 0.14;
  pad.receiveShadow = true;
  pad.castShadow = true;
  group.add(pad);

  // Steel frame legs
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.8 });
  const frameH = 1.05;
  for (const sx of [-0.95, 0.95]) {
    for (const sz of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, frameH, 0.14), steelMat);
      leg.position.set(sx, 0.28 + frameH / 2, sz);
      leg.castShadow = true;
      group.add(leg);
    }
  }
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.14, 24), steelMat);
  deck.position.y = 0.28 + frameH + 0.07;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Cross braces
  const brace = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.08), steelMat);
  brace.position.set(0, 0.72, 0.95);
  group.add(brace);
  const braceBack = brace.clone();
  braceBack.position.z = -0.95;
  group.add(braceBack);

  const tankBaseY = 0.28 + frameH + 0.14;
  const tankH = 2.55;
  const tankR = 1.12;

  // Outer translucent shell so live water level is unmistakable!
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    clearcoat: 0.9,
  });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, tankH, 28), shellMat);
  shell.position.y = tankBaseY + tankH / 2;
  shell.renderOrder = 2;
  group.add(shell);

  // Structural horizontal reinforcing ribs
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.35, metalness: 0.25 });
  for (let i = 0; i < 4; i++) {
    const ry = tankBaseY + 0.25 + i * 0.72;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(tankR + 0.025, 0.045, 8, 32), ribMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    rib.castShadow = true;
    group.add(rib);
  }

  // Animated inner water volume
  const maxWaterHeight = tankH - 0.18;
  const baseWaterY = tankBaseY + 0.06;
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.15,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
  });
  const waterMesh = new THREE.Mesh(new THREE.CylinderGeometry(tankR - 0.08, tankR - 0.08, 1, 24), waterMat);
  waterMesh.position.y = baseWaterY + maxWaterHeight * 0.77 * 0.5;
  waterMesh.scale.y = maxWaterHeight * 0.77;
  waterMesh.renderOrder = 1;
  group.add(waterMesh);

  const waterSurface = new THREE.Mesh(
    new THREE.CircleGeometry(tankR - 0.08, 24),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.92 }),
  );
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.y = baseWaterY + maxWaterHeight * 0.77;
  waterSurface.renderOrder = 1;
  group.add(waterSurface);

  // Top dome lid & cap
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(tankR * 0.94, tankR + 0.04, 0.24, 28), ribMat);
  lid.position.y = tankBaseY + tankH + 0.12;
  lid.castShadow = true;
  group.add(lid);

  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.14, 16), steelMat);
  hatch.position.set(0, tankBaseY + tankH + 0.28, 0);
  group.add(hatch);

  // Maintenance ladder on side
  const ladder = new THREE.Group();
  ladder.position.set(-tankR - 0.18, 0.28, 0);
  for (const dz of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, tankBaseY + tankH - 0.2, 6), steelMat);
    rail.position.set(0, (tankBaseY + tankH) / 2 - 0.1, dz);
    ladder.add(rail);
  }
  for (let y = 0.5; y < tankBaseY + tankH - 0.3; y += 0.42) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6), steelMat);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(0, y, 0);
    ladder.add(rung);
  }
  group.add(ladder);

  return { group, waterMesh, waterSurface, maxWaterHeight, baseWaterY };
}

export interface PumpHandle {
  group: THREE.Group;
  rotor: THREE.Group;
  statusLightMat: THREE.MeshStandardMaterial;
  gaugeNeedle: THREE.Mesh;
}

export function buildWaterPump(maxAnisotropy: number): PumpHandle {
  const group = new THREE.Group();

  // Concrete plinth
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.18, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, metalness: 0.05 }),
  );
  base.position.y = 0.09;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const motorMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.55 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.28, metalness: 0.85 });

  // Motor cylinder
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.68, 20), motorMat);
  motor.rotation.z = Math.PI / 2;
  motor.position.set(-0.22, 0.52, 0);
  motor.castShadow = true;
  group.add(motor);

  // Cooling fins around motor
  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.018, 6, 20), motorMat);
    fin.rotation.y = Math.PI / 2;
    fin.position.set(-0.22 + i * 0.085, 0.52, 0);
    group.add(fin);
  }

  // Impeller volute housing
  const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 20), housingMat);
  volute.rotation.z = Math.PI / 2;
  volute.position.set(0.3, 0.52, 0);
  volute.castShadow = true;
  group.add(volute);

  // Spinning rotor fan visible on end cap
  const rotor = new THREE.Group();
  rotor.position.set(-0.58, 0.52, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), brassMat);
  hub.rotation.z = Math.PI / 2;
  rotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.06), brassMat);
    blade.rotation.x = (i * Math.PI) / 2;
    blade.position.y = Math.cos((i * Math.PI) / 2) * 0.14;
    blade.position.z = Math.sin((i * Math.PI) / 2) * 0.14;
    rotor.add(blade);
  }
  group.add(rotor);

  // Terminal box & status beacon
  const term = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.28), housingMat);
  term.position.set(-0.22, 0.9, 0);
  group.add(term);

  const statusLightMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    emissive: 0x16a34a,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 12), statusLightMat);
  beacon.position.set(-0.22, 1.04, 0);
  group.add(beacon);

  // Discharge brass flange & analog pressure gauge
  const pipeUp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 12), brassMat);
  pipeUp.position.set(0.32, 0.96, 0);
  group.add(pipeUp);

  const gaugeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 18), housingMat);
  gaugeBody.rotation.x = Math.PI / 2;
  gaugeBody.position.set(0.32, 1.24, 0.06);
  group.add(gaugeBody);

  const gaugeTex = createPressureGaugeTexture(maxAnisotropy);
  const gaugeFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 18),
    new THREE.MeshBasicMaterial({ map: gaugeTex }),
  );
  gaugeFace.position.set(0.32, 1.24, 0.098);
  group.add(gaugeFace);

  const gaugeNeedle = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 0.11, 0.01),
    new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
  );
  gaugeNeedle.position.set(0.32, 1.24, 0.105);
  group.add(gaugeNeedle);

  return { group, rotor, statusLightMat, gaugeNeedle };
}

export interface ControlBoxHandle {
  group: THREE.Group;
  lcd: LcdScreenHandle;
  ledMat: THREE.MeshStandardMaterial;
}

export function buildControlBox(maxAnisotropy: number): ControlBoxHandle {
  const group = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.72 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 12), postMat);
  post.position.y = 0.8;
  post.castShadow = true;
  group.add(post);

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 16), postMat);
  foot.position.y = 0.05;
  group.add(foot);

  // Weatherproof cabinet
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.1 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.04, 0.42), boxMat);
  box.position.y = 1.65;
  box.castShadow = true;
  group.add(box);

  // Beveled dark bezel around LCD screen
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.5, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 }),
  );
  bezel.position.set(0, 1.82, 0.21);
  group.add(bezel);

  const lcd = createControlBoxLcd(maxAnisotropy);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.42),
    new THREE.MeshBasicMaterial({ map: lcd.texture }),
  );
  screen.position.set(0, 1.82, 0.233);
  group.add(screen);

  // Indicator LED & WiFi antenna stub
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x16a34a, emissiveIntensity: 1.0 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), ledMat);
  led.position.set(-0.24, 1.38, 0.22);
  group.add(led);

  const switchKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), postMat);
  switchKnob.rotation.x = Math.PI / 2;
  switchKnob.position.set(0.2, 1.38, 0.22);
  group.add(switchKnob);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.46, 8), postMat);
  antenna.position.set(0.32, 2.38, -0.05);
  group.add(antenna);

  return { group, lcd, ledMat };
}

export interface ManifoldHandle {
  group: THREE.Group;
  valveHandles: Record<ZoneId, THREE.Mesh>;
  valveLightMats: Record<ZoneId, THREE.MeshStandardMaterial>;
}

export function buildZoneManifold(): ManifoldHandle {
  const group = new THREE.Group();
  const pvcMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.36, metalness: 0.08 });
  const header = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 14), pvcMat);
  header.rotation.z = Math.PI / 2;
  header.position.y = 0.48;
  header.castShadow = true;
  group.add(header);

  const zoneColors: Record<ZoneId, number> = {
    A: 0xd97706,
    B: 0x15803d,
    C: 0x0284c7,
    D: 0x16a34a,
  };
  const xs: Record<ZoneId, number> = { A: -1.15, B: -0.38, C: 0.38, D: 1.15 };
  const valveHandles = {} as Record<ZoneId, THREE.Mesh>;
  const valveLightMats = {} as Record<ZoneId, THREE.MeshStandardMaterial>;

  (['A', 'B', 'C', 'D'] as ZoneId[]).forEach((zid) => {
    const x = xs[zid];
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.4 }),
    );
    body.position.set(x, 0.48, 0);
    body.castShadow = true;
    group.add(body);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: zoneColors[zid], roughness: 0.35, metalness: 0.12 }),
    );
    handle.position.set(x, 0.68, 0);
    group.add(handle);
    valveHandles[zid] = handle;

    const lMat = new THREE.MeshStandardMaterial({ color: 0x64748b, emissive: 0x000000, emissiveIntensity: 0 });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), lMat);
    dot.position.set(x, 0.56, 0.14);
    group.add(dot);
    valveLightMats[zid] = lMat;
  });

  return { group, valveHandles, valveLightMats };
}
