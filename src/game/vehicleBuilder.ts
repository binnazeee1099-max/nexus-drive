import * as THREE from 'three';
import type { CarArchetype, PaintFinish, VehicleConfig } from './types';
import { CockpitDashCanvas, LicensePlateCanvas } from './textures';
import { SPECIAL_ARCHETYPES, buildSpecialVehicle } from './specialVehicles';

export interface WheelRig {
  pivot: THREE.Group; // steering + suspension vertical travel
  spin: THREE.Group; // wheel rotation around X axis
  caliper: THREE.Mesh;
  baseY: number;
}

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // pitches/rolls on suspension!
  hoodMesh?: THREE.Mesh;
  wingGroup?: THREE.Group;
  wheels: WheelRig[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  rimMaterial: THREE.MeshStandardMaterial;
  caliperMaterial: THREE.MeshStandardMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  tailLightMaterial: THREE.MeshStandardMaterial;
  headLightMaterial: THREE.MeshStandardMaterial;
  steeringWheel?: THREE.Group;
  dashCanvas?: CockpitDashCanvas;
  plateCanvas?: LicensePlateCanvas;
  headSpotLeft?: THREE.SpotLight;
  headSpotRight?: THREE.SpotLight;
  damageDentGroup: THREE.Group;
  baseBodyY: number;
  applyConfig: (cfg: VehicleConfig) => void;
  setBraking: (braking: boolean) => void;
  setHeadlights: (intensity: number) => void;
  setDamage: (damage: number) => void;
  setBooster: (active: boolean, time: number) => void;
  updateAnimation?: (dt: number) => void;
  dispose: () => void;
}

interface SharedMaterials {
  carbonTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  rotorTex: THREE.CanvasTexture;
  maxAniso: number;
}

function createPaintMaterial(color: string, finish: PaintFinish): THREE.MeshPhysicalMaterial {
  if (finish === 'matte') {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      metalness: 0.25,
      roughness: 0.62,
      clearcoat: 0.08,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.85,
    });
  }
  if (finish === 'chrome') {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      metalness: 0.98,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.55,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: 0.86,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.38,
  });
}

function buildWheel(
  radius: number,
  width: number,
  rimMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  rotorTex: THREE.CanvasTexture,
  isLeft: boolean,
  x: number,
  y: number,
  z: number,
): WheelRig {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);

  const spin = new THREE.Group();
  pivot.add(spin);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  spin.add(tireMesh);

  const barrelGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, width * 0.92, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  spin.add(barrel);

  const rotorGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.04, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMat = new THREE.MeshStandardMaterial({
    map: rotorTex,
    metalness: 0.85,
    roughness: 0.3,
  });
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = isLeft ? width * 0.08 : -width * 0.08;
  pivot.add(rotor);

  const caliperGeo = new THREE.BoxGeometry(0.11, radius * 0.38, radius * 0.24);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(isLeft ? width * 0.14 : -width * 0.14, 0.04, -radius * 0.36);
  pivot.add(caliper);

  const sideSign = isLeft ? 1 : -1;
  const spokeX = sideSign * (width * 0.44);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    for (const pairOff of [-0.09, 0.09]) {
      const a = angle + pairOff;
      const spokeGeo = new THREE.BoxGeometry(0.035, radius * 0.66, 0.035);
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(
        spokeX,
        Math.cos(a) * radius * 0.33,
        Math.sin(a) * radius * 0.33,
      );
      spoke.rotation.x = a;
      spin.add(spoke);
    }
  }

  const capGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.06, 12);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, caliperMat);
  cap.position.x = spokeX + sideSign * 0.015;
  spin.add(cap);

  return { pivot, spin, caliper, baseY: y };
}

interface ArchetypeDims {
  bodyDepth: number;
  roofY: number;
  roofZ: number;
  roofLen: number;
  hoodY: number;
  hoodZ: number;
  hoodLen: number;
  hoodRot: number;
  trunkY: number;
  trunkZ: number;
  frontZ: number;
  rearZ: number;
  wheelX: number;
  frontWheelZ: number;
  rearWheelZ: number;
  frontRadius: number;
  rearRadius: number;
  canopyY: number;
  canopyZ: number;
  canopyH: number;
  canopyLen: number;
  glassW: number;
  headlightY: number;
  taillightY: number;
}

