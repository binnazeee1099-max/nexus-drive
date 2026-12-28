import * as THREE from 'three';
import {
  HALF_ROAD,
  LOOP_SAMPLES,
  ROAD_SAMPLES,
  SEA_LEVEL,
  TUNNEL_END_S,
  TUNNEL_HEIGHT,
  TUNNEL_START_S,
  fbm,
  findClosestRoad,
  getRoadSample,
  getTerrainHeight,
} from './worldMath';
import {
  createBuildingTextures,
  createRoadTextures,
  createTunnelWallTexture,
} from './textures';
import type { SeasonMode } from './types';

export interface WorldHandles {
  roadMaterial: THREE.MeshStandardMaterial;
  oceanMaterial: THREE.ShaderMaterial;
  skyMaterial: THREE.ShaderMaterial;
  foliageInstances: THREE.InstancedMesh[];
  leafBaseColors: THREE.Color[];
  terrainMesh: THREE.Mesh;
  buildingEmissiveMats: THREE.MeshStandardMaterial[];
  lampBulbMat: THREE.MeshStandardMaterial;
  tunnelStripMat: THREE.MeshStandardMaterial;
  rainPoints: THREE.Points;
  rainMaterial: THREE.PointsMaterial;
  setRainCount: (count: number) => void;
  setCheckpointGate: (x: number, y: number, z: number, yaw: number, visible: boolean) => void;
  updateSeason: (season: SeasonMode) => void;
  updateAtmosphere: (params: {
    time: number;
    timeOfDay: number;
    rainIntensity: number;
    overcast: number;
    lightning: number;
    sunDir: THREE.Vector3;
    skyZenith: THREE.Color;
    skyHorizon: THREE.Color;
    sunColor: THREE.Color;
    camPos: THREE.Vector3;
    nightFactor: number;
  }) => void;
  dispose: () => void;
}

const SEASON_PALETTES: Record<
  SeasonMode,
  {
    grassLow: THREE.Color;
    grassHigh: THREE.Color;
    leafA: THREE.Color;
    leafB: THREE.Color;
    snowLine: number;
  }
> = {
  spring: {
    grassLow: new THREE.Color('#4a723c'),
    grassHigh: new THREE.Color('#658547'),
    leafA: new THREE.Color('#3b7a38'),
    leafB: new THREE.Color('#6c9d48'),
    snowLine: 56,
  },
  summer: {
    grassLow: new THREE.Color('#3d5f34'),
    grassHigh: new THREE.Color('#5a6f3d'),
    leafA: new THREE.Color('#2d5a2e'),
    leafB: new THREE.Color('#3f6e34'),
    snowLine: 68,
  },
  autumn: {
    grassLow: new THREE.Color('#666238'),
    grassHigh: new THREE.Color('#806636'),
    leafA: new THREE.Color('#b65328'),
    leafB: new THREE.Color('#cf8e2d'),
    snowLine: 54,
  },
  winter: {
    grassLow: new THREE.Color('#8c98a3'),
    grassHigh: new THREE.Color('#cdd5dc'),
    leafA: new THREE.Color('#2a423c'),
    leafB: new THREE.Color('#7f949a'),
    snowLine: 14,
  },
};

