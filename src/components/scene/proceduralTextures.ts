import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(101);

  ctx.fillStyle = '#6d9b58';
  ctx.fillRect(0, 0, size, size);

  // Subtle mowed stripe tinting
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(18,52,20,0.04)';
    ctx.fillRect((i * size) / 8, 0, size / 8, size);
  }

  // Organic grass blades & variation
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 4 + rand() * 8;
    const g = Math.floor(135 + rand() * 45);
    const r = Math.floor(85 + rand() * 35);
    const b = Math.floor(62 + rand() * 25);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.48)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 3, y - h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSoilTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(202);

  // Neutral-light base so material color tinting controls wet/dry appearance accurately
  ctx.fillStyle = '#c8b5a0';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1 + rand() * 3.5;
    const shade = Math.floor(125 + rand() * 90);
    ctx.fillStyle = `rgba(${shade}, ${Math.floor(shade * 0.86)}, ${Math.floor(shade * 0.72)}, 0.45)`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle pebbles/mulch flecks
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(240,228,210,0.4)' : 'rgba(65,45,30,0.35)';
    ctx.fillRect(x, y, 2 + rand() * 3, 1.5 + rand() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(303);

  ctx.fillStyle = '#9c6f46';
  ctx.fillRect(0, 0, size, size);

  // Horizontal planks
  const plankCount = 4;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const tone = (rand() - 0.5) * 18;
    ctx.fillStyle = `rgb(${Math.round(154 + tone)}, ${Math.round(108 + tone * 0.75)}, ${Math.round(68 + tone * 0.55)})`;
    ctx.fillRect(0, y0, size, plankH - 2);

    // Grain lines
    for (let g = 0; g < 22; g++) {
      const gy = y0 + rand() * (plankH - 3);
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(85,52,26,0.2)' : 'rgba(210,168,125,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.3, gy + (rand() - 0.5) * 4, size * 0.7, gy + (rand() - 0.5) * 4, size, gy);
      ctx.stroke();
    }

    // Seam
    ctx.fillStyle = 'rgba(55,32,16,0.45)';
    ctx.fillRect(0, y0 + plankH - 2, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(404);

  ctx.fillStyle = '#cdd3ce';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.floor(175 + rand() * 55);
    ctx.fillStyle = `rgba(${v},${v + 2},${v - 2},0.35)`;
    ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPressureGaugeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Arc ticks
  const start = Math.PI * 0.75;
  const end = Math.PI * 2.25;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const a = start + t * (end - start);
    const major = i % 5 === 0;
    const r0 = major ? 80 : 92;
    const r1 = 106;
    ctx.strokeStyle = t > 0.75 ? '#dc2626' : t > 0.45 ? '#16a34a' : '#0284c7';
    ctx.lineWidth = major ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BAR', cx, cy + 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface LcdScreenHandle {
  texture: THREE.CanvasTexture;
  update: (opts: {
    mode: string;
    pumpOn: boolean;
    pumpStatus: string;
    avgMoisture: number;
    tankPct: number;
    tempC: number;
    activeZones: string[];
  }) => void;
}

export function createControlBoxLcd(maxAnisotropy: number): LcdScreenHandle {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const update: LcdScreenHandle['update'] = (opts) => {
    ctx.fillStyle = '#0c2330';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header bar
    ctx.fillStyle = opts.pumpStatus === 'emergency_stop' ? '#dc2626' : opts.pumpStatus === 'dry_protect' ? '#d97706' : '#0f766e';
    ctx.fillRect(0, 0, canvas.width, 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('ESP32 SMART FARM', 12, 22);

    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = '#99f6e4';
    ctx.fillText(`MODE : ${opts.mode === 'auto' ? 'AUTO' : 'MANUAL'}`, 14, 58);

    ctx.fillStyle = opts.pumpOn ? '#4ade80' : '#fca5a5';
    ctx.fillText(`PUMP : ${opts.pumpStatus === 'emergency_stop' ? 'E-STOP' : opts.pumpStatus === 'dry_protect' ? 'DRY-LOCK' : opts.pumpOn ? 'ON' : 'OFF'}`, 14, 82);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`SOIL : ${opts.avgMoisture.toFixed(1)}%`, 14, 106);
    ctx.fillText(`TANK : ${opts.tankPct.toFixed(0)}%`, 14, 130);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(`${opts.tempC.toFixed(1)}C`, 242, 106);
    ctx.fillText(`Z:${opts.activeZones.length > 0 ? opts.activeZones.join(',') : '-'}`, 242, 130);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

    texture.needsUpdate = true;
  };

  update({
    mode: 'auto',
    pumpOn: true,
    pumpStatus: 'running',
    avgMoisture: 53.3,
    tankPct: 77,
    tempC: 29.4,
    activeZones: ['A'],
  });

  return { texture, update };
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 30, 18, 0.36)');
  grad.addColorStop(0.6, 'rgba(15, 30, 18, 0.14)');
  grad.addColorStop(1, 'rgba(15, 30, 18, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