function getArchetypeProfile(archetype: CarArchetype): { shape: THREE.Shape; dims: ArchetypeDims } {
  const s = new THREE.Shape();

  switch (archetype) {
    case 'supercar': {
      s.moveTo(-2.32, 0.22);
      s.lineTo(-2.38, 0.66);
      s.lineTo(-2.14, 0.88);
      s.lineTo(-1.12, 0.98);
      s.lineTo(-0.56, 1.15);
      s.lineTo(0.28, 1.14);
      s.lineTo(1.12, 0.78);
      s.lineTo(2.20, 0.56);
      s.quadraticCurveTo(2.44, 0.48, 2.42, 0.24);
      s.lineTo(2.36, 0.18);
      s.lineTo(-2.32, 0.18);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.94,
          roofY: 1.17,
          roofZ: -0.14,
          roofLen: 0.92,
          hoodY: 0.71,
          hoodZ: 1.62,
          hoodLen: 1.2,
          hoodRot: 0.19,
          trunkY: 0.90,
          trunkZ: -2.2,
          frontZ: 2.44,
          rearZ: -2.38,
          wheelX: 0.98,
          frontWheelZ: 1.44,
          rearWheelZ: -1.36,
          frontRadius: 0.35,
          rearRadius: 0.38,
          canopyY: 0.96,
          canopyZ: 0.02,
          canopyH: 0.32,
          canopyLen: 1.72,
          glassW: 1.56,
          headlightY: 0.50,
          taillightY: 0.66,
        },
      };
    }
    case 'hypercar': {
      s.moveTo(-2.38, 0.22);
      s.lineTo(-2.42, 0.62);
      s.lineTo(-2.06, 0.90);
      s.lineTo(-1.02, 0.95);
      s.lineTo(-0.42, 1.13);
      s.lineTo(0.45, 1.12);
      s.lineTo(1.22, 0.74);
      s.lineTo(2.24, 0.52);
      s.quadraticCurveTo(2.48, 0.42, 2.46, 0.20);
      s.lineTo(2.36, 0.16);
      s.lineTo(-2.38, 0.16);
      return {
        shape: s,
        dims: {
          bodyDepth: 2.00,
          roofY: 1.15,
          roofZ: 0.0,
          roofLen: 0.96,
          hoodY: 0.66,
          hoodZ: 1.68,
          hoodLen: 1.15,
          hoodRot: 0.2,
          trunkY: 0.88,
          trunkZ: -2.26,
          frontZ: 2.48,
          rearZ: -2.42,
          wheelX: 1.0,
          frontWheelZ: 1.48,
          rearWheelZ: -1.38,
          frontRadius: 0.35,
          rearRadius: 0.38,
          canopyY: 0.94,
          canopyZ: 0.08,
          canopyH: 0.32,
          canopyLen: 1.68,
          glassW: 1.54,
          headlightY: 0.48,
          taillightY: 0.64,
        },
      };
    }
    case 'muscle': {
      s.moveTo(-2.38, 0.24);
      s.lineTo(-2.42, 0.86);
      s.lineTo(-2.22, 0.98);
      s.lineTo(-1.35, 1.00);
      s.lineTo(-0.82, 1.34);
      s.lineTo(0.24, 1.34);
      s.lineTo(0.76, 0.98);
      s.lineTo(2.28, 0.88);
      s.lineTo(2.42, 0.68);
      s.lineTo(2.42, 0.22);
      s.lineTo(-2.38, 0.22);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.88,
          roofY: 1.36,
          roofZ: -0.28,
          roofLen: 1.16,
          hoodY: 0.95,
          hoodZ: 1.52,
          hoodLen: 1.52,
          hoodRot: 0.06,
          trunkY: 1.00,
          trunkZ: -2.22,
          frontZ: 2.44,
          rearZ: -2.42,
          wheelX: 0.96,
          frontWheelZ: 1.46,
          rearWheelZ: -1.36,
          frontRadius: 0.38,
          rearRadius: 0.40,
          canopyY: 1.13,
          canopyZ: -0.24,
          canopyH: 0.38,
          canopyLen: 1.78,
          glassW: 1.62,
          headlightY: 0.66,
          taillightY: 0.78,
        },
      };
    }
    case 'jdm': {
      s.moveTo(-2.30, 0.22);
      s.lineTo(-2.35, 0.72);
      s.lineTo(-2.12, 0.90);
      s.lineTo(-1.32, 0.92);
      s.lineTo(-0.68, 1.24);
      s.lineTo(0.32, 1.24);
      s.lineTo(0.96, 0.86);
      s.lineTo(2.14, 0.68);
      s.quadraticCurveTo(2.38, 0.60, 2.38, 0.34);
      s.lineTo(2.34, 0.19);
      s.lineTo(-2.30, 0.19);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.82,
          roofY: 1.26,
          roofZ: -0.18,
          roofLen: 1.08,
          hoodY: 0.79,
          hoodZ: 1.54,
          hoodLen: 1.30,
          hoodRot: 0.13,
          trunkY: 0.92,
          trunkZ: -2.18,
          frontZ: 2.39,
          rearZ: -2.35,
          wheelX: 0.93,
          frontWheelZ: 1.40,
          rearWheelZ: -1.34,
          frontRadius: 0.35,
          rearRadius: 0.37,
          canopyY: 1.04,
          canopyZ: -0.12,
          canopyH: 0.36,
          canopyLen: 1.78,
          glassW: 1.56,
          headlightY: 0.56,
          taillightY: 0.72,
        },
      };
    }
    case 'suv': {
      s.moveTo(-2.30, 0.34);
      s.lineTo(-2.36, 1.08);
      s.lineTo(-2.28, 1.88);
      s.lineTo(-2.05, 1.92);
      s.lineTo(0.55, 1.92);
      s.lineTo(0.96, 1.18);
      s.lineTo(2.26, 1.12);
      s.lineTo(2.38, 0.92);
      s.lineTo(2.38, 0.34);
      s.lineTo(-2.30, 0.34);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.98,
          roofY: 1.94,
          roofZ: -0.74,
          roofLen: 2.66,
          hoodY: 1.18,
          hoodZ: 1.58,
          hoodLen: 1.32,
          hoodRot: 0.04,
          trunkY: 1.88,
          trunkZ: -2.26,
          frontZ: 2.40,
          rearZ: -2.38,
          wheelX: 1.02,
          frontWheelZ: 1.46,
          rearWheelZ: -1.42,
          frontRadius: 0.45,
          rearRadius: 0.45,
          canopyY: 1.52,
          canopyZ: -0.72,
          canopyH: 0.62,
          canopyLen: 2.86,
          glassW: 1.76,
          headlightY: 0.88,
          taillightY: 0.92,
        },
      };
    }
    case 'truck': {
      s.moveTo(-2.55, 0.36);
      s.lineTo(-2.60, 1.12);
      s.lineTo(-0.88, 1.14);
      s.lineTo(-0.84, 1.88);
      s.lineTo(0.56, 1.88);
      s.lineTo(0.98, 1.16);
      s.lineTo(2.36, 1.10);
      s.lineTo(2.48, 0.86);
      s.lineTo(2.48, 0.36);
      s.lineTo(-2.55, 0.36);
      return {
        shape: s,
        dims: {
          bodyDepth: 2.02,
          roofY: 1.90,
          roofZ: -0.14,
          roofLen: 1.44,
          hoodY: 1.16,
          hoodZ: 1.66,
          hoodLen: 1.36,
          hoodRot: 0.04,
          trunkY: 1.14,
          trunkZ: -2.42,
          frontZ: 2.50,
          rearZ: -2.60,
          wheelX: 1.04,
          frontWheelZ: 1.56,
          rearWheelZ: -1.56,
          frontRadius: 0.48,
          rearRadius: 0.48,
          canopyY: 1.50,
          canopyZ: -0.14,
          canopyH: 0.58,
          canopyLen: 1.68,
          glassW: 1.76,
          headlightY: 0.88,
          taillightY: 0.92,
        },
      };
    }
    case 'hatchback': {
      s.moveTo(-1.92, 0.24);
      s.lineTo(-1.98, 0.86);
      s.lineTo(-1.82, 1.40);
      s.lineTo(-1.46, 1.44);
      s.lineTo(0.28, 1.44);
      s.lineTo(0.86, 0.96);
      s.lineTo(1.86, 0.80);
      s.quadraticCurveTo(2.04, 0.72, 2.04, 0.36);
      s.lineTo(1.98, 0.22);
      s.lineTo(-1.92, 0.22);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.78,
          roofY: 1.46,
          roofZ: -0.58,
          roofLen: 1.76,
          hoodY: 0.90,
          hoodZ: 1.36,
          hoodLen: 0.98,
          hoodRot: 0.14,
          trunkY: 1.44,
          trunkZ: -1.80,
          frontZ: 2.05,
          rearZ: -1.98,
          wheelX: 0.91,
          frontWheelZ: 1.24,
          rearWheelZ: -1.24,
          frontRadius: 0.34,
          rearRadius: 0.34,
          canopyY: 1.18,
          canopyZ: -0.46,
          canopyH: 0.44,
          canopyLen: 2.02,
          glassW: 1.56,
          headlightY: 0.62,
          taillightY: 0.86,
        },
      };
    }
    case 'f1': {
      s.moveTo(-2.35, 0.16);
      s.lineTo(-2.38, 0.42);
      s.lineTo(-1.42, 0.56);
      s.lineTo(-0.45, 0.86);
      s.lineTo(0.28, 0.60);
      s.lineTo(1.22, 0.46);
      s.lineTo(2.38, 0.28);
      s.lineTo(2.42, 0.16);
      s.lineTo(-2.35, 0.16);
      return {
        shape: s,
        dims: {
          bodyDepth: 0.78,
          roofY: 0.90,
          roofZ: -0.35,
          roofLen: 0.65,
          hoodY: 0.44,
          hoodZ: 1.45,
          hoodLen: 1.45,
          hoodRot: 0.12,
          trunkY: 0.68,
          trunkZ: -2.28,
          frontZ: 2.46,
          rearZ: -2.42,
          wheelX: 1.06,
          frontWheelZ: 1.58,
          rearWheelZ: -1.48,
          frontRadius: 0.36,
          rearRadius: 0.40,
          canopyY: 0.72,
          canopyZ: 0.05,
          canopyH: 0.18,
          canopyLen: 0.62,
          glassW: 0.62,
          headlightY: 0.32,
          taillightY: 0.42,
        },
      };
    }
    case 'van': {
      s.moveTo(-2.46, 0.30);
      s.lineTo(-2.52, 1.12);
      s.lineTo(-2.46, 2.02);
      s.lineTo(-2.22, 2.08);
      s.lineTo(1.52, 2.08);
      s.lineTo(2.04, 1.38);
      s.lineTo(2.32, 0.92);
      s.lineTo(2.34, 0.30);
      s.lineTo(-2.46, 0.30);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.92,
          roofY: 2.10,
          roofZ: -0.36,
          roofLen: 3.68,
          hoodY: 1.24,
          hoodZ: 1.94,
          hoodLen: 0.62,
          hoodRot: 0.42,
          trunkY: 2.02,
          trunkZ: -2.42,
          frontZ: 2.36,
          rearZ: -2.52,
          wheelX: 0.98,
          frontWheelZ: 1.56,
          rearWheelZ: -1.48,
          frontRadius: 0.39,
          rearRadius: 0.39,
          canopyY: 1.58,
          canopyZ: -0.22,
          canopyH: 0.68,
          canopyLen: 3.92,
          glassW: 1.78,
          headlightY: 0.78,
          taillightY: 0.92,
        },
      };
    }
    case 'classic': {
      s.moveTo(-2.28, 0.28);
      s.lineTo(-2.36, 0.78);
      s.lineTo(-2.14, 0.96);
      s.lineTo(-1.38, 1.02);
      s.quadraticCurveTo(-0.84, 1.56, -0.18, 1.56);
      s.quadraticCurveTo(0.46, 1.56, 0.88, 1.02);
      s.lineTo(1.94, 0.92);
      s.quadraticCurveTo(2.32, 0.86, 2.34, 0.48);
      s.lineTo(2.28, 0.26);
      s.lineTo(-2.28, 0.26);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.76,
          roofY: 1.58,
          roofZ: -0.18,
          roofLen: 1.26,
          hoodY: 0.97,
          hoodZ: 1.48,
          hoodLen: 1.26,
          hoodRot: 0.08,
          trunkY: 0.98,
          trunkZ: -2.14,
          frontZ: 2.36,
          rearZ: -2.36,
          wheelX: 0.92,
          frontWheelZ: 1.38,
          rearWheelZ: -1.36,
          frontRadius: 0.38,
          rearRadius: 0.38,
          canopyY: 1.26,
          canopyZ: -0.18,
          canopyH: 0.46,
          canopyLen: 1.76,
          glassW: 1.52,
          headlightY: 0.68,
          taillightY: 0.72,
        },
      };
    }
    case 'sedan': {
      s.moveTo(-2.36, 0.24);
      s.lineTo(-2.40, 0.78);
      s.lineTo(-2.22, 0.98);
      s.lineTo(-1.42, 1.00);
      s.lineTo(-0.92, 1.38);
      s.lineTo(0.42, 1.38);
      s.lineTo(1.02, 0.94);
      s.lineTo(2.22, 0.80);
      s.quadraticCurveTo(2.40, 0.72, 2.40, 0.42);
      s.lineTo(2.36, 0.21);
      s.lineTo(-2.36, 0.21);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.82,
          roofY: 1.40,
          roofZ: -0.24,
          roofLen: 1.42,
          hoodY: 0.89,
          hoodZ: 1.58,
          hoodLen: 1.24,
          hoodRot: 0.10,
          trunkY: 0.98,
          trunkZ: -2.24,
          frontZ: 2.42,
          rearZ: -2.40,
          wheelX: 0.93,
          frontWheelZ: 1.44,
          rearWheelZ: -1.40,
          frontRadius: 0.36,
          rearRadius: 0.36,
          canopyY: 1.14,
          canopyZ: -0.22,
          canopyH: 0.42,
          canopyLen: 2.04,
          glassW: 1.60,
          headlightY: 0.64,
          taillightY: 0.78,
        },
      };
    }
    case 'bmw':
    default: {
      s.moveTo(-2.34, 0.25);
      s.lineTo(-2.38, 0.72);
      s.lineTo(-2.22, 0.94);
      s.lineTo(-1.46, 0.96);
      s.lineTo(-0.88, 1.30);
      s.lineTo(0.28, 1.31);
      s.lineTo(0.92, 0.92);
      s.lineTo(2.18, 0.78);
      s.quadraticCurveTo(2.38, 0.72, 2.40, 0.44);
      s.lineTo(2.36, 0.20);
      s.lineTo(-2.34, 0.20);
      return {
        shape: s,
        dims: {
          bodyDepth: 1.78,
          roofY: 1.32,
          roofZ: -0.22,
          roofLen: 1.24,
          hoodY: 0.85,
          hoodZ: 1.54,
          hoodLen: 1.36,
          hoodRot: 0.085,
          trunkY: 0.96,
          trunkZ: -2.26,
          frontZ: 2.42,
          rearZ: -2.39,
          wheelX: 0.92,
          frontWheelZ: 1.42,
          rearWheelZ: -1.36,
          frontRadius: 0.36,
          rearRadius: 0.38,
          canopyY: 1.07,
          canopyZ: -0.16,
          canopyH: 0.40,
          canopyLen: 1.88,
          glassW: 1.54,
          headlightY: 0.63,
          taillightY: 0.74,
        },
      };
    }
  }
}

