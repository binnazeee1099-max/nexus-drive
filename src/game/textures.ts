import * as THREE from 'three';

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface BuildingTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createRoadTextures(maxAniso: number): RoadTextureSet {
  const w = 512;
  const h = 512;

  const [albedoC, aCtx] = makeCanvas(w, h);
  const [roughC, rCtx] = makeCanvas(w, h);
  const [bumpC, bCtx] = makeCanvas(w, h);

  // Base dark asphalt
  aCtx.fillStyle = '#252930';
  aCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#e4e4e4'; // dry matte asphalt (~0.89)
  rCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Aggregate mineral speckle noise
  const seedRand = (i: number) => {
    const x = Math.sin(i * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };

  for (let i = 0; i < 16000; i++) {
    const x = Math.floor(seedRand(i * 2.1) * w);
    const y = Math.floor(seedRand(i * 3.7) * h);
    const s = 1 + Math.floor(seedRand(i * 5.3) * 2);
    const v = 30 + Math.floor(seedRand(i * 7.1) * 32);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aCtx.fillRect(x, y, s, s);

    const bv = 100 + Math.floor(seedRand(i * 9.3) * 65);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, s, s);
  }

  // Subtle tire-wear longitudinal lanes
  const laneCenters = [w * 0.19, w * 0.36, w * 0.64, w * 0.81];
  for (const cx of laneCenters) {
    for (const wheelOff of [-16, 16]) {
      const grad = aCtx.createLinearGradient(cx + wheelOff - 14, 0, cx + wheelOff + 14, 0);
      grad.addColorStop(0, 'rgba(18,20,24,0)');
      grad.addColorStop(0.5, 'rgba(12,14,18,0.28)');
      grad.addColorStop(1, 'rgba(18,20,24,0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(cx + wheelOff - 14, 0, 28, h);

      const rGrad = rCtx.createLinearGradient(cx + wheelOff - 16, 0, cx + wheelOff + 16, 0);
      rGrad.addColorStop(0, 'rgba(185,185,185,0)');
      rGrad.addColorStop(0.5, 'rgba(175,175,175,0.45)');
      rGrad.addColorStop(1, 'rgba(185,185,185,0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(cx + wheelOff - 16, 0, 32, h);
    }
  }

  // Subtle organic wear/damp patches in roughness map (for rain reflections only)
  for (let i = 0; i < 14; i++) {
    const px = seedRand(i * 19.1) * w;
    const py = seedRand(i * 23.7) * h;
    const rx = 18 + seedRand(i * 31.3) * 40;
    const ry = 35 + seedRand(i * 41.9) * 75;
    const pGrad = rCtx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    pGrad.addColorStop(0, 'rgba(145,145,145,0.48)');
    pGrad.addColorStop(0.65, 'rgba(170,170,170,0.28)');
    pGrad.addColorStop(1, 'rgba(210,210,210,0)');
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.translate(-px, -py);
    rCtx.fillStyle = pGrad;
    rCtx.beginPath();
    rCtx.arc(px, py, Math.max(rx, ry), 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Shoulder rumble lines (crisp white outer borders)
  aCtx.fillStyle = 'rgba(232,236,240,0.9)';
  aCtx.fillRect(22, 0, 7, h);
  aCtx.fillRect(w - 29, 0, 7, h);

  // Double amber center divider
  aCtx.fillStyle = 'rgba(229,158,34,0.92)';
  aCtx.fillRect(w / 2 - 9, 0, 5, h);
  aCtx.fillRect(w / 2 + 4, 0, 5, h);

  // Dashed lane lines
  aCtx.fillStyle = 'rgba(225,230,235,0.82)';
  for (let y = 24; y < h; y += 128) {
    aCtx.fillRect(w * 0.275 - 3, y, 5, 62);
    aCtx.fillRect(w * 0.725 - 3, y, 5, 62);
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, roughnessMap, bumpMap };
}

export function createBuildingTextures(variant: number, maxAniso: number): BuildingTextureSet {
  const w = 256;
  const h = 512;
  const [albedoC, aCtx] = makeCanvas(w, h);
  const [emisC, eCtx] = makeCanvas(w, h);
  const [roughC, rCtx] = makeCanvas(w, h);

  const baseColors = ['#1f2937', '#26303d', '#2b323b', '#1c2530'];
  const frameColors = ['#0f141c', '#181e28', '#222831', '#131921'];
  aCtx.fillStyle = baseColors[variant % baseColors.length];
  aCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#585858';
  rCtx.fillRect(0, 0, w, h);

  const cols = variant % 2 === 0 ? 8 : 10;
  const rows = variant % 3 === 0 ? 28 : 22;
  const cw = w / cols;
  const rh = h / rows;

  const rand = (n: number) => {
    const s = Math.sin(n * 91.3 + variant * 47.1) * 19483.23;
    return s - Math.floor(s);
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = c * cw + 2;
      const py = r * rh + 3;
      const pw = cw - 4;
      const ph = rh - 5;

      // Glass tint
      const skyMix = rand(r * 31 + c * 17);
      const red = Math.floor(42 + skyMix * 36);
      const green = Math.floor(58 + skyMix * 44);
      const blue = Math.floor(78 + skyMix * 56);
      aCtx.fillStyle = `rgb(${red},${green},${blue})`;
      aCtx.fillRect(px, py, pw, ph);

      // Glossy glass pane
      rCtx.fillStyle = '#181818';
      rCtx.fillRect(px, py, pw, ph);

      // Interior lit windows (for dusk/night emissive realism!)
      const litChance = rand(r * 113 + c * 59);
      if (litChance > 0.56) {
        const warm = rand(r * 73 + c * 29);
        if (warm > 0.35) {
          eCtx.fillStyle = `rgba(255, 204, 138, ${0.42 + warm * 0.45})`;
        } else {
          eCtx.fillStyle = `rgba(176, 214, 255, ${0.38 + (1 - warm) * 0.4})`;
        }
        eCtx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
      }
    }

    // Structural horizontal slab spandrel
    aCtx.fillStyle = frameColors[variant % frameColors.length];
    aCtx.fillRect(0, r * rh, w, 3);
    rCtx.fillStyle = '#b0b0b0';
    rCtx.fillRect(0, r * rh, w, 3);
  }

  // Vertical mullions
  aCtx.fillStyle = frameColors[variant % frameColors.length];
  for (let c = 0; c <= cols; c++) {
    aCtx.fillRect(c * cw - 1, 0, 2, h);
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { map, emissiveMap, roughnessMap };
}

export function createTunnelWallTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#2d3238';
  ctx.fillRect(0, 0, 512, 256);

  // Concrete ribbed segments
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = x % 128 === 0 ? '#343940' : '#2b3036';
    ctx.fillRect(x + 2, 0, 60, 256);
    ctx.fillStyle = '#1b1e23';
    ctx.fillRect(x, 0, 3, 256);
  }

  // Lower reflective safety stripe
  ctx.fillStyle = '#1f2329';
  ctx.fillRect(0, 198, 512, 58);
  ctx.fillStyle = '#e59e22';
  ctx.fillRect(0, 192, 512, 6);

  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(235, 190, 90, 0.8)';
    ctx.fillRect(x + 22, 214, 18, 8);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCarbonTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#111418';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const parity = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = parity ? '#232830' : '#171b21';
      ctx.fillRect(x, y, 6, 4);
      ctx.fillStyle = parity ? '#161a20' : '#262c36';
      ctx.fillRect(x, y + 4, 6, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(0.85, 'rgba(0,0,0,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createBrakeRotorTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5c6470';
  ctx.fillRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;

  // Radial brushed metal rings
  for (let r = 40; r < 120; r += 2) {
    ctx.strokeStyle = r % 4 === 0 ? '#9aa3af' : '#737c89';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Cross-drilled ventilation holes
  ctx.fillStyle = '#20242a';
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    for (const r of [64, 82, 100]) {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a + r * 0.008) * r, cy + Math.sin(a + r * 0.008) * r, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export class CockpitDashCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  private lastDraw = 0;

  constructor(maxAniso: number) {
    [this.canvas, this.ctx] = makeCanvas(512, 192);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAniso;
    this.update(0, 900, 'N', 100, 0);
  }

  update(speedKmh: number, rpm: number, gear: string, nitro: number, damage: number) {
    const now = performance.now();
    if (now - this.lastDraw < 48) return;
    this.lastDraw = now;

    const { ctx } = this;
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, 512, 192);

    // Subtle bezel line
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 504, 184);

    // RPM segment bar
    const rpmNorm = Math.max(0, Math.min(1, rpm / 8500));
    const segments = 24;
    for (let i = 0; i < segments; i++) {
      const active = i / segments <= rpmNorm;
      const sx = 28 + i * 19;
      ctx.fillStyle = active
        ? i > 19
          ? '#ef4444'
          : i > 14
            ? '#f59e0b'
            : '#38bdf8'
        : 'rgba(255,255,255,0.08)';
      ctx.fillRect(sx, 22, 14, 16);
    }

    // Center speed readout
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 84px Oxanium, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(speedKmh)}`, 256, 128);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('KM/H', 256, 156);

    // Left gear display
    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 64px Oxanium, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(gear, 82, 134);
    ctx.fillStyle = '#64748b';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('GEAR', 82, 158);

    // Right nitro & status
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 16px monospace';
    ctx.fillText(`BST ${Math.round(nitro)}%`, 484, 96);
    ctx.fillStyle = damage > 45 ? '#ef4444' : '#94a3b8';
    ctx.fillText(`DMG ${Math.round(damage)}%`, 484, 126);

    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}

export function sanitizePlateNumber(raw: string | null | undefined): string {
  const cleaned = (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  return cleaned || 'KL 01 NX 1';
}

export class LicensePlateCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  private currentText = '';

  constructor(initialText: string, maxAniso: number) {
    [this.canvas, this.ctx] = makeCanvas(512, 128);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAniso;
    this.setText(initialText);
  }

  setText(rawText: string) {
    const text = sanitizePlateNumber(rawText);
    if (text === this.currentText) return;
    this.currentText = text;

    const { ctx } = this;
    // Bright crisp HSRP-inspired white aluminum plate
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 128);

    // Subtle metallic bevel border
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 118);

    // Blue left region strip
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(10, 10, 56, 108);

    // Tiny emblem ring + IND label
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(38, 44, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NX', 38, 86);

    // Corner mounting rivets
    ctx.fillStyle = '#64748b';
    for (const [rx, ry] of [
      [84, 24],
      [486, 24],
      [84, 104],
      [486, 104],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main bold license plate number
    const fontSize = text.length > 10 ? 54 : text.length > 8 ? 62 : 70;
    ctx.fillStyle = '#090d14';
    ctx.font = `800 ${fontSize}px Oxanium, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 286, 66);

    this.texture.needsUpdate = true;
  }

  getText(): string {
    return this.currentText;
  }

  dispose() {
    this.texture.dispose();
  }
}