export function buildOpenWorld(
  scene: THREE.Scene,
  maxAniso: number,
  rainCount: number,
): WorldHandles {
  const root = new THREE.Group();
  scene.add(root);

  // ---------------------------------------------------------------------------
  // 1. Dynamic GLSL Sky Dome (Rayleigh/Mie scattering + stars + cloud bands)
  // ---------------------------------------------------------------------------
  const skyGeo = new THREE.SphereGeometry(1800, 32, 20);
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.4).normalize() },
      uZenith: { value: new THREE.Color('#255c9e') },
      uHorizon: { value: new THREE.Color('#c8d9eb') },
      uSunColor: { value: new THREE.Color('#fff2d6') },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uOvercast: { value: 0 },
      uLightning: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uNight;
      uniform float uOvercast;
      uniform float uLightning;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.56));

        // Sun glow & crisp solar disc
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * 0.35 * (1.0 - uOvercast * 0.75);
        col += uSunColor * smoothstep(0.9985, 0.9996, sunAmt) * 2.2 * (1.0 - uOvercast * 0.9) * (1.0 - uNight);

        // Drifting volumetric-style cloud deck
        if (dir.y > 0.02) {
          vec2 cuv = dir.xz / (dir.y + 0.16) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float c = fbm(cuv);
          float density = smoothstep(0.46 - uOvercast * 0.18, 0.78 - uOvercast * 0.1, c);
          float fade = smoothstep(0.02, 0.24, dir.y);
          vec3 cloudBright = mix(vec3(0.92, 0.95, 1.0), uSunColor, 0.35) * (1.0 - uNight * 0.85);
          vec3 cloudDark = mix(vec3(0.28, 0.32, 0.38), vec3(0.05, 0.07, 0.1), uNight);
          vec3 cloudCol = mix(cloudBright, cloudDark, uOvercast * 0.72 + (1.0 - smoothstep(0.0, 0.5, sunAmt)) * 0.2);
          col = mix(col, cloudCol, density * fade * (0.48 + uOvercast * 0.42));
        }

        // Crisp starfield at night
        if (uNight > 0.05 && dir.y > 0.05) {
          vec2 suv = floor(dir.xz / max(dir.y, 0.1) * 180.0);
          float st = hash(suv);
          if (st > 0.9965) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + st * 900.0);
            col += vec3(0.85, 0.9, 1.0) * uNight * twinkle * (1.0 - uOvercast);
          }
        }

        // Thunderstorm sky flash
        col += vec3(0.68, 0.78, 1.0) * uLightning * 0.95;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMaterial);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -1000;
  root.add(skyDome);

  // ---------------------------------------------------------------------------
  // 2. Sculpted Continuous Highway Road Ribbon + Guardrails + Curbs
  // ---------------------------------------------------------------------------
  const roadTex = createRoadTextures(maxAniso);
  roadTex.map.repeat.set(1, 140);
  roadTex.roughnessMap.repeat.set(1, 140);
  roadTex.bumpMap.repeat.set(1, 140);

  const roadMaterial = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.roughnessMap,
    bumpMap: roadTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.48,
  });

  const roadPositions: number[] = [];
  const roadNormals: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const curbPositions: number[] = [];
  const curbIndices: number[] = [];

  for (let i = 0; i <= LOOP_SAMPLES; i++) {
    const s = ROAD_SAMPLES[i % LOOP_SAMPLES];
    const vCoord = i / LOOP_SAMPLES;

    const lx = s.x - s.nx * HALF_ROAD;
    const lz = s.z - s.nz * HALF_ROAD;
    const rx = s.x + s.nx * HALF_ROAD;
    const rz = s.z + s.nz * HALF_ROAD;

    roadPositions.push(lx, s.y, lz, rx, s.y, rz);
    roadNormals.push(0, 1, 0, 0, 1, 0);
    roadUvs.push(0, vCoord, 1, vCoord);

    if (i < LOOP_SAMPLES) {
      const a = i * 2;
      roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }

    // Concrete raised curbs along both sides
    for (const side of [-1, 1]) {
      const innerOff = side * (HALF_ROAD - 0.15);
      const outerOff = side * (HALF_ROAD + 1.25);
      curbPositions.push(
        s.x + s.nx * innerOff, s.y + 0.05, s.z + s.nz * innerOff,
        s.x + s.nx * innerOff, s.y + 0.36, s.z + s.nz * innerOff,
        s.x + s.nx * outerOff, s.y + 0.36, s.z + s.nz * outerOff,
        s.x + s.nx * outerOff, s.y - 1.2, s.z + s.nz * outerOff,
      );
      if (i < LOOP_SAMPLES) {
        const stride = 8;
        const base = i * stride + (side === 1 ? 4 : 0);
        const nxt = base + stride;
        for (let k = 0; k < 3; k++) {
          curbIndices.push(base + k, base + k + 1, nxt + k, base + k + 1, nxt + k + 1, nxt + k);
        }
      }
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
  curbGeo.setIndex(curbIndices);
  curbGeo.computeVertexNormals();
  const curbMesh = new THREE.Mesh(
    curbGeo,
    new THREE.MeshStandardMaterial({ color: 0x565c66, roughness: 0.85, metalness: 0.08 }),
  );
  curbMesh.receiveShadow = true;
  root.add(curbMesh);

  // Steel guardrails using InstancedMesh along highway shoulders
  const railGeo = new THREE.BoxGeometry(0.18, 0.42, 6.2);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa3af, metalness: 0.82, roughness: 0.34 });
  const railTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < LOOP_SAMPLES; i += 2) {
    const s = ROAD_SAMPLES[i];
    if (s.inTunnel) continue;
    const yaw = Math.atan2(s.tx, s.tz);
    for (const side of [-1, 1]) {
      dummy.position.set(
        s.x + s.nx * side * (HALF_ROAD + 1.05),
        s.y + 0.68,
        s.z + s.nz * side * (HALF_ROAD + 1.05),
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railTransforms.push(dummy.matrix.clone());
    }
  }
  const railInst = new THREE.InstancedMesh(railGeo, railMat, railTransforms.length);
  railTransforms.forEach((m, idx) => railInst.setMatrixAt(idx, m));
  railInst.computeBoundingSphere();
  root.add(railInst);

  // Start / Finish Architectural Gantry Arch (at s = 0)
  const startS = ROAD_SAMPLES[0];
  const gantry = new THREE.Group();
  gantry.position.set(startS.x, startS.y, startS.z);
  gantry.rotation.y = Math.atan2(startS.tx, startS.tz);
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, metalness: 0.72, roughness: 0.32 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 10.5, 1.8), pylonMat);
    pillar.position.set(side * (HALF_ROAD + 1.4), 5.25, 0);
    pillar.castShadow = true;
    gantry.add(pillar);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(HALF_ROAD * 2 + 4.2, 1.5, 2.2), pylonMat);
  crossBeam.position.set(0, 9.8, 0);
  crossBeam.castShadow = true;
  gantry.add(crossBeam);

  // Crisp glowing LED finish strip on arch
  const gantryLed = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_ROAD * 2, 0.24, 2.32),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
  );
  gantryLed.position.set(0, 9.1, 0);
  gantry.add(gantryLed);
  root.add(gantry);

  // ---------------------------------------------------------------------------
  // 3. Underground Harbor Tunnel (Ribbed Concrete Arch + Warm LED Strips)
  // ---------------------------------------------------------------------------
  const tunnelWallTex = createTunnelWallTexture(maxAniso);
  const tunnelMat = new THREE.MeshStandardMaterial({
    map: tunnelWallTex,
    roughness: 0.72,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const tunnelStripMat = new THREE.MeshStandardMaterial({
    color: 0xffeed2,
    emissive: 0xffcb82,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const tPos: number[] = [];
  const tUv: number[] = [];
  const tIdx: number[] = [];
  const archSegs = 12;
  const startIdx = Math.floor(TUNNEL_START_S * LOOP_SAMPLES);
  const endIdx = Math.floor(TUNNEL_END_S * LOOP_SAMPLES);
  const tunnelCount = endIdx - startIdx;

  for (let k = 0; k <= tunnelCount; k++) {
    const sample = ROAD_SAMPLES[(startIdx + k) % LOOP_SAMPLES];
    const u = k / tunnelCount;
    for (let j = 0; j <= archSegs; j++) {
      const a = (j / archSegs) * Math.PI; // 0 (right) -> PI (left)
      const rx = Math.cos(a) * (HALF_ROAD + 1.1);
      const ry = Math.sin(a) * TUNNEL_HEIGHT;
      tPos.push(
        sample.x + sample.nx * rx,
        sample.y + ry,
        sample.z + sample.nz * rx,
      );
      tUv.push(u, j / archSegs);
    }

    if (k < tunnelCount) {
      const row = archSegs + 1;
      for (let j = 0; j < archSegs; j++) {
        const p0 = k * row + j;
        const p1 = p0 + 1;
        const p2 = p0 + row;
        const p3 = p2 + 1;
        tIdx.push(p0, p2, p1, p1, p2, p3);
      }
    }

    // Overhead glowing LED light fixtures every 4 segments
    if (k % 4 === 2 && k < tunnelCount - 2) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 4.8), tunnelStripMat);
      strip.position.set(sample.x, sample.y + TUNNEL_HEIGHT - 0.35, sample.z);
      strip.rotation.y = Math.atan2(sample.tx, sample.tz);
      root.add(strip);
    }
  }

  const tunnelGeo = new THREE.BufferGeometry();
  tunnelGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  tunnelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  tunnelGeo.setIndex(tIdx);
  tunnelGeo.computeVertexNormals();
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  root.add(tunnelMesh);

  // Heavy architectural stone portal facades at both tunnel entrances
  const portalMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.9, metalness: 0.1 });
  for (const ps of [TUNNEL_START_S, TUNNEL_END_S]) {
    const s = getRoadSample(ps);
    const portal = new THREE.Group();
    portal.position.set(s.x, s.y, s.z);
    portal.rotation.y = Math.atan2(s.tx, s.tz);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(5.5, 13, 3.2), portalMat);
    leftWall.position.set(-(HALF_ROAD + 2.8), 6, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(5.5, 13, 3.2), portalMat);
    rightWall.position.set(HALF_ROAD + 2.8, 6, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(HALF_ROAD * 2 + 11, 4.6, 3.4), portalMat);
    lintel.position.set(0, TUNNEL_HEIGHT + 1.8, 0);
    portal.add(leftWall, rightWall, lintel);
    root.add(portal);
  }

  // ---------------------------------------------------------------------------
  // 4. Vast Multi-Biome Terrain Mesh (Beaches, Meadows, Alpine Cliffs, Snow)
  // ---------------------------------------------------------------------------
  const terrainSize = 2300;
  const terrainSegs = 130;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const vertHeights = new Float32Array(posAttr.count);
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);
    vertHeights[i] = y;
  }
  terrainGeo.computeVertexNormals();
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  const sandColor = new THREE.Color('#c8b087');
  const rockColor = new THREE.Color('#5a5f66');
  const snowColor = new THREE.Color('#dce3ea');
  const tempCol = new THREE.Color();

  const applyTerrainSeasonColors = (season: SeasonMode) => {
    const pal = SEASON_PALETTES[season];
    const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;
    const normAttr = terrainGeo.attributes.normal as THREE.BufferAttribute;

    for (let i = 0; i < posAttr.count; i++) {
      const y = vertHeights[i];
      const ny = normAttr.getY(i);
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const n = fbm(x * 0.008, z * 0.008);

      if (y < 2.9) {
        // Golden sandy beach & seabed transition
        tempCol.copy(sandColor).multiplyScalar(0.84 + 0.16 * Math.max(0, (y + 5) / 8));
      } else {
        const slopeRock = Math.max(0, Math.min(1, (0.86 - ny) * 4.5));
        tempCol.copy(pal.grassLow).lerp(pal.grassHigh, Math.min(1, n * 1.15));
        tempCol.lerp(rockColor, slopeRock);
        if (y > pal.snowLine) {
          const snowAmt = Math.min(1, (y - pal.snowLine) / 14 + n * 0.2);
          tempCol.lerp(snowColor, snowAmt);
        }
      }
      colAttr.setXYZ(i, tempCol.r, tempCol.g, tempCol.b);
    }
    colAttr.needsUpdate = true;
  };
  applyTerrainSeasonColors('summer');

  // ---------------------------------------------------------------------------
  // 5. Animated Photorealistic Ocean Shader (Waves + Fresnel + Sun Specular)
  // ---------------------------------------------------------------------------
  const oceanGeo = new THREE.PlaneGeometry(3400, 3400, 96, 96);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMaterial = new THREE.ShaderMaterial({
    transparent: false,
    fog: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.4).normalize() },
      uSunColor: { value: new THREE.Color('#fff2d6') },
      uSkyHorizon: { value: new THREE.Color('#9ab7d4') },
      uDeepColor: { value: new THREE.Color('#07233a') },
      uShallowColor: { value: new THREE.Color('#0f5b6e') },
      uNight: { value: 0 },
      fogColor: { value: new THREE.Color('#9ab7d4') },
      fogDensity: { value: 0.00055 },
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;
      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.045 + uTime * 1.4) * 0.55;
        float w2 = cos(pos.z * 0.052 + uTime * 1.15) * 0.45;
        float w3 = sin((pos.x + pos.z) * 0.095 - uTime * 2.1) * 0.22;
        pos.y += w1 + w2 + w3;
        vWaveH = w1 + w2 + w3;
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform float uNight;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Perturbed normal from analytic ripple waves
        float nx = cos(vWorldPos.x * 0.14 + uTime * 1.9) * 0.09 + sin(vWorldPos.z * 0.28 - uTime * 2.4) * 0.04;
        float nz = sin(vWorldPos.z * 0.15 + uTime * 1.7) * 0.09 + cos(vWorldPos.x * 0.31 + uTime * 2.1) * 0.04;
        vec3 normal = normalize(vec3(nx, 1.0, nz));

        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 4.0);
        vec3 baseWater = mix(uDeepColor, uShallowColor, smoothstep(-0.7, 0.85, vWaveH));
        vec3 col = mix(baseWater, uSkyHorizon * (1.0 - uNight * 0.65), fresnel * 0.78);

        // Crisp sun specular shimmer path
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 190.0);
        col += uSunColor * spec * 1.85 * (1.0 - uNight * 0.7);

        // Subtle wave crest foam
        col += vec3(0.75, 0.85, 0.92) * smoothstep(0.95, 1.25, vWaveH) * 0.28;

        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMaterial);
  oceanMesh.position.y = SEA_LEVEL;
  root.add(oceanMesh);

  // ---------------------------------------------------------------------------
  // 6. City District Glass Skyscrapers (Curated Modern Skyline)
  // ---------------------------------------------------------------------------
  const buildingEmissiveMats: THREE.MeshStandardMaterial[] = [];
  const bldgTexSets = [0, 1, 2, 3].map((v) => createBuildingTextures(v, maxAniso));
  for (const ts of bldgTexSets) {
    buildingEmissiveMats.push(
      new THREE.MeshStandardMaterial({
        map: ts.map,
        roughnessMap: ts.roughnessMap,
        emissiveMap: ts.emissiveMap,
        emissive: new THREE.Color('#ffdba4'),
        emissiveIntensity: 0.25,
        metalness: 0.55,
        roughness: 0.35,
      }),
    );
  }

  const cityGroup = new THREE.Group();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.75, metalness: 0.35 });
  const seeded = (n: number) => {
    const x = Math.sin(n * 91.73 + 17.3) * 43758.5453;
    return x - Math.floor(x);
  };

  let placedBuildings = 0;
  for (let i = 0; i < 42; i++) {
    const s = 0.01 + seeded(i * 3.1) * 0.22; // cluster along City District inner peninsula
    const rs = getRoadSample(s);
    const offset = -(HALF_ROAD + 28 + seeded(i * 5.7) * 140);
    const bx = rs.x + rs.nx * offset;
    const bz = rs.z + rs.nz * offset;
    const groundY = getTerrainHeight(bx, bz);
    if (groundY < 1.5) continue;

    const w = 18 + seeded(i * 7.3) * 24;
    const d = 18 + seeded(i * 11.1) * 24;
    const h = 42 + seeded(i * 13.9) * 128;

    const mat = buildingEmissiveMats[i % buildingEmissiveMats.length];
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    tower.position.set(bx, groundY + h / 2 - 2, bz);
    tower.rotation.y = seeded(i * 17.3) * Math.PI * 0.5;
    tower.castShadow = true;
    tower.receiveShadow = true;
    cityGroup.add(tower);

    // Architectural stepped penthouse crown for skyline realism
    const crownH = 8 + seeded(i * 19.7) * 18;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, crownH, d * 0.68), mat);
    crown.position.set(bx, groundY + h + crownH / 2 - 2, bz);
    crown.rotation.y = tower.rotation.y;
    cityGroup.add(crown);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 1.2, d * 0.7), roofMat);
    roofCap.position.set(bx, groundY + h + crownH - 1.8, bz);
    roofCap.rotation.y = tower.rotation.y;
    cityGroup.add(roofCap);
    placedBuildings++;
    if (placedBuildings >= 34) break;
  }
  root.add(cityGroup);

  // ---------------------------------------------------------------------------
  // 7. Highway Street Lamps (Emissive Globes along City & Coast)
  // ---------------------------------------------------------------------------
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, metalness: 0.85, roughness: 0.35 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffd7a1,
    emissiveIntensity: 0.2,
    roughness: 0.15,
  });

  const lampSamples: Array<{ x: number; y: number; z: number; yaw: number; side: number }> = [];
  for (let i = 0; i < LOOP_SAMPLES; i += 10) {
    const rs = ROAD_SAMPLES[i];
    if (rs.inTunnel) continue;
    const side = (i / 10) % 2 === 0 ? 1 : -1;
    lampSamples.push({
      x: rs.x + rs.nx * side * (HALF_ROAD + 2.3),
      y: rs.y,
      z: rs.z + rs.nz * side * (HALF_ROAD + 2.3),
      yaw: Math.atan2(rs.tx, rs.tz),
      side,
    });
  }

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.2, 6);
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampSamples.length);
  const armGeo = new THREE.BoxGeometry(2.4, 0.14, 0.14);
  const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampSamples.length);
  const bulbGeo = new THREE.BoxGeometry(0.95, 0.12, 0.28);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampSamples.length);

  lampSamples.forEach((l, idx) => {
    dummy.position.set(l.x, l.y + 3.6, l.z);
    dummy.rotation.set(0, l.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(
      l.x - Math.cos(l.yaw) * l.side * 1.1,
      l.y + 7.1,
      l.z + Math.sin(l.yaw) * l.side * 1.1,
    );
    dummy.rotation.set(0, l.yaw, 0);
    dummy.updateMatrix();
    armInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(
      l.x - Math.cos(l.yaw) * l.side * 2.0,
      l.y + 6.98,
      l.z + Math.sin(l.yaw) * l.side * 2.0,
    );
    dummy.rotation.set(0, l.yaw, 0);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(idx, dummy.matrix);
  });
  poleInst.computeBoundingSphere();
  armInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  root.add(poleInst, armInst, bulbInst);

  // ---------------------------------------------------------------------------
  // 8. Instanced Forests, Alpine Pines & Coastal Vegetation (Seasonal!)
  // ---------------------------------------------------------------------------
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.94 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 });

  const treeCoords: Array<{ x: number; y: number; z: number; scale: number; yaw: number; tint: number }> = [];
  for (let i = 0; i < 420; i++) {
    const s = seeded(i * 2.71);
    const rs = getRoadSample(s);
    if (rs.inTunnel) continue;
    const isOceanSide = s > 0.03 && s < 0.45;
    const side = isOceanSide ? -1 : seeded(i * 9.13) > 0.45 ? 1 : -1;
    const distOff = HALF_ROAD + 16 + seeded(i * 4.37) * 145;
    const x = rs.x + rs.nx * side * distOff;
    const z = rs.z + rs.nz * side * distOff;

    // Skip road proximity & underwater ocean floor
    if (findClosestRoad(x, z, s).dist < HALF_ROAD + 13) continue;
    const y = getTerrainHeight(x, z);
    if (y < 2.2 || y > 72) continue;

    // Keep downtown skyline inner block slightly sparser for clean sightlines
    if (s < 0.22 && side === -1 && distOff < 130 && seeded(i * 15.1) > 0.35) continue;

    treeCoords.push({
      x,
      y,
      z,
      scale: 0.78 + seeded(i * 6.1) * 1.15,
      yaw: seeded(i * 8.3) * Math.PI * 2,
      tint: seeded(i * 12.7),
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 5.2, 6);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const canopyBotGeo = new THREE.ConeGeometry(3.2, 7.6, 7);
  const canopyTopGeo = new THREE.ConeGeometry(2.35, 6.2, 7);
  const canopyBotInst = new THREE.InstancedMesh(canopyBotGeo, leafMat1, treeCoords.length);
  const canopyTopInst = new THREE.InstancedMesh(canopyTopGeo, leafMat2, treeCoords.length);

  treeCoords.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 2.4 * t.scale, t.z);
    dummy.rotation.set(0, t.yaw, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, t.y + 6.4 * t.scale, t.z);
    dummy.updateMatrix();
    canopyBotInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, t.y + 9.4 * t.scale, t.z);
    dummy.updateMatrix();
    canopyTopInst.setMatrixAt(idx, dummy.matrix);
  });
  trunkInst.computeBoundingSphere();
  canopyBotInst.computeBoundingSphere();
  canopyTopInst.computeBoundingSphere();
  root.add(trunkInst, canopyBotInst, canopyTopInst);

  const foliageInstances = [canopyBotInst, canopyTopInst];
  const leafBaseColors = treeCoords.map((t) => new THREE.Color().setScalar(0.84 + t.tint * 0.32));

  const updateFoliageSeason = (season: SeasonMode) => {
    const pal = SEASON_PALETTES[season];
    const tmp = new THREE.Color();
    for (let i = 0; i < treeCoords.length; i++) {
      const m = leafBaseColors[i].r;
      tmp.copy(pal.leafA).multiplyScalar(m);
      canopyBotInst.setColorAt(i, tmp);
      tmp.copy(pal.leafB).multiplyScalar(m);
      canopyTopInst.setColorAt(i, tmp);
    }
    if (canopyBotInst.instanceColor) canopyBotInst.instanceColor.needsUpdate = true;
    if (canopyTopInst.instanceColor) canopyTopInst.instanceColor.needsUpdate = true;
  };
  updateFoliageSeason('summer');

  // ---------------------------------------------------------------------------
  // 8b. Coastal Palm Trees, Ocean Boardwalk Pier, Boulders & Highway Signage
  // ---------------------------------------------------------------------------
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6f553b, roughness: 0.92 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.78, metalness: 0.02 });
  const palmCoords: Array<{ x: number; y: number; z: number; scale: number; yaw: number }> = [];
  for (let i = 0; i < 64; i++) {
    const s = 0.06 + seeded(i * 4.19) * 0.34;
    const rs = getRoadSample(s);
    const off = HALF_ROAD + 9 + seeded(i * 7.87) * 28;
    const x = rs.x + rs.nx * off;
    const z = rs.z + rs.nz * off;
    const y = getTerrainHeight(x, z);
    if (y < 0.8 || y > 7.5) continue;
    palmCoords.push({ x, y, z, scale: 0.85 + seeded(i * 3.13) * 0.55, yaw: seeded(i * 11.7) * Math.PI * 2 });
  }
  if (palmCoords.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 7.6, 6);
    const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, palmTrunkMat, palmCoords.length);
    const frondCount = 5;
    const pFrondGeo = new THREE.BoxGeometry(0.72, 0.12, 3.6);
    pFrondGeo.translate(0, 0, 1.65);
    const pFrondInst = new THREE.InstancedMesh(pFrondGeo, palmLeafMat, palmCoords.length * frondCount);
    palmCoords.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 3.6 * p.scale, p.z);
      dummy.rotation.set(0.08, p.yaw, 0.05);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      pTrunkInst.setMatrixAt(idx, dummy.matrix);
      for (let f = 0; f < frondCount; f++) {
        const ang = p.yaw + (f / frondCount) * Math.PI * 2;
        dummy.position.set(p.x + 0.25 * p.scale, p.y + 7.2 * p.scale, p.z);
        dummy.rotation.set(0.42 + (f % 2) * 0.14, ang, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        pFrondInst.setMatrixAt(idx * frondCount + f, dummy.matrix);
      }
    });
    pTrunkInst.computeBoundingSphere();
    pFrondInst.computeBoundingSphere();
    root.add(pTrunkInst, pFrondInst);
  }

  // Sunlit Coastal Pier extending into the ocean at Ocean Coast (s = 0.24)
  const pierSample = getRoadSample(0.24);
  const pierGroup = new THREE.Group();
  pierGroup.position.set(
    pierSample.x + pierSample.nx * (HALF_ROAD + 4),
    Math.max(2.1, pierSample.y - 0.6),
    pierSample.z + pierSample.nz * (HALF_ROAD + 4),
  );
  pierGroup.rotation.y = Math.atan2(pierSample.nx, pierSample.nz);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5c41, roughness: 0.88, metalness: 0.04 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, 72), woodMat);
  deck.position.set(0, 0, 36);
  deck.receiveShadow = true;
  pierGroup.add(deck);
  for (let zp = 6; zp <= 70; zp += 10) {
    for (const xp of [-3.7, 3.7]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 9.5, 6), woodMat);
      piling.position.set(xp, -4.4, zp);
      pierGroup.add(piling);
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.75, 6), poleMat);
      bollard.position.set(xp, 0.58, zp);
      pierGroup.add(bollard);
    }
  }
  const pierPavilion = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 7.5), roofMat);
  pierPavilion.position.set(0, 1.8, 66);
  pierGroup.add(pierPavilion);
  const pierBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.3, 7.8),
    lampBulbMat,
  );
  pierBeacon.position.set(0, 3.55, 66);
  pierGroup.add(pierBeacon);
  root.add(pierGroup);

  // Coastal & Alpine Rock Boulders (InstancedMesh)
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0x676d75, roughness: 0.94, metalness: 0.04 });
  const boulderCoords: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }> = [];
  for (let i = 0; i < 110; i++) {
    const s = 0.25 + seeded(i * 5.17) * 0.65;
    const rs = getRoadSample(s);
    if (rs.inTunnel) continue;
    const side = seeded(i * 3.91) > 0.5 ? 1 : -1;
    const off = HALF_ROAD + 8 + seeded(i * 8.43) * 75;
    const x = rs.x + rs.nx * side * off;
    const z = rs.z + rs.nz * side * off;
    if (findClosestRoad(x, z, s).dist < HALF_ROAD + 7) continue;
    const y = getTerrainHeight(x, z);
    if (y < -0.6) continue;
    boulderCoords.push({
      x,
      y: y - 0.3,
      z,
      sx: 1.4 + seeded(i * 2.3) * 3.6,
      sy: 0.9 + seeded(i * 4.7) * 2.6,
      sz: 1.4 + seeded(i * 6.9) * 3.6,
      yaw: seeded(i * 9.5) * Math.PI * 2,
    });
  }
  if (boulderCoords.length > 0) {
    const bGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const bInst = new THREE.InstancedMesh(bGeo, boulderMat, boulderCoords.length);
    boulderCoords.forEach((b, idx) => {
      dummy.position.set(b.x, b.y + b.sy * 0.35, b.z);
      dummy.rotation.set(seeded(idx) * 0.5, b.yaw, seeded(idx + 3) * 0.5);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      bInst.setMatrixAt(idx, dummy.matrix);
    });
    bInst.computeBoundingSphere();
    root.add(bInst);
  }

  // Biome Highway Gantry Signs
  const signGantries: Array<{ s: number; label: string; accent: string }> = [
    { s: 0.21, label: 'OCEAN COAST', accent: '#38bdf8' },
    { s: 0.44, label: 'ALPINE PASS', accent: '#4ade80' },
    { s: 0.662, label: 'HARBOR TUNNEL', accent: '#f59e0b' },
    { s: 0.82, label: 'COUNTRYSIDE', accent: '#fb923c' },
  ];
  for (const sg of signGantries) {
    const rs = getRoadSample(sg.s);
    const signGrp = new THREE.Group();
    signGrp.position.set(rs.x, rs.y, rs.z);
    signGrp.rotation.y = Math.atan2(rs.tx, rs.tz);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.2, 0.8), poleMat);
      p.position.set(side * (HALF_ROAD + 1.5), 4.1, 0);
      signGrp.add(p);
    }
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 96;
    const sctx = sc.getContext('2d')!;
    sctx.fillStyle = '#0f2238';
    sctx.fillRect(0, 0, 512, 96);
    sctx.strokeStyle = sg.accent;
    sctx.lineWidth = 6;
    sctx.strokeRect(4, 4, 504, 88);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 42px system-ui, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(sg.label, 256, 50);
    const sTex = new THREE.CanvasTexture(sc);
    sTex.colorSpace = THREE.SRGBColorSpace;
    sTex.anisotropy = Math.min(4, maxAniso);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 2.2, 0.35),
      new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.45, metalness: 0.2 }),
    );
    board.position.set(0, 7.6, 0);
    signGrp.add(board);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF_ROAD * 2 + 3.6, 0.45, 0.45), poleMat);
    beam.position.set(0, 8.0, 0);
    signGrp.add(beam);
    root.add(signGrp);
  }

  // Reusable Glowing Mission Checkpoint Gate
  const checkpointGate = new THREE.Group();
  checkpointGate.visible = false;
  const gateMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.88 });
  const gateFloorMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8.8, 0.6), gateMat);
    post.position.set(side * (HALF_ROAD - 0.8), 4.4, 0);
    checkpointGate.add(post);
  }
  const gateTop = new THREE.Mesh(new THREE.BoxGeometry(HALF_ROAD * 2 - 1.0, 0.65, 0.65), gateMat);
  gateTop.position.set(0, 8.8, 0);
  checkpointGate.add(gateTop);
  const gateStrip = new THREE.Mesh(new THREE.PlaneGeometry(HALF_ROAD * 2 - 1.6, 3.2).rotateX(-Math.PI / 2), gateFloorMat);
  gateStrip.position.set(0, 0.08, 0);
  checkpointGate.add(gateStrip);
  root.add(checkpointGate);

  // ---------------------------------------------------------------------------
  // 9. Atmospheric Rain / Snow Volume (camera-centered with dynamic draw range)
  // ---------------------------------------------------------------------------
  const rainGeo = new THREE.BufferGeometry();
  const maxRain = Math.max(1900, rainCount);
  const rainPos = new Float32Array(maxRain * 3);
  for (let i = 0; i < maxRain; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 90;
    rainPos[i * 3 + 1] = Math.random() * 44;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  let activeRainCount = Math.min(maxRain, Math.max(200, rainCount));
  rainGeo.setDrawRange(0, activeRainCount);
  const rainMaterial = new THREE.PointsMaterial({
    color: 0xd7e6f5,
    size: 0.38,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMaterial);
  rainPoints.frustumCulled = false;
  root.add(rainPoints);

  let currentSeason: SeasonMode = 'summer';

  const setRainCount = (count: number) => {
    activeRainCount = Math.min(maxRain, Math.max(120, Math.round(count)));
    rainGeo.setDrawRange(0, activeRainCount);
  };

  const setCheckpointGate = (x: number, y: number, z: number, yaw: number, visible: boolean) => {
    checkpointGate.visible = visible;
    if (visible) {
      checkpointGate.position.set(x, y, z);
      checkpointGate.rotation.y = yaw;
    }
  };

  const updateSeason = (season: SeasonMode) => {
    currentSeason = season;
    applyTerrainSeasonColors(season);
    updateFoliageSeason(season);
    rainMaterial.color.set(season === 'winter' ? 0xf1f5f9 : 0xd7e6f5);
  };

  const updateAtmosphere: WorldHandles['updateAtmosphere'] = ({
    time,
    rainIntensity,
    overcast,
    lightning,
    sunDir,
    skyZenith,
    skyHorizon,
    sunColor,
    camPos,
    nightFactor,
  }) => {
    skyDome.position.copy(camPos);
    skyMaterial.uniforms.uTime.value = time;
    skyMaterial.uniforms.uSunDir.value.copy(sunDir);
    skyMaterial.uniforms.uZenith.value.copy(skyZenith);
    skyMaterial.uniforms.uHorizon.value.copy(skyHorizon);
    skyMaterial.uniforms.uSunColor.value.copy(sunColor);
    skyMaterial.uniforms.uNight.value = nightFactor;
    skyMaterial.uniforms.uOvercast.value = overcast;
    skyMaterial.uniforms.uLightning.value = lightning;

    oceanMaterial.uniforms.uTime.value = time;
    oceanMaterial.uniforms.uSunDir.value.copy(sunDir);
    oceanMaterial.uniforms.uSunColor.value.copy(sunColor);
    oceanMaterial.uniforms.uSkyHorizon.value.copy(skyHorizon);
    oceanMaterial.uniforms.uNight.value = nightFactor;
    if (scene.fog instanceof THREE.FogExp2) {
      oceanMaterial.uniforms.fogColor.value.copy(scene.fog.color);
      oceanMaterial.uniforms.fogDensity.value = scene.fog.density;
    }

    // Wet-road reflections scale dynamically with rain!
    roadMaterial.roughness = 0.94 - rainIntensity * 0.64;
    roadMaterial.metalness = 0.04 + rainIntensity * 0.42;
    roadMaterial.envMapIntensity = 0.48 + rainIntensity * 1.42;

    // Skyscraper windows & street lamps illuminate smoothly at dusk/night
    for (const m of buildingEmissiveMats) {
      m.emissiveIntensity = 0.15 + nightFactor * 1.45 + overcast * 0.35;
    }
    lampBulbMat.emissiveIntensity = 0.1 + nightFactor * 3.2 + overcast * 0.6;
    tunnelStripMat.emissiveIntensity = 1.8 + nightFactor * 1.4;

    // Rain / snow particle animation
    const isSnow = currentSeason === 'winter';
    const precipVis = isSnow ? Math.max(0.28, rainIntensity * 0.72) : rainIntensity * 0.58;
    rainMaterial.opacity = precipVis;
    rainMaterial.size = isSnow ? 0.52 : 0.38;
    if (precipVis > 0.02) {
      rainPoints.position.set(camPos.x, camPos.y - 8, camPos.z);
      const arr = (rainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const fallStep = isSnow ? 0.18 : 0.85 * (0.7 + rainIntensity * 0.8);
      for (let i = 0; i < activeRainCount; i++) {
        let ry = arr[i * 3 + 1] - fallStep;
        if (ry < 0) ry = 44;
        arr[i * 3 + 1] = ry;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material?.dispose();
      }
    });
    roadTex.map.dispose();
    roadTex.roughnessMap.dispose();
    roadTex.bumpMap.dispose();
    tunnelWallTex.dispose();
  };

  return {
    roadMaterial,
    oceanMaterial,
    skyMaterial,
    foliageInstances,
    leafBaseColors,
    terrainMesh,
    buildingEmissiveMats,
    lampBulbMat,
    tunnelStripMat,
    rainPoints,
    rainMaterial,
    setRainCount,
    setCheckpointGate,
    updateSeason,
    updateAtmosphere,
    dispose,
  };
}