/**
 * Builds any requested car archetype (BMW, Supercar, Hypercar, Muscle, JDM, SUV, Truck, Sedan)
 * with dynamic 3D modifications parsed from user search prompts.
 */
export function buildHypercar(
  config: VehicleConfig,
  shared: SharedMaterials,
  isPlayer: boolean,
  isSoftwareGl: boolean,
): VehicleRig {
  if (SPECIAL_ARCHETYPES.has(config.archetype)) {
    return buildSpecialVehicle(config, shared, isPlayer, isSoftwareGl);
  }
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const baseBodyY = config.rideHeightOffset;
  bodyGroup.position.y = baseBodyY;
  root.add(bodyGroup);

  const damageDentGroup = new THREE.Group();
  bodyGroup.add(damageDentGroup);

  const { shape: sideProfile, dims } = getArchetypeProfile(config.archetype);
  const paintMaterial = createPaintMaterial(config.paintColor, config.finish);
  const rimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.rimColor),
    metalness: 0.9,
    roughness: 0.2,
  });
  const caliperMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.caliperColor),
    metalness: 0.45,
    roughness: 0.28,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: shared.carbonTex,
    roughness: 0.34,
    metalness: 0.45,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    roughness: 0.72,
    metalness: 0.2,
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x05080d,
    metalness: 0.15,
    roughness: 0.05,
    transparent: true,
    opacity: isPlayer ? Math.min(0.88, Math.max(0.35, config.tintLevel * 0.72)) : Math.max(0.84, config.tintLevel),
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });
  const hlColor = new THREE.Color(config.headlightColor || '#eaf4ff');
  const headLightMaterial = new THREE.MeshStandardMaterial({
    color: hlColor,
    emissive: hlColor,
    emissiveIntensity: 1.9,
    roughness: 0.08,
  });
  const drlAmberMat = new THREE.MeshStandardMaterial({
    color: 0xffd066,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.1,
  });
  const tailLightMaterial = new THREE.MeshStandardMaterial({
    color: 0x5c0a12,
    emissive: 0xef1f2f,
    emissiveIntensity: 1.25,
    roughness: 0.16,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.45,
    metalness: 0.5,
    roughness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.96,
    roughness: 0.12,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.stripeColor || '#dc2626'),
    metalness: 0.35,
    roughness: 0.26,
  });

  // Ground contact shadow decal beneath car
  const shadowGeo = new THREE.PlaneGeometry(dims.bodyDepth + 1.15, Math.abs(dims.frontZ - dims.rearZ) + 0.8);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shared.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Optional Neon Underglow Kit (strips + glowing road decal!)
  if (config.underglowColor) {
    const glowCol = new THREE.Color(config.underglowColor);
    const glowStripMat = new THREE.MeshBasicMaterial({ color: glowCol });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 2.55), glowStripMat);
      strip.position.set(side * (dims.bodyDepth * 0.48), 0.15, 0);
      bodyGroup.add(strip);
    }
    const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth * 0.8, 0.03, 0.06), glowStripMat);
    frontStrip.position.set(0, 0.15, dims.frontZ - 0.15);
    bodyGroup.add(frontStrip);
    const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth * 0.8, 0.03, 0.06), glowStripMat);
    rearStrip.position.set(0, 0.15, dims.rearZ + 0.15);
    bodyGroup.add(rearStrip);

    const glowDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(dims.bodyDepth + 1.5, Math.abs(dims.frontZ - dims.rearZ) + 1.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: shared.contactShadowTex,
        color: glowCol,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glowDecal.position.y = 0.045;
    root.add(glowDecal);
  }

  // --- Primary Chassis Extrusion ---
  const bodyExtrude = new THREE.ExtrudeGeometry(sideProfile, {
    depth: dims.bodyDepth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.07,
    bevelSegments: 4,
    curveSegments: 14,
  });
  bodyExtrude.translate(0, 0, -dims.bodyDepth / 2);
  bodyExtrude.rotateY(-Math.PI / 2);

  const mainBody = new THREE.Mesh(bodyExtrude, paintMaterial);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  damageDentGroup.add(mainBody);

  // --- Hood Panel + Hood Modifications ---
  const hoodMat = config.carbonHood ? carbonMat : paintMaterial;
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth * 0.82, 0.07, dims.hoodLen), hoodMat);
  hoodMesh.position.set(0, dims.hoodY, dims.hoodZ);
  hoodMesh.rotation.x = dims.hoodRot;
  hoodMesh.castShadow = true;
  damageDentGroup.add(hoodMesh);

  if (config.hoodStyle === 'power_dome') {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, dims.hoodLen * 0.78), hoodMat);
    dome.position.set(0, 0.04, -0.02);
    hoodMesh.add(dome);
    for (const side of [-1, 1]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.34), carbonMat);
      vent.position.set(side * 0.46, 0.042, 0.12);
      vent.rotation.y = side * -0.14;
      hoodMesh.add(vent);
    }
  } else if (config.hoodStyle === 'scoop') {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.68), config.carbonHood ? carbonMat : darkTrimMat);
    scoop.position.set(0, 0.09, -0.06);
    hoodMesh.add(scoop);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.06), darkTrimMat);
    mouth.position.set(0, 0.09, 0.28);
    hoodMesh.add(mouth);
  } else if (config.hoodStyle === 'blower') {
    // Exposed chrome muscle supercharger blower!
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.64), chromeMat);
    block.position.set(0, 0.15, -0.06);
    hoodMesh.add(block);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.38), redAccentMat);
    intake.position.set(0, 0.28, 0.02);
    hoodMesh.add(intake);
    for (const bx of [-0.14, 0, 0.14]) {
      const butterfly = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12).rotateX(Math.PI / 2), darkTrimMat);
      butterfly.position.set(bx, 0.28, 0.22);
      hoodMesh.add(butterfly);
    }
  } else if (config.hoodStyle === 'vents') {
    for (const side of [-1, 1]) {
      const v1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.44), darkTrimMat);
      v1.position.set(side * 0.40, 0.045, 0.06);
      v1.rotation.y = side * -0.15;
      hoodMesh.add(v1);
    }
  }

  // --- Racing Stripes (hood + roof + rear deck) ---
  if (config.racingStripes) {
    for (const sx of [-0.17, 0.17]) {
      const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, dims.hoodLen + 0.04), stripeMat);
      hStripe.position.set(sx, 0.042, 0);
      hoodMesh.add(hStripe);
      const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, dims.roofLen), stripeMat);
      rStripe.position.set(sx, dims.roofY + 0.03, dims.roofZ);
      bodyGroup.add(rStripe);
    }
  }

  // --- Widebody Fender Flares, Side Skirts & Mirrors ---
  const halfW = dims.bodyDepth / 2;
  for (const side of [-1, 1]) {
    if (config.widebody) {
      const archH = config.archetype === 'suv' || config.archetype === 'truck' ? 0.56 : 0.44;
      const archY = config.archetype === 'suv' || config.archetype === 'truck' ? 0.72 : 0.55;
      const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.30, archH, 1.54), paintMaterial);
      haunch.position.set(side * (halfW + 0.07), archY, dims.rearWheelZ + 0.08);
      haunch.rotation.z = side * -0.09;
      haunch.castShadow = true;
      damageDentGroup.add(haunch);

      const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.26, archH * 0.92, 1.30), paintMaterial);
      frontFender.position.set(side * (halfW + 0.05), archY - 0.02, dims.frontWheelZ - 0.04);
      frontFender.rotation.z = side * -0.09;
      frontFender.castShadow = true;
      damageDentGroup.add(frontFender);
    }

    if (config.sideSkirts) {
      const skirtY = config.archetype === 'suv' || config.archetype === 'truck' ? 0.32 : 0.19;
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 2.02), carbonMat);
      skirt.position.set(side * (halfW + 0.11), skirtY, 0.04);
      bodyGroup.add(skirt);
      if (config.widebody && config.archetype !== 'suv' && config.archetype !== 'truck') {
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.24), carbonMat);
        winglet.position.set(side * (halfW + 0.20), skirtY + 0.07, -0.78);
        bodyGroup.add(winglet);
      }
    }

    // Wing mirrors
    const mirY = dims.hoodY + 0.16;
    const mirZ = config.archetype === 'supercar' || config.archetype === 'hypercar' ? 0.72 : 0.62;
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.07), carbonMat);
    mirrorStem.position.set(side * (halfW + 0.09), mirY, mirZ);
    bodyGroup.add(mirrorStem);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.15), config.archetype === 'bmw' || config.carbonRoof ? carbonMat : paintMaterial);
    mirrorCap.position.set(side * (halfW + 0.20), mirY + 0.04, mirZ - 0.03);
    bodyGroup.add(mirrorCap);

    // Front bumper dive-plane carbon canards
    if (config.canards) {
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.28), carbonMat);
      canard.position.set(side * (halfW + 0.11), dims.headlightY - 0.28, dims.frontZ - 0.16);
      canard.rotation.set(0.22, side * 0.24, side * -0.18);
      bodyGroup.add(canard);
    }

    // BMW M side fender gills
    if (config.archetype === 'bmw') {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.42), darkTrimMat);
      gill.position.set(side * (halfW + 0.17), 0.66, 0.68);
      bodyGroup.add(gill);
      const gillStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.26), redAccentMat);
      gillStrip.position.set(side * (halfW + 0.172), 0.66, 0.66);
      bodyGroup.add(gillStrip);
    }

    // Supercar / Hypercar side aero intakes
    if (config.archetype === 'supercar' || config.archetype === 'hypercar') {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.88), darkTrimMat);
      scoop.position.set(side * (halfW + 0.05), 0.56, -0.58);
      bodyGroup.add(scoop);
    }
  }

  // --- Front Aero Splitter ---
  if (config.frontSplitter && config.archetype !== 'suv' && config.archetype !== 'truck') {
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.36, 0.055, 0.52), carbonMat);
    splitter.position.set(0, 0.16, dims.frontZ - 0.11);
    bodyGroup.add(splitter);
    for (const side of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.28), carbonMat);
      end.position.set(side * (halfW + 0.18), 0.21, dims.frontZ - 0.08);
      bodyGroup.add(end);
    }
  }

  // --- Brand-Signature Front Grille & Headlights ---
  if (config.archetype === 'bmw') {
    for (const side of [-1, 1]) {
      const kFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.09), redAccentMat);
      kFrame.position.set(side * 0.22, 0.48, dims.frontZ);
      bodyGroup.add(kFrame);
      const kInner = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.39, 0.105), darkTrimMat);
      kInner.position.set(side * 0.22, 0.48, dims.frontZ + 0.005);
      bodyGroup.add(kInner);
      for (let i = 0; i < 4; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.022, 0.115), carbonMat);
        slat.position.set(side * 0.22, 0.36 + i * 0.078, dims.frontZ + 0.01);
        bodyGroup.add(slat);
      }
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.18), darkTrimMat);
      housing.position.set(side * 0.72, 0.63, dims.frontZ - 0.10);
      housing.rotation.y = side * -0.18;
      bodyGroup.add(housing);
      for (const innerOff of [-0.11, 0.11]) {
        const drl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.042, 0.20), headLightMaterial);
        drl.position.set(side * 0.72 + innerOff, 0.61, dims.frontZ - 0.09);
        drl.rotation.y = side * -0.18;
        bodyGroup.add(drl);
      }
      const accent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.205), drlAmberMat);
      accent.position.set(side * 0.87, 0.66, dims.frontZ - 0.12);
      accent.rotation.y = side * -0.18;
      bodyGroup.add(accent);
    }
    const roundel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.015, 16),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.7, roughness: 0.2 }),
    );
    roundel.position.set(0, 0.75, dims.frontZ - 0.12);
    roundel.rotation.x = 1.15;
    bodyGroup.add(roundel);
  } else if (config.archetype === 'jdm') {
    // Exposed front-mount aluminum intercooler!
    const fmicCutout = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.10), darkTrimMat);
    fmicCutout.position.set(0, 0.30, dims.frontZ - 0.02);
    bodyGroup.add(fmicCutout);
    const intercooler = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.20, 0.12), chromeMat);
    intercooler.position.set(0, 0.30, dims.frontZ - 0.01);
    bodyGroup.add(intercooler);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.18), headLightMaterial);
      hl.position.set(side * 0.66, dims.headlightY, dims.frontZ - 0.11);
      hl.rotation.y = side * -0.22;
      bodyGroup.add(hl);
    }
  } else if (config.archetype === 'muscle') {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.26, 0.10), darkTrimMat);
    grille.position.set(0, dims.headlightY, dims.frontZ - 0.02);
    bodyGroup.add(grille);
    for (const side of [-1, 1]) {
      for (const off of [-0.14, 0.06]) {
        const roundHl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.085, 0.08, 16).rotateX(Math.PI / 2),
          headLightMaterial,
        );
        roundHl.position.set(side * (0.68 + off), dims.headlightY, dims.frontZ + 0.02);
        bodyGroup.add(roundHl);
      }
    }
  } else if (config.archetype === 'suv' || config.archetype === 'truck') {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.34, 0.10), darkTrimMat);
    grille.position.set(0, dims.headlightY, dims.frontZ - 0.02);
    bodyGroup.add(grille);
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.035, 0.12), chromeMat);
      bar.position.set(0, dims.headlightY - 0.1 + i * 0.1, dims.frontZ);
      bodyGroup.add(bar);
    }
    // Bullbar / skid plate
    const bull = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.08, 0.20, 0.20), darkTrimMat);
    bull.position.set(0, 0.44, dims.frontZ + 0.06);
    bodyGroup.add(bull);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(
        config.archetype === 'suv'
          ? new THREE.CylinderGeometry(0.13, 0.13, 0.10, 18).rotateX(Math.PI / 2)
          : new THREE.BoxGeometry(0.36, 0.18, 0.12),
        headLightMaterial,
      );
      hl.position.set(side * 0.78, dims.headlightY, dims.frontZ);
      bodyGroup.add(hl);
    }
    // Roof LED light bar!
    const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.12), headLightMaterial);
    roofBar.position.set(0, dims.roofY + 0.06, dims.roofZ + dims.roofLen * 0.46);
    bodyGroup.add(roofBar);
  } else if (config.archetype === 'f1') {
    // Wide low Formula 1 front wing + endplates + suspension wishbones + halo + airbox!
    const fWing = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.05, 0.48), carbonMat);
    fWing.position.set(0, 0.16, dims.frontZ - 0.04);
    bodyGroup.add(fWing);
    for (const side of [-1, 1]) {
      const fEnd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.56), paintMaterial);
      fEnd.position.set(side * 1.16, 0.24, dims.frontZ - 0.04);
      bodyGroup.add(fEnd);
      // Sidepods
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 1.52), paintMaterial);
      pod.position.set(side * 0.64, 0.38, -0.32);
      bodyGroup.add(pod);
      const podIntake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.08), darkTrimMat);
      podIntake.position.set(side * 0.64, 0.40, 0.45);
      bodyGroup.add(podIntake);
      // Exposed suspension wishbone arms
      for (const wz of [dims.frontWheelZ, dims.rearWheelZ]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.08), carbonMat);
        arm.position.set(side * 0.68, 0.34, wz);
        bodyGroup.add(arm);
      }
    }
    // Cockpit halo arch
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 20, Math.PI), darkTrimMat);
    halo.position.set(0, 0.72, 0.12);
    halo.rotation.x = Math.PI / 2;
    bodyGroup.add(halo);
    // Airbox scoop behind cockpit
    const airbox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.78), paintMaterial);
    airbox.position.set(0, 0.88, -0.56);
    bodyGroup.add(airbox);
    const noseCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.45), headLightMaterial);
    noseCap.position.set(0, 0.24, dims.frontZ - 0.2);
    bodyGroup.add(noseCap);
  } else if (config.archetype === 'classic') {
    // Gleaming chrome classic bumper + protruding round vintage headlights + oval grille!
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.18, 0.14, 0.18), chromeMat);
    fBumper.position.set(0, 0.34, dims.frontZ + 0.06);
    bodyGroup.add(fBumper);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.18, 0.14, 0.18), chromeMat);
    rBumper.position.set(0, 0.36, dims.rearZ - 0.06);
    bodyGroup.add(rBumper);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.10), chromeMat);
    grille.position.set(0, 0.56, dims.frontZ - 0.01);
    bodyGroup.add(grille);
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.025, 0.12), darkTrimMat);
      bar.position.set(0, 0.42 + i * 0.07, dims.frontZ);
      bodyGroup.add(bar);
    }
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.17, 0.18, 18).rotateX(Math.PI / 2),
        chromeMat,
      );
      housing.position.set(side * 0.68, dims.headlightY, dims.frontZ - 0.06);
      bodyGroup.add(housing);
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.20, 18).rotateX(Math.PI / 2),
        headLightMaterial,
      );
      lens.position.set(side * 0.68, dims.headlightY, dims.frontZ - 0.05);
      bodyGroup.add(lens);
    }
  } else if (config.archetype === 'van') {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 0.10), darkTrimMat);
    grille.position.set(0, 0.62, dims.frontZ - 0.01);
    bodyGroup.add(grille);
    const vBumper = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.08, 0.22, 0.16), darkTrimMat);
    vBumper.position.set(0, 0.38, dims.frontZ + 0.02);
    bodyGroup.add(vBumper);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.12), headLightMaterial);
      hl.position.set(side * 0.72, dims.headlightY, dims.frontZ);
      bodyGroup.add(hl);
      // Roof rack rail
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 3.1), darkTrimMat);
      rail.position.set(side * 0.76, dims.roofY + 0.06, dims.roofZ);
      bodyGroup.add(rail);
    }
  } else if (config.archetype === 'hatchback') {
    const hGrille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.10), darkTrimMat);
    hGrille.position.set(0, 0.44, dims.frontZ - 0.03);
    bodyGroup.add(hGrille);
    const redLip = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.03, 0.12), redAccentMat);
    redLip.position.set(0, 0.54, dims.frontZ - 0.02);
    bodyGroup.add(redLip);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.16), headLightMaterial);
      hl.position.set(side * 0.64, dims.headlightY, dims.frontZ - 0.08);
      hl.rotation.y = side * -0.18;
      bodyGroup.add(hl);
    }
  } else if (config.archetype === 'sedan') {
    // Upright luxury chrome multi-slat grille (Mercedes / Audi / Rolls vibe)
    const sGrille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.34, 0.10), darkTrimMat);
    sGrille.position.set(0, 0.52, dims.frontZ - 0.03);
    bodyGroup.add(sGrille);
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.024, 0.12), chromeMat);
      slat.position.set(0, 0.40 + i * 0.08, dims.frontZ - 0.01);
      bodyGroup.add(slat);
    }
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.18), headLightMaterial);
      hl.position.set(side * (halfW - 0.24), dims.headlightY, dims.frontZ - 0.10);
      hl.rotation.y = side * -0.2;
      bodyGroup.add(hl);
    }
  } else if (config.archetype === 'hypercar') {
    // Iconic central aero horseshoe + rear shark fin!
    const horseshoe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.10), darkTrimMat);
    horseshoe.position.set(0, 0.36, dims.frontZ - 0.06);
    bodyGroup.add(horseshoe);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 1.35), carbonMat);
    fin.position.set(0, dims.roofY - 0.10, -1.28);
    bodyGroup.add(fin);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.065, 0.20), headLightMaterial);
      hl.position.set(side * (halfW - 0.28), dims.headlightY, dims.frontZ - 0.16);
      hl.rotation.y = side * -0.28;
      bodyGroup.add(hl);
    }
  } else {
    // Supercar wedge aggressive split intakes + rear engine louvers
    const intake = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth * 0.84, 0.18, 0.10), darkTrimMat);
    intake.position.set(0, 0.28, dims.frontZ - 0.08);
    bodyGroup.add(intake);
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.09), darkTrimMat);
      louver.position.set(0, 0.96 - i * 0.04, -1.10 - i * 0.20);
      louver.rotation.x = 0.24;
      bodyGroup.add(louver);
    }
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.22), headLightMaterial);
      hl.position.set(side * (halfW - 0.24), dims.headlightY, dims.frontZ - 0.18);
      hl.rotation.y = side * -0.28;
      bodyGroup.add(hl);
    }
  }

  // --- Greenhouse Canopy, Roof & Optional Roof Scoop ---
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(dims.glassW + 0.08, dims.canopyH, dims.canopyLen),
    glassMaterial,
  );
  canopy.position.set(0, dims.canopyY, dims.canopyZ);
  canopy.scale.set(0.96, 0.96, 0.96);
  bodyGroup.add(canopy);

  const roofPanel = new THREE.Mesh(
    new THREE.BoxGeometry(dims.glassW - 0.06, 0.05, dims.roofLen),
    config.carbonRoof ? carbonMat : paintMaterial,
  );
  roofPanel.position.set(0, dims.roofY, dims.roofZ);
  bodyGroup.add(roofPanel);

  if (config.roofScoop) {
    const rScoop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.76), carbonMat);
    rScoop.position.set(0, dims.roofY + 0.09, dims.roofZ + 0.10);
    bodyGroup.add(rScoop);
    const rMouth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.06), darkTrimMat);
    rMouth.position.set(0, dims.roofY + 0.09, dims.roofZ + 0.48);
    bodyGroup.add(rMouth);
  }

  // Truck open cargo bed accent
  if (config.archetype === 'truck') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 1.56), darkTrimMat);
    bed.position.set(0, 1.12, -1.72);
    bodyGroup.add(bed);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 1.52), darkTrimMat);
      rail.position.set(side * 0.92, 1.22, -1.72);
      bodyGroup.add(rail);
    }
  }

  // SUV rear spare tire carrier
  if (config.archetype === 'suv') {
    const spare = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.28, 20).rotateX(Math.PI / 2),
      darkTrimMat,
    );
    spare.position.set(0, 1.18, dims.rearZ - 0.12);
    bodyGroup.add(spare);
    const spareCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.30, 16).rotateX(Math.PI / 2),
      paintMaterial,
    );
    spareCap.position.set(0, 1.18, dims.rearZ - 0.12);
    bodyGroup.add(spareCap);
  }

  // --- Rear Diffuser & Exhaust System ---
  if (config.rearDiffuser) {
    const diffY = config.archetype === 'suv' || config.archetype === 'truck' ? 0.36 : 0.27;
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.14, 0.25, 0.36), carbonMat);
    diffuser.position.set(0, diffY, dims.rearZ + 0.06);
    bodyGroup.add(diffuser);
    for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.39), darkTrimMat);
      fin.position.set(fx, diffY - 0.01, dims.rearZ + 0.04);
      bodyGroup.add(fin);
    }
  }

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x9fa8b5,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.25,
    metalness: 0.96,
    roughness: 0.16,
  });
  const exhaustY = config.archetype === 'suv' || config.archetype === 'truck' ? 0.38 : 0.29;
  if (config.exhaustStyle === 'quad') {
    for (const ex of [-0.46, -0.32, 0.32, 0.46]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.22, 12).rotateX(Math.PI / 2), exhaustMat);
      pipe.position.set(ex, exhaustY, dims.rearZ - 0.06);
      bodyGroup.add(pipe);
    }
  } else if (config.exhaustStyle === 'center') {
    for (const ex of [-0.14, 0, 0.14]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.24, 12).rotateX(Math.PI / 2), exhaustMat);
      pipe.position.set(ex, exhaustY + 0.02, dims.rearZ - 0.08);
      bodyGroup.add(pipe);
    }
  } else if (config.exhaustStyle === 'side') {
    for (const side of [-1, 1]) {
      for (const zOff of [-0.52, -0.70]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12).rotateZ(Math.PI / 2), chromeMat);
        pipe.position.set(side * (halfW + 0.14), exhaustY - 0.02, zOff);
        bodyGroup.add(pipe);
      }
    }
  } else {
    for (const ex of [-0.58, 0.58]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.24, 14).rotateX(Math.PI / 2), exhaustMat);
      pipe.position.set(ex, exhaustY, dims.rearZ - 0.07);
      bodyGroup.add(pipe);
    }
  }

  // Optional Rear Jet / Nitro Booster Pods (only built when user requests "add booster")
  const boosterFlames: THREE.Mesh[] = [];
  if (config.hasBooster) {
    const podMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.92, roughness: 0.22 });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      metalness: 0.6,
      roughness: 0.2,
    });
    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameCoreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (const bx of [-0.56, 0.56]) {
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.145, 0.44, 16).rotateX(Math.PI / 2),
        podMat,
      );
      pod.position.set(bx, exhaustY + 0.16, dims.rearZ - 0.08);
      bodyGroup.add(pod);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.132, 0.018, 8, 18),
        ringMat,
      );
      ring.position.set(bx, exhaustY + 0.16, dims.rearZ - 0.30);
      bodyGroup.add(ring);

      const outerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 1.35, 14).rotateX(-Math.PI / 2),
        flameOuterMat,
      );
      outerFlame.position.set(bx, exhaustY + 0.16, dims.rearZ - 0.98);
      outerFlame.visible = false;
      bodyGroup.add(outerFlame);
      boosterFlames.push(outerFlame);

      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.068, 0.88, 12).rotateX(-Math.PI / 2),
        flameCoreMat,
      );
      innerFlame.position.set(bx, exhaustY + 0.16, dims.rearZ - 0.74);
      innerFlame.visible = false;
      bodyGroup.add(innerFlame);
      boosterFlames.push(innerFlame);
    }
  }

  // --- Brand-Signature Taillights ---
  if (config.archetype === 'bmw') {
    for (const side of [-1, 1]) {
      const tHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.08), tailLightMaterial);
      tHoriz.position.set(side * 0.64, dims.taillightY, dims.rearZ);
      bodyGroup.add(tHoriz);
      const tVert = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.08), tailLightMaterial);
      tVert.position.set(side * 0.88, dims.taillightY + 0.04, dims.rearZ);
      bodyGroup.add(tVert);
    }
    const rearBadge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.7, roughness: 0.2 }),
    );
    rearBadge.position.set(0, 0.84, dims.rearZ);
    rearBadge.rotation.x = Math.PI / 2;
    bodyGroup.add(rearBadge);
  } else if (config.archetype === 'muscle') {
    for (const side of [-1, 1]) {
      for (const bOff of [-0.16, 0, 0.16]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.08), tailLightMaterial);
        bar.position.set(side * 0.68 + bOff, dims.taillightY, dims.rearZ);
        bodyGroup.add(bar);
      }
    }
  } else if (config.archetype === 'hypercar' || config.archetype === 'supercar') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth - 0.18, 0.06, 0.09), tailLightMaterial);
    blade.position.set(0, dims.taillightY, dims.rearZ);
    bodyGroup.add(blade);
  } else {
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.11, 0.09), tailLightMaterial);
      tl.position.set(side * (halfW - 0.30), dims.taillightY, dims.rearZ);
      bodyGroup.add(tl);
    }
  }

  // --- Custom Front & Rear License Plates ---
  const plateCanvas = new LicensePlateCanvas(config.plateNumber, shared.maxAniso);
  const plateMat = new THREE.MeshStandardMaterial({
    map: plateCanvas.texture,
    roughness: 0.42,
    metalness: 0.18,
  });
  const plateFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0f1318,
    roughness: 0.55,
    metalness: 0.5,
  });
  const plateW = config.archetype === 'f1' ? 0.46 : 0.62;
  const plateH = config.archetype === 'f1' ? 0.12 : 0.16;
  const mountPlate = (x: number, y: number, z: number, rotY: number) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(plateW + 0.035, plateH + 0.03, 0.018),
      plateFrameMat,
    );
    grp.add(frame);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      plateMat,
    );
    face.position.z = 0.0105;
    grp.add(face);
    bodyGroup.add(grp);
  };

  const rearPlateY =
    config.archetype === 'suv' || config.archetype === 'truck' || config.archetype === 'van'
      ? 0.62
      : config.archetype === 'f1'
        ? 0.46
        : 0.52;
  const frontPlateY =
    config.archetype === 'suv' || config.archetype === 'truck' || config.archetype === 'van'
      ? 0.56
      : config.archetype === 'f1'
        ? 0.28
        : 0.36;
  mountPlate(0, rearPlateY, dims.rearZ - 0.075, Math.PI);
  mountPlate(0, frontPlateY, dims.frontZ + 0.065, 0);

  // --- Spoiler / Wing Variants ---
  const wingGroup = new THREE.Group();
  if (config.spoilerStyle === 'ducktail') {
    const duck = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth * 0.96, 0.10, 0.18), carbonMat);
    duck.position.set(0, dims.trunkY + 0.03, dims.trunkZ);
    duck.rotation.x = -0.38;
    wingGroup.add(duck);
  } else if (config.spoilerStyle === 'street') {
    for (const side of [-0.54, 0.54]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.20, 0.14), carbonMat);
      strut.position.set(side, dims.trunkY + 0.08, dims.trunkZ + 0.06);
      wingGroup.add(strut);
    }
    const blade = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth * 0.96, 0.045, 0.26), paintMaterial);
    blade.position.set(0, dims.trunkY + 0.18, dims.trunkZ + 0.02);
    blade.rotation.x = 0.06;
    wingGroup.add(blade);
  } else if (config.spoilerStyle === 'gt_wing') {
    for (const side of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.20), carbonMat);
      strut.position.set(side, dims.trunkY + 0.16, dims.trunkZ + 0.12);
      strut.rotation.x = -0.22;
      wingGroup.add(strut);
    }
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(dims.bodyDepth + 0.26, 0.05, 0.38), carbonMat);
    wingBlade.position.set(0, dims.trunkY + 0.34, dims.trunkZ + 0.02);
    wingBlade.rotation.x = 0.09;
    wingBlade.castShadow = true;
    wingGroup.add(wingBlade);
    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.20, 0.44), paintMaterial);
      endplate.position.set(side * (halfW + 0.13), dims.trunkY + 0.33, dims.trunkZ + 0.02);
      wingGroup.add(endplate);
      const epStripe = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.03, 0.38), redAccentMat);
      epStripe.position.set(side * (halfW + 0.13), dims.trunkY + 0.26, dims.trunkZ + 0.02);
      wingGroup.add(epStripe);
    }
  }
  wingGroup.visible = config.hasSpoiler && config.spoilerStyle !== 'none';
  bodyGroup.add(wingGroup);

  // --- Full Interior Cockpit (player only) ---
  let steeringWheel: THREE.Group | undefined;
  let dashCanvas: CockpitDashCanvas | undefined;

  if (isPlayer) {
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x16191f,
      roughness: 0.78,
      metalness: 0.08,
    });
    const dashY = config.archetype === 'suv' || config.archetype === 'truck' ? 1.10 : 0.78;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.56), leatherMat);
    dash.position.set(0, dashY, 0.52);
    bodyGroup.add(dash);

    const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 1.2), carbonMat);
    consoleMesh.position.set(0, dashY - 0.20, -0.05);
    bodyGroup.add(consoleMesh);

    dashCanvas = new CockpitDashCanvas(shared.maxAniso);
    const clusterMat = new THREE.MeshBasicMaterial({ map: dashCanvas.texture });
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), clusterMat);
    cluster.position.set(-0.36, dashY + 0.09, 0.24);
    cluster.rotation.x = -0.22;
    cluster.rotation.y = Math.PI;
    bodyGroup.add(cluster);

    steeringWheel = new THREE.Group();
    steeringWheel.position.set(-0.36, dashY + 0.05, 0.04);
    steeringWheel.rotation.x = 0.28;
    steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 10, 28), leatherMat));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), carbonMat);
    hub.rotation.x = Math.PI / 2;
    steeringWheel.add(hub);
    steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.02), rimMaterial));
    const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.05, 0.028), caliperMaterial);
    topMarker.position.y = 0.155;
    steeringWheel.add(topMarker);
    bodyGroup.add(steeringWheel);

    for (const sx of [-0.36, 0.36]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.14), leatherMat);
      seatBack.position.set(sx, dashY - 0.10, -0.58);
      seatBack.rotation.x = -0.22;
      bodyGroup.add(seatBack);
    }
  }

  // Real dynamic headlight beams for dusk/night/tunnel
  let headSpotLeft: THREE.SpotLight | undefined;
  let headSpotRight: THREE.SpotLight | undefined;
  if (isPlayer && !isSoftwareGl) {
    headSpotLeft = new THREE.SpotLight(hlColor, 0, 120, Math.PI / 5.5, 0.58, 1.35);
    headSpotLeft.position.set(-0.68, dims.headlightY, dims.frontZ - 0.05);
    headSpotLeft.target.position.set(-0.8, -0.5, 28);
    bodyGroup.add(headSpotLeft);
    bodyGroup.add(headSpotLeft.target);

    headSpotRight = new THREE.SpotLight(hlColor, 0, 120, Math.PI / 5.5, 0.58, 1.35);
    headSpotRight.position.set(0.68, dims.headlightY, dims.frontZ - 0.05);
    headSpotRight.target.position.set(0.8, -0.5, 28);
    bodyGroup.add(headSpotRight);
    bodyGroup.add(headSpotRight.target);
  }

  // 4 Articulating Wheels scaled by wheelScale
  const ws = config.wheelScale || 1.0;
  const fRad = dims.frontRadius * ws;
  const rRad = dims.rearRadius * ws;
  const wTrackExtra = config.widebody ? 0.06 : 0;
  const wheels: WheelRig[] = [
    buildWheel(fRad, 0.28 * ws, rimMaterial, caliperMaterial, shared.rotorTex, true, dims.wheelX + wTrackExtra, fRad, dims.frontWheelZ),
    buildWheel(fRad, 0.28 * ws, rimMaterial, caliperMaterial, shared.rotorTex, false, -(dims.wheelX + wTrackExtra), fRad, dims.frontWheelZ),
    buildWheel(rRad, 0.33 * ws, rimMaterial, caliperMaterial, shared.rotorTex, true, dims.wheelX + 0.02 + wTrackExtra, rRad, dims.rearWheelZ),
    buildWheel(rRad, 0.33 * ws, rimMaterial, caliperMaterial, shared.rotorTex, false, -(dims.wheelX + 0.02 + wTrackExtra), rRad, dims.rearWheelZ),
  ];
  for (const w of wheels) root.add(w.pivot);

  const applyConfig = (cfg: VehicleConfig) => {
    paintMaterial.color.set(cfg.paintColor);
    if (cfg.finish === 'matte') {
      paintMaterial.metalness = 0.25;
      paintMaterial.roughness = 0.62;
      paintMaterial.clearcoat = 0.08;
      paintMaterial.clearcoatRoughness = 0.55;
      paintMaterial.envMapIntensity = 0.85;
    } else if (cfg.finish === 'chrome') {
      paintMaterial.metalness = 0.98;
      paintMaterial.roughness = 0.06;
      paintMaterial.clearcoat = 1.0;
      paintMaterial.clearcoatRoughness = 0.04;
      paintMaterial.envMapIntensity = 1.55;
    } else {
      paintMaterial.metalness = 0.86;
      paintMaterial.roughness = 0.18;
      paintMaterial.clearcoat = 1.0;
      paintMaterial.clearcoatRoughness = 0.06;
      paintMaterial.envMapIntensity = 1.38;
    }
    paintMaterial.needsUpdate = true;
    rimMaterial.color.set(cfg.rimColor);
    caliperMaterial.color.set(cfg.caliperColor);
    wingGroup.visible = cfg.hasSpoiler && cfg.spoilerStyle !== 'none';
    plateCanvas.setText(cfg.plateNumber);
  };

  const setBraking = (braking: boolean) => {
    tailLightMaterial.emissiveIntensity = braking ? 3.8 : 0.95;
  };

  const setHeadlights = (intensity: number) => {
    headLightMaterial.emissiveIntensity = 1.1 + intensity * 2.8;
    if (headSpotLeft) headSpotLeft.intensity = intensity * 18;
    if (headSpotRight) headSpotRight.intensity = intensity * 18;
  };

  const setDamage = (damage: number) => {
    const d = Math.max(0, Math.min(1, damage / 100));
    hoodMesh.rotation.x = dims.hoodRot - d * 0.24;
    hoodMesh.rotation.z = d * 0.045;
    damageDentGroup.position.y = -d * 0.02;
    const baseRoughness =
      paintMaterial.metalness < 0.4 ? 0.62 : paintMaterial.metalness > 0.95 ? 0.06 : 0.18;
    paintMaterial.roughness = Math.min(0.85, baseRoughness + d * 0.22);
  };

  const setBooster = (active: boolean, time: number) => {
    for (let i = 0; i < boosterFlames.length; i++) {
      const f = boosterFlames[i];
      f.visible = active;
      if (active) {
        const flicker = 0.82 + Math.sin(time * 52 + i * 2.1) * 0.22;
        f.scale.set(1, 1, flicker);
      }
    }
  };

  const dispose = () => {
    dashCanvas?.dispose();
    plateCanvas.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      }
    });
  };

  return {
    root,
    bodyGroup,
    hoodMesh,
    wingGroup,
    wheels,
    paintMaterial,
    rimMaterial,
    caliperMaterial,
    glassMaterial,
    tailLightMaterial,
    headLightMaterial,
    steeringWheel,
    dashCanvas,
    plateCanvas,
    headSpotLeft,
    headSpotRight,
    damageDentGroup,
    baseBodyY,
    applyConfig,
    setBraking,
    setHeadlights,
    setDamage,
    setBooster,
    dispose,
  };
}

/** Lightweight multi-part traffic vehicle builder (sedan, SUV, coupe) */
export function buildTrafficCar(
  color: string,
  style: 'sedan' | 'suv' | 'coupe',
  contactShadowTex: THREE.CanvasTexture,
): THREE.Group {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0e1520,
    metalness: 0.3,
    roughness: 0.12,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa3af, metalness: 0.85, roughness: 0.28 });

  const h = style === 'suv' ? 0.66 : style === 'coupe' ? 0.46 : 0.52;
  const cabH = style === 'suv' ? 0.62 : style === 'coupe' ? 0.38 : 0.46;
  const cabLen = style === 'suv' ? 2.8 : style === 'coupe' ? 1.85 : 2.35;
  const len = style === 'suv' ? 4.65 : style === 'coupe' ? 4.35 : 4.55;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, len + 0.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.75 }),
  );
  shadow.position.y = 0.03;
  g.add(shadow);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.92, h, len), bodyMat);
  lower.position.y = 0.34 + h / 2;
  lower.castShadow = true;
  g.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, cabH, cabLen), glassMat);
  cabin.position.set(0, 0.34 + h + cabH / 2 - 0.05, style === 'suv' ? -0.18 : -0.12);
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.07, cabLen - 0.25), bodyMat);
  roof.position.set(0, 0.34 + h + cabH - 0.05, style === 'suv' ? -0.18 : -0.12);
  g.add(roof);

  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xef233c });
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.06), hlMat);
    hl.position.set(sx, 0.56, len / 2 + 0.01);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.06), tlMat);
    tl.position.set(sx, 0.62, -len / 2 - 0.01);
    g.add(tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14).rotateZ(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 12).rotateZ(Math.PI / 2);
  const zOff = len * 0.31;
  for (const [wx, wz] of [
    [0.9, zOff],
    [-0.9, zOff],
    [0.9, -zOff],
    [-0.9, -zOff],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.34, wz);
    g.add(w);
    const c = new THREE.Mesh(capGeo, rimMat);
    c.position.set(wx, 0.34, wz);
    g.add(c);
  }

  return g;
}
