import * as THREE from 'three';
import type { CarArchetype, PaintFinish, VehicleConfig } from './types';
import type { VehicleRig, WheelRig } from './vehicleBuilder';
import { LicensePlateCanvas } from './textures';

export const SPECIAL_ARCHETYPES: ReadonlySet<CarArchetype> = new Set<CarArchetype>([
  'bike',
  'cycle',
  'helicopter',
  'plane',
  'jet',
  'train',
  'bus',
  'autorickshaw',
  'tractor',
  'tank',
  'boat',
  'quad',
]);

interface SpecialSharedMaterials {
  carbonTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  rotorTex: THREE.CanvasTexture;
  maxAniso: number;
}

function makePaintMat(color: string, finish: PaintFinish): THREE.MeshPhysicalMaterial {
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
    metalness: 0.82,
    roughness: 0.2,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.32,
  });
}

function addWheel(
  parent: THREE.Object3D,
  radius: number,
  width: number,
  rimMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  thinSpokes = false,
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

  if (thinSpokes) {
    // True open bicycle/motorcycle torus tire!
    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.88, width * 0.5, 10, 28).rotateY(Math.PI / 2),
      tireMat,
    );
    tire.castShadow = true;
    spin.add(tire);
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.78, Math.max(0.015, width * 0.22), 8, 24).rotateY(Math.PI / 2),
      rimMat,
    );
    spin.add(rimRing);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, radius * 1.54, 0.012),
        rimMat,
      );
      spoke.rotation.x = a;
      spin.add(spoke);
    }
  } else {
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2),
      tireMat,
    );
    tire.castShadow = true;
    spin.add(tire);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width * 1.02, 18).rotateZ(Math.PI / 2),
      rimMat,
    );
    spin.add(hub);
  }

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.08), caliperMat);
  caliper.visible = false;
  pivot.add(caliper);

  parent.add(pivot);
  return { pivot, spin, caliper, baseY: y };
}

function addBoosterPods(
  bodyGroup: THREE.Group,
  rearZ: number,
  y: number,
  spreadX: number,
): THREE.Mesh[] {
  const flames: THREE.Mesh[] = [];
  const podMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.92, roughness: 0.22 });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    metalness: 0.6,
    roughness: 0.2,
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const positions = spreadX === 0 ? [0] : [-spreadX, spreadX];
  for (const bx of positions) {
    const pod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.145, 0.44, 16).rotateX(Math.PI / 2),
      podMat,
    );
    pod.position.set(bx, y, rearZ);
    bodyGroup.add(pod);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.018, 8, 18), ringMat);
    ring.position.set(bx, y, rearZ - 0.22);
    bodyGroup.add(ring);

    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 1.5, 14).rotateX(-Math.PI / 2),
      outerMat,
    );
    outer.position.set(bx, y, rearZ - 0.95);
    outer.visible = false;
    bodyGroup.add(outer);
    flames.push(outer);

    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.98, 12).rotateX(-Math.PI / 2),
      coreMat,
    );
    core.position.set(bx, y, rearZ - 0.68);
    core.visible = false;
    bodyGroup.add(core);
    flames.push(core);
  }
  return flames;
}

export function buildSpecialVehicle(
  config: VehicleConfig,
  shared: SpecialSharedMaterials,
  isPlayer: boolean,
  isSoftwareGl: boolean,
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const baseBodyY = config.rideHeightOffset;
  bodyGroup.position.y = baseBodyY;
  root.add(bodyGroup);

  const damageDentGroup = new THREE.Group();
  bodyGroup.add(damageDentGroup);

  const paintMaterial = makePaintMat(config.paintColor, config.finish);
  const rimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.rimColor),
    metalness: 0.88,
    roughness: 0.22,
  });
  const caliperMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.caliperColor),
    metalness: 0.45,
    roughness: 0.3,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    roughness: 0.72,
    metalness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.95,
    roughness: 0.14,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: shared.carbonTex,
    roughness: 0.36,
    metalness: 0.42,
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x07111e,
    metalness: 0.2,
    roughness: 0.06,
    transparent: true,
    opacity: Math.min(0.84, Math.max(0.45, config.tintLevel * 0.75)),
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const hlCol = new THREE.Color(config.headlightColor || '#eaf4ff');
  const headLightMaterial = new THREE.MeshStandardMaterial({
    color: hlCol,
    emissive: hlCol,
    emissiveIntensity: 1.9,
    roughness: 0.08,
  });
  const tailLightMaterial = new THREE.MeshStandardMaterial({
    color: 0x5c0a12,
    emissive: 0xef1f2f,
    emissiveIntensity: 1.25,
    roughness: 0.16,
  });
  const yellowAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe8b915,
    metalness: 0.35,
    roughness: 0.35,
  });
  const greenAutoMat = new THREE.MeshStandardMaterial({
    color: 0x0d5742,
    metalness: 0.35,
    roughness: 0.32,
  });

  const wheels: WheelRig[] = [];
  const animatedRotors: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }> = [];
  let boosterFlames: THREE.Mesh[] = [];
  let shadowW = 2.6;
  let shadowL = 4.8;
  let boosterRearZ = -2.0;
  let boosterY = 0.55;
  let boosterSpreadX = 0.45;
  let headZ = 2.0;
  let headY = 0.7;

  switch (config.archetype) {
    case 'bike': {
      shadowW = 1.1;
      shadowL = 2.6;
      boosterRearZ = -1.15;
      boosterY = 0.65;
      boosterSpreadX = 0.22;
      headZ = 1.08;
      headY = 0.92;

      // Two large motorcycle wheels
      wheels.push(addWheel(root, 0.35, 0.16, rimMaterial, caliperMaterial, 0, 0.35, 0.86, true));
      wheels.push(addWheel(root, 0.36, 0.21, rimMaterial, caliperMaterial, 0, 0.36, -0.84, true));

      // Frame & swingarm
      const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.64), darkMat);
      engine.position.set(0, 0.48, -0.05);
      engine.castShadow = true;
      damageDentGroup.add(engine);

      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.68), paintMaterial);
      tank.position.set(0, 0.84, 0.22);
      tank.rotation.x = 0.14;
      tank.castShadow = true;
      damageDentGroup.add(tank);

      const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.52), paintMaterial);
      fairing.position.set(0, 0.86, 0.72);
      fairing.rotation.x = 0.36;
      fairing.castShadow = true;
      damageDentGroup.add(fairing);

      const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.24), glassMaterial);
      windscreen.position.set(0, 1.12, 0.68);
      windscreen.rotation.x = -0.58;
      bodyGroup.add(windscreen);

      // Rider seat & sharp tail section
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.56), darkMat);
      seat.position.set(0, 0.78, -0.28);
      bodyGroup.add(seat);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.62), paintMaterial);
      tail.position.set(0, 0.88, -0.78);
      tail.rotation.x = -0.22;
      bodyGroup.add(tail);

      // Front fork tubes + handlebars
      for (const side of [-0.14, 0.14]) {
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 10), chromeMat);
        fork.position.set(side, 0.66, 0.74);
        fork.rotation.x = 0.38;
        bodyGroup.add(fork);
      }
      const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 10).rotateZ(Math.PI / 2), darkMat);
      handleBar.position.set(0, 1.04, 0.52);
      bodyGroup.add(handleBar);

      // Twin exhaust pipes
      for (const side of [-0.21, 0.21]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.78, 10).rotateX(Math.PI / 2), chromeMat);
        pipe.position.set(side, 0.44, -0.66);
        bodyGroup.add(pipe);
      }

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), headLightMaterial);
      hl.position.set(0, 0.90, 0.98);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 0.06), tailLightMaterial);
      tl.position.set(0, 0.94, -1.08);
      bodyGroup.add(tl);
      break;
    }

    case 'cycle': {
      shadowW = 0.7;
      shadowL = 2.0;
      boosterRearZ = -0.95;
      boosterY = 0.55;
      boosterSpreadX = 0;
      headZ = 0.92;
      headY = 0.85;

      // Two skinny spoked bicycle wheels
      wheels.push(addWheel(root, 0.34, 0.06, rimMaterial, caliperMaterial, 0, 0.34, 0.66, true));
      wheels.push(addWheel(root, 0.34, 0.06, rimMaterial, caliperMaterial, 0, 0.34, -0.66, true));

      // Classic diamond tubular frame
      const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 10).rotateX(Math.PI / 2), paintMaterial);
      topTube.position.set(0, 0.82, 0.10);
      damageDentGroup.add(topTube);

      const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 10), paintMaterial);
      downTube.position.set(0, 0.56, 0.18);
      downTube.rotation.x = 0.82;
      damageDentGroup.add(downTube);

      const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 10), paintMaterial);
      seatTube.position.set(0, 0.64, -0.22);
      seatTube.rotation.x = -0.22;
      damageDentGroup.add(seatTube);

      const forkTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 10), paintMaterial);
      forkTube.position.set(0, 0.68, 0.56);
      forkTube.rotation.x = -0.28;
      bodyGroup.add(forkTube);

      // Rear stays
      for (const side of [-0.05, 0.05]) {
        const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.58, 8).rotateX(Math.PI / 2), paintMaterial);
        stay.position.set(side, 0.38, -0.40);
        bodyGroup.add(stay);
      }

      // Saddle & handlebars
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.28), darkMat);
      saddle.position.set(0, 0.99, -0.30);
      bodyGroup.add(saddle);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 10).rotateZ(Math.PI / 2), chromeMat);
      handle.position.set(0, 1.04, 0.46);
      bodyGroup.add(handle);

      const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16).rotateZ(Math.PI / 2), chromeMat);
      crank.position.set(0.05, 0.34, -0.10);
      bodyGroup.add(crank);

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.08), headLightMaterial);
      hl.position.set(0, 0.96, 0.56);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.05), tailLightMaterial);
      tl.position.set(0, 0.92, -0.42);
      bodyGroup.add(tl);
      break;
    }

    case 'helicopter': {
      shadowW = 4.4;
      shadowL = 6.8;
      boosterRearZ = -1.6;
      boosterY = 1.4;
      boosterSpreadX = 0.72;
      headZ = 2.1;
      headY = 1.0;

      // Landing skids
      for (const side of [-1.05, 1.05]) {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.8, 12).rotateX(Math.PI / 2), darkMat);
        skid.position.set(side, 0.12, 0.1);
        bodyGroup.add(skid);
        for (const sz of [-0.95, 0.85]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), darkMat);
          strut.position.set(side * 0.85, 0.48, sz);
          strut.rotation.z = side > 0 ? 0.34 : -0.34;
          bodyGroup.add(strut);
        }
      }

      // Main fuselage cabin + bubble cockpit canopy
      const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.46, 3.4), paintMaterial);
      fuselage.position.set(0, 1.42, 0.25);
      fuselage.castShadow = true;
      damageDentGroup.add(fuselage);

      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 20, 14).scale(0.94, 0.74, 1.15),
        glassMaterial,
      );
      canopy.position.set(0, 1.46, 1.55);
      bodyGroup.add(canopy);

      // Tail boom + stabilizer + vertical fin
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 4.2, 12).rotateX(Math.PI / 2), paintMaterial);
      boom.position.set(0, 1.52, -3.25);
      bodyGroup.add(boom);

      const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.68), paintMaterial);
      vFin.position.set(0, 2.02, -5.05);
      vFin.rotation.x = -0.22;
      bodyGroup.add(vFin);

      const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.38), paintMaterial);
      hStab.position.set(0, 1.56, -4.45);
      bodyGroup.add(hStab);

      // GIANT SPINNING MAIN ROTOR
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.65, 12), darkMat);
      mast.position.set(0, 2.42, 0.18);
      bodyGroup.add(mast);

      const mainRotor = new THREE.Group();
      mainRotor.position.set(0, 2.74, 0.18);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 4.2), carbonMat);
        blade.rotation.y = (i / 4) * Math.PI * 2;
        blade.position.set(Math.sin(blade.rotation.y) * 2.1, 0, Math.cos(blade.rotation.y) * 2.1);
        mainRotor.add(blade);
      }
      bodyGroup.add(mainRotor);
      animatedRotors.push({ obj: mainRotor, axis: 'y', speed: 18 });

      // SPINNING TAIL ROTOR
      const tailRotor = new THREE.Group();
      tailRotor.position.set(0.24, 2.05, -5.12);
      for (let i = 0; i < 2; i++) {
        const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.45, 0.14), yellowAccentMat);
        tBlade.rotation.x = i * (Math.PI / 2);
        tailRotor.add(tBlade);
      }
      bodyGroup.add(tailRotor);
      animatedRotors.push({ obj: tailRotor, axis: 'x', speed: 28 });

      const navLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.14), headLightMaterial);
      navLight.position.set(0, 0.92, 2.15);
      bodyGroup.add(navLight);
      const rearBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), tailLightMaterial);
      rearBeacon.position.set(0, 2.66, -5.12);
      bodyGroup.add(rearBeacon);
      break;
    }

    case 'plane': {
      shadowW = 8.4;
      shadowL = 6.8;
      boosterRearZ = -3.4;
      boosterY = 1.05;
      boosterSpreadX = 1.65;
      headZ = 3.2;
      headY = 1.1;

      // Landing gear wheels
      wheels.push(addWheel(root, 0.24, 0.14, rimMaterial, caliperMaterial, 0, 0.24, 1.85));
      wheels.push(addWheel(root, 0.26, 0.16, rimMaterial, caliperMaterial, -1.1, 0.26, -0.35));
      wheels.push(addWheel(root, 0.26, 0.16, rimMaterial, caliperMaterial, 1.1, 0.26, -0.35));

      // Streamlined aircraft fuselage
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.72, 5.8, 18).rotateX(Math.PI / 2),
        paintMaterial,
      );
      fuse.position.set(0, 1.15, 0.0);
      fuse.castShadow = true;
      damageDentGroup.add(fuse);

      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.72, 1.4, 18).rotateX(Math.PI / 2),
        paintMaterial,
      );
      nose.position.set(0, 1.15, 3.6);
      bodyGroup.add(nose);

      const tailCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.58, 1.6, 18).rotateX(-Math.PI / 2),
        paintMaterial,
      );
      tailCone.position.set(0, 1.18, -3.7);
      bodyGroup.add(tailCone);

      const cockpit = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 16, 12).scale(0.95, 0.7, 1.45),
        glassMaterial,
      );
      cockpit.position.set(0, 1.62, 1.15);
      bodyGroup.add(cockpit);

      // Swept main wings + underwing turbine engines
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.55), paintMaterial);
        wing.position.set(side * 2.4, 1.05, 0.05);
        wing.rotation.y = side * -0.18;
        wing.castShadow = true;
        bodyGroup.add(wing);

        const eng = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.30, 1.15, 16).rotateX(Math.PI / 2),
          darkMat,
        );
        eng.position.set(side * 1.9, 0.72, 0.25);
        bodyGroup.add(eng);

        const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.72), paintMaterial);
        hStab.position.set(side * 0.95, 1.24, -3.25);
        hStab.rotation.y = side * -0.18;
        bodyGroup.add(hStab);
      }

      // Tall vertical tail fin
      const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 1.15), paintMaterial);
      vTail.position.set(0, 2.02, -3.25);
      vTail.rotation.x = -0.28;
      bodyGroup.add(vTail);

      // Spinning front nose propeller!
      const prop = new THREE.Group();
      prop.position.set(0, 1.15, 4.32);
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.95, 0.05), darkMat);
        blade.rotation.z = (i / 3) * Math.PI * 2;
        prop.add(blade);
      }
      bodyGroup.add(prop);
      animatedRotors.push({ obj: prop, axis: 'z', speed: 24 });

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.14), headLightMaterial);
      hl.position.set(0, 0.78, 2.65);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), tailLightMaterial);
      tl.position.set(0, 2.75, -3.45);
      bodyGroup.add(tl);
      break;
    }

    case 'train': {
      shadowW = 3.2;
      shadowL = 16.5;
      boosterRearZ = -10.8;
      boosterY = 1.15;
      boosterSpreadX = 0.75;
      headZ = 5.4;
      headY = 1.2;

      // Multi-car articulated Express Train (Aerodynamic Locomotive + 2 Passenger Coaches!)
      const loco = new THREE.Mesh(new THREE.BoxGeometry(2.58, 2.75, 7.6), paintMaterial);
      loco.position.set(0, 1.85, 1.3);
      loco.castShadow = true;
      damageDentGroup.add(loco);

      const locoNose = new THREE.Mesh(
        new THREE.ConeGeometry(1.52, 2.2, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2),
        paintMaterial,
      );
      locoNose.position.set(0, 1.38, 6.1);
      bodyGroup.add(locoNose);

      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.78, 0.2), glassMaterial);
      cabGlass.position.set(0, 2.42, 5.14);
      bodyGroup.add(cabGlass);

      // Pantograph on locomotive roof
      const panto = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 0.8), chromeMat);
      panto.position.set(0, 3.45, 0.8);
      bodyGroup.add(panto);

      // Side glowing passenger windows + 2 coupled coaches behind!
      for (const cz of [1.3, -6.9]) {
        if (cz < 0) {
          const coach = new THREE.Mesh(new THREE.BoxGeometry(2.54, 2.68, 7.4), paintMaterial);
          coach.position.set(0, 1.82, cz);
          coach.castShadow = true;
          bodyGroup.add(coach);

          const coupler = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 1.2), darkMat);
          coupler.position.set(0, 1.12, cz + 4.2);
          bodyGroup.add(coupler);
        }
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.28, 7.3), yellowAccentMat);
        stripe.position.set(0, 1.18, cz);
        bodyGroup.add(stripe);

        for (let wz = -2.4; wz <= 2.4; wz += 1.2) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.78, 0.84), glassMaterial);
          win.position.set(0, 2.28, cz + wz);
          bodyGroup.add(win);
        }
      }

      // Steel rail bogie wheels
      for (const bz of [3.4, -0.4, -4.6, -9.2]) {
        wheels.push(addWheel(root, 0.42, 0.24, chromeMat, caliperMaterial, 1.05, 0.42, bz));
        wheels.push(addWheel(root, 0.42, 0.24, chromeMat, caliperMaterial, -1.05, 0.42, bz));
      }

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.14), headLightMaterial);
      hl.position.set(0, 1.48, 6.28);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.14), tailLightMaterial);
      tl.position.set(0, 1.38, -10.65);
      bodyGroup.add(tl);
      break;
    }

    case 'bus': {
      shadowW = 3.2;
      shadowL = 10.6;
      boosterRearZ = -4.95;
      boosterY = 0.85;
      boosterSpreadX = 0.72;
      headZ = 4.9;
      headY = 0.85;

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.48, 2.72, 9.6), paintMaterial);
      body.position.set(0, 1.88, 0);
      body.castShadow = true;
      damageDentGroup.add(body);

      // Roof AC pods
      for (const az of [-2.4, 1.2]) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 1.8), darkMat);
        ac.position.set(0, 3.36, az);
        bodyGroup.add(ac);
      }
      // Huge panoramic windshield & side windows
      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.32, 1.32, 0.14), glassMaterial);
      frontGlass.position.set(0, 2.18, 4.78);
      bodyGroup.add(frontGlass);
      const destBoard = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.14), yellowAccentMat);
      destBoard.position.set(0, 3.02, 4.78);
      bodyGroup.add(destBoard);

      for (let wz = -3.8; wz <= 3.4; wz += 1.45) {
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.54, 1.05, 1.15), glassMaterial);
        sideWin.position.set(0, 2.30, wz);
        bodyGroup.add(sideWin);
      }

      wheels.push(addWheel(root, 0.50, 0.34, rimMaterial, caliperMaterial, 1.22, 0.50, 2.8));
      wheels.push(addWheel(root, 0.50, 0.34, rimMaterial, caliperMaterial, -1.22, 0.50, 2.8));
      wheels.push(addWheel(root, 0.50, 0.34, rimMaterial, caliperMaterial, 1.22, 0.50, -2.6));
      wheels.push(addWheel(root, 0.50, 0.34, rimMaterial, caliperMaterial, -1.22, 0.50, -2.6));

      for (const sx of [-0.88, 0.88]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.20, 0.12), headLightMaterial);
        hl.position.set(sx, 0.92, 4.80);
        bodyGroup.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.54, 0.12), tailLightMaterial);
        tl.position.set(sx, 1.12, -4.80);
        bodyGroup.add(tl);
      }
      break;
    }

    case 'autorickshaw': {
      shadowW = 1.9;
      shadowL = 2.9;
      boosterRearZ = -1.35;
      boosterY = 0.52;
      boosterSpreadX = 0.45;
      headZ = 1.38;
      headY = 0.72;

      // Iconic 3-wheel Kerala Auto Rickshaw!
      wheels.push(addWheel(root, 0.26, 0.14, rimMaterial, caliperMaterial, 0, 0.26, 1.05));
      wheels.push(addWheel(root, 0.26, 0.16, rimMaterial, caliperMaterial, 0.68, 0.26, -0.82));
      wheels.push(addWheel(root, 0.26, 0.16, rimMaterial, caliperMaterial, -0.68, 0.26, -0.82));

      // Lower green/painted base body + rounded front cowl
      const baseTub = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.68, 2.15), config.paintColor === '#e8b915' ? greenAutoMat : paintMaterial);
      baseTub.position.set(0, 0.62, -0.15);
      baseTub.castShadow = true;
      damageDentGroup.add(baseTub);

      const frontCowl = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.78, 0.64), config.paintColor === '#e8b915' ? yellowAccentMat : paintMaterial);
      frontCowl.position.set(0, 0.72, 0.98);
      bodyGroup.add(frontCowl);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.58, 0.08), glassMaterial);
      windshield.position.set(0, 1.38, 0.92);
      windshield.rotation.x = -0.18;
      bodyGroup.add(windshield);

      // Black soft-top canopy roof + pillars
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 2.02), darkMat);
      roof.position.set(0, 1.76, -0.16);
      roof.castShadow = true;
      bodyGroup.add(roof);

      for (const side of [-0.62, 0.62]) {
        for (const pz of [0.76, -1.08]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.06), yellowAccentMat);
          pillar.position.set(side, 1.34, pz);
          bodyGroup.add(pillar);
        }
      }

      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 16).rotateX(Math.PI / 2), headLightMaterial);
      hl.position.set(0, 0.74, 1.32);
      bodyGroup.add(hl);
      for (const sx of [-0.52, 0.52]) {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), tailLightMaterial);
        tl.position.set(sx, 0.68, -1.24);
        bodyGroup.add(tl);
      }
      break;
    }

    case 'tractor': {
      shadowW = 3.0;
      shadowL = 4.6;
      boosterRearZ = -2.0;
      boosterY = 1.0;
      boosterSpreadX = 0.62;
      headZ = 2.05;
      headY = 1.2;

      // Iconic Tractor: smaller front wheels, MASSIVE oversized rear lug tires!
      wheels.push(addWheel(root, 0.44, 0.28, rimMaterial, caliperMaterial, 0.94, 0.44, 1.48));
      wheels.push(addWheel(root, 0.44, 0.28, rimMaterial, caliperMaterial, -0.94, 0.44, 1.48));
      wheels.push(addWheel(root, 0.86, 0.54, rimMaterial, caliperMaterial, 1.08, 0.86, -1.02));
      wheels.push(addWheel(root, 0.86, 0.54, rimMaterial, caliperMaterial, -1.08, 0.86, -1.02));

      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.98, 2.38), paintMaterial);
      hood.position.set(0, 1.30, 0.82);
      hood.castShadow = true;
      damageDentGroup.add(hood);

      // Tall vertical exhaust stack
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.48, 12), darkMat);
      stack.position.set(0.42, 2.28, 1.32);
      bodyGroup.add(stack);

      // Tall glass operator cab
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.38, 1.56), glassMaterial);
      cab.position.set(0, 2.18, -0.95);
      bodyGroup.add(cab);
      const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.72), paintMaterial);
      cabRoof.position.set(0, 2.92, -0.95);
      bodyGroup.add(cabRoof);

      for (const sx of [-0.46, 0.46]) {
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 14).rotateX(Math.PI / 2), headLightMaterial);
        hl.position.set(sx, 1.32, 2.02);
        bodyGroup.add(hl);
      }
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.10), tailLightMaterial);
      tl.position.set(0, 1.52, -1.80);
      bodyGroup.add(tl);
      break;
    }

    case 'tank': {
      shadowW = 3.8;
      shadowL = 6.8;
      boosterRearZ = -3.15;
      boosterY = 0.88;
      boosterSpreadX = 0.9;
      headZ = 3.0;
      headY = 0.9;

      // Dual armored track housings
      for (const side of [-1.26, 1.26]) {
        const track = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.86, 5.8), darkMat);
        track.position.set(side, 0.43, 0);
        track.castShadow = true;
        bodyGroup.add(track);
        for (let rz = -2.2; rz <= 2.2; rz += 1.1) {
          wheels.push(addWheel(root, 0.34, 0.72, darkMat, caliperMaterial, side, 0.34, rz));
        }
      }

      // Armored sloped hull
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.76, 5.9), paintMaterial);
      hull.position.set(0, 0.98, 0);
      hull.castShadow = true;
      damageDentGroup.add(hull);

      // Rotating heavy turret + long cannon barrel!
      const turret = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.74, 2.38), paintMaterial);
      turret.position.set(0, 1.72, -0.15);
      turret.castShadow = true;
      bodyGroup.add(turret);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 3.85, 16).rotateX(Math.PI / 2),
        darkMat,
      );
      barrel.position.set(0, 1.74, 2.82);
      barrel.castShadow = true;
      bodyGroup.add(barrel);

      for (const sx of [-0.92, 0.92]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.10), headLightMaterial);
        hl.position.set(sx, 1.10, 2.98);
        bodyGroup.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.10), tailLightMaterial);
        tl.position.set(sx, 1.10, -2.98);
        bodyGroup.add(tl);
      }
      break;
    }

    case 'boat': {
      shadowW = 3.0;
      shadowL = 6.6;
      boosterRearZ = -3.1;
      boosterY = 0.68;
      boosterSpreadX = 0.68;
      headZ = 3.2;
      headY = 0.9;

      // Sculpted V-hull speedboat + sharp bow cone!
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.78, 4.8), paintMaterial);
      hull.position.set(0, 0.56, -0.35);
      hull.castShadow = true;
      damageDentGroup.add(hull);

      const bow = new THREE.Mesh(
        new THREE.ConeGeometry(1.42, 2.4, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2),
        paintMaterial,
      );
      bow.position.set(0, 0.58, 3.2);
      bow.scale.set(1.18, 0.55, 1.0);
      bow.castShadow = true;
      bodyGroup.add(bow);

      const deckStripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 4.2), rimMaterial);
      deckStripe.position.set(0, 0.98, 0.8);
      bodyGroup.add(deckStripe);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 0.95), glassMaterial);
      windshield.position.set(0, 1.18, 0.25);
      windshield.rotation.x = -0.36;
      bodyGroup.add(windshield);

      // Dual outboard motors on stern
      for (const sx of [-0.52, 0.52]) {
        const motor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.78, 0.42), darkMat);
        motor.position.set(sx, 0.68, -2.92);
        bodyGroup.add(motor);
      }

      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), headLightMaterial);
      hl.position.set(0, 0.92, 3.9);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.10), tailLightMaterial);
      tl.position.set(0, 0.78, -2.76);
      bodyGroup.add(tl);
      break;
    }

    case 'jet': {
      shadowW = 8.4;
      shadowL = 10.6;
      boosterRearZ = -4.65;
      boosterY = 1.48;
      boosterSpreadX = 0.54;
      headZ = 4.6;
      headY = 1.25;

      // Tricycle landing gear wheels (compact stealth struts)
      wheels.push(addWheel(root, 0.24, 0.16, rimMaterial, caliperMaterial, 0, 0.24, 2.75));
      wheels.push(addWheel(root, 0.30, 0.20, rimMaterial, caliperMaterial, 1.38, 0.30, -1.25));
      wheels.push(addWheel(root, 0.30, 0.20, rimMaterial, caliperMaterial, -1.38, 0.30, -1.25));

      const gearStrutMat = new THREE.MeshStandardMaterial({
        color: 0x374151,
        metalness: 0.85,
        roughness: 0.3,
      });
      for (const [gx, gz, gh] of [
        [0, 2.75, 0.92],
        [1.38, -1.25, 1.0],
        [-1.38, -1.25, 1.0],
      ]) {
        const strut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.045, gh, 10),
          gearStrutMat,
        );
        strut.position.set(gx, 0.24 + gh / 2, gz);
        bodyGroup.add(strut);
      }

      // Main chiseled supersonic fuselage
      const fuselage = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.86, 6.2, 16).rotateX(Math.PI / 2),
        paintMaterial,
      );
      fuselage.scale.set(1.42, 0.72, 1.0);
      fuselage.position.set(0, 1.48, -0.5);
      fuselage.castShadow = true;
      damageDentGroup.add(fuselage);

      // Sleek tapered forward nose + sharp radome cone
      const forwardBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.72, 2.6, 16).rotateX(Math.PI / 2),
        paintMaterial,
      );
      forwardBody.scale.set(1.18, 0.72, 1.0);
      forwardBody.position.set(0, 1.42, 3.35);
      forwardBody.castShadow = true;
      damageDentGroup.add(forwardBody);

      const noseCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.38, 2.05, 18).rotateX(Math.PI / 2),
        darkMat,
      );
      noseCone.scale.set(1.0, 0.76, 1.0);
      noseCone.position.set(0, 1.38, 5.45);
      noseCone.castShadow = true;
      damageDentGroup.add(noseCone);

      // Tinted golden/smoked fighter bubble canopy
      const canopyMat = new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.9,
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      });
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(0.56, 20, 14),
        canopyMat,
      );
      canopy.scale.set(0.86, 0.78, 2.95);
      canopy.position.set(0, 1.88, 2.25);
      canopy.castShadow = true;
      bodyGroup.add(canopy);

      // Angular stealth side air intakes
      const intakeCavityMat = new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.9 });
      for (const side of [-1, 1]) {
        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 3.2), paintMaterial);
        intake.position.set(side * 1.06, 1.36, 0.65);
        intake.rotation.z = side * -0.18;
        intake.castShadow = true;
        bodyGroup.add(intake);

        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.14), intakeCavityMat);
        hole.position.set(side * 1.06, 1.36, 2.22);
        hole.rotation.z = side * -0.18;
        bodyGroup.add(hole);
      }

      // Swept Delta Main Wings
      const buildSweptWing = (side: number) => {
        const shape = new THREE.Shape();
        shape.moveTo(0, 1.45);
        shape.lineTo(side * 4.45, -1.75);
        shape.lineTo(side * 4.45, -2.55);
        shape.lineTo(0, -2.1);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
        geo.rotateX(Math.PI / 2);
        const wing = new THREE.Mesh(geo, paintMaterial);
        wing.position.set(side * 0.75, 1.46, 0.1);
        wing.castShadow = true;
        bodyGroup.add(wing);

        // Wingtip missile rail + sleek air-to-air missile
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.75), darkMat);
        rail.position.set(side * 5.2, 1.41, -2.0);
        bodyGroup.add(rail);
        const missile = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.065, 2.05, 10).rotateX(Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.3 }),
        );
        missile.position.set(side * 5.2, 1.34, -1.85);
        bodyGroup.add(missile);
        const mTip = new THREE.Mesh(
          new THREE.ConeGeometry(0.065, 0.28, 10).rotateX(Math.PI / 2),
          tailLightMaterial,
        );
        mTip.position.set(side * 5.2, 1.34, -0.72);
        bodyGroup.add(mTip);

        // Navigation lights (Red left, Green right)
        const navCol = side < 0 ? 0xef4444 : 0x22c55e;
        const nav = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 8, 8),
          new THREE.MeshBasicMaterial({ color: navCol }),
        );
        nav.position.set(side * 5.22, 1.44, -1.95);
        bodyGroup.add(nav);

        // Forward supersonic canard
        const canardShape = new THREE.Shape();
        canardShape.moveTo(0, 0.65);
        canardShape.lineTo(side * 1.45, -0.25);
        canardShape.lineTo(side * 1.45, -0.72);
        canardShape.lineTo(0, -0.55);
        canardShape.closePath();
        const cGeo = new THREE.ExtrudeGeometry(canardShape, { depth: 0.07, bevelEnabled: false });
        cGeo.rotateX(Math.PI / 2);
        const canard = new THREE.Mesh(cGeo, paintMaterial);
        canard.position.set(side * 0.68, 1.46, 2.75);
        canard.rotation.z = side * 0.05;
        bodyGroup.add(canard);

        // Swept horizontal rear stabilator
        const stabShape = new THREE.Shape();
        stabShape.moveTo(0, 0.55);
        stabShape.lineTo(side * 2.2, -0.85);
        stabShape.lineTo(side * 2.2, -1.45);
        stabShape.lineTo(0, -1.15);
        stabShape.closePath();
        const sGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.08, bevelEnabled: false });
        sGeo.rotateX(Math.PI / 2);
        const stab = new THREE.Mesh(sGeo, paintMaterial);
        stab.position.set(side * 0.85, 1.42, -3.2);
        bodyGroup.add(stab);

        // Twin canted vertical tail fins (classic stealth fighter look!)
        const finShape = new THREE.Shape();
        finShape.moveTo(0, 0);
        finShape.lineTo(-1.85, 0);
        finShape.lineTo(-2.35, 1.95);
        finShape.lineTo(-1.45, 1.95);
        finShape.closePath();
        const fGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.09, bevelEnabled: false });
        fGeo.rotateY(Math.PI / 2);
        const fin = new THREE.Mesh(fGeo, paintMaterial);
        fin.position.set(side * 0.92, 1.62, -2.55);
        fin.rotation.z = side * -0.34; // canted outward!
        fin.castShadow = true;
        bodyGroup.add(fin);
      };
      buildSweptWing(1);
      buildSweptWing(-1);

      // Twin afterburner exhaust nozzles + glowing plasma core rings
      const nozzleMat = new THREE.MeshStandardMaterial({
        color: 0x1e2430,
        metalness: 0.96,
        roughness: 0.22,
      });
      const burnerCoreMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
      });
      const burnerRingMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
      });
      for (const sx of [-0.54, 0.54]) {
        const nozzle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.34, 1.25, 16).rotateX(Math.PI / 2),
          nozzleMat,
        );
        nozzle.position.set(sx, 1.46, -4.02);
        bodyGroup.add(nozzle);

        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.24, 0.16, 14).rotateX(Math.PI / 2),
          burnerCoreMat,
        );
        core.position.set(sx, 1.46, -4.60);
        bodyGroup.add(core);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.035, 8, 18),
          burnerRingMat,
        );
        ring.position.set(sx, 1.46, -4.63);
        bodyGroup.add(ring);
      }

      // Subtle landing light under nose
      const noseLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 10),
        headLightMaterial,
      );
      noseLight.position.set(0, 1.05, 3.85);
      bodyGroup.add(noseLight);
      break;
    }

    case 'quad':
    default: {
      shadowW = 2.6;
      shadowL = 3.4;
      boosterRearZ = -1.65;
      boosterY = 0.72;
      boosterSpreadX = 0.45;
      headZ = 1.65;
      headY = 0.95;

      // Rugged ATV / Dune Buggy with 4 massive knobby wheels & open roll cage!
      wheels.push(addWheel(root, 0.46, 0.36, rimMaterial, caliperMaterial, 1.02, 0.46, 1.08));
      wheels.push(addWheel(root, 0.46, 0.36, rimMaterial, caliperMaterial, -1.02, 0.46, 1.08));
      wheels.push(addWheel(root, 0.48, 0.40, rimMaterial, caliperMaterial, 1.06, 0.48, -1.05));
      wheels.push(addWheel(root, 0.48, 0.40, rimMaterial, caliperMaterial, -1.06, 0.48, -1.05));

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 2.75), paintMaterial);
      chassis.position.set(0, 0.76, 0);
      chassis.castShadow = true;
      damageDentGroup.add(chassis);

      // Tubular open roll cage
      for (const sx of [-0.62, 0.62]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.85, 10).rotateX(Math.PI / 2), darkMat);
        rail.position.set(sx, 1.72, -0.2);
        bodyGroup.add(rail);
        const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 10), darkMat);
        fPillar.position.set(sx, 1.32, 0.62);
        fPillar.rotation.x = -0.25;
        bodyGroup.add(fPillar);
        const rPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 10), darkMat);
        rPillar.position.set(sx, 1.32, -1.02);
        rPillar.rotation.x = 0.25;
        bodyGroup.add(rPillar);
      }

      const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.12), headLightMaterial);
      roofBar.position.set(0, 1.78, 0.65);
      bodyGroup.add(roofBar);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.10, 0.08), tailLightMaterial);
      tl.position.set(0, 0.88, -1.40);
      bodyGroup.add(tl);
      break;
    }
  }

  // Contact shadow beneath vehicle
  const shadowGeo = new THREE.PlaneGeometry(shadowW, shadowL).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shared.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Optional neon underglow
  if (config.underglowColor) {
    const glowCol = new THREE.Color(config.underglowColor);
    const glowDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(shadowW + 0.6, shadowL + 0.6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: shared.contactShadowTex,
        color: glowCol,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glowDecal.position.y = 0.045;
    root.add(glowDecal);
  }

  // Optional Jet Booster Pods (works on EVERY vehicle including bikes, trains, helicopters, planes!)
  if (config.hasBooster) {
    boosterFlames = addBoosterPods(bodyGroup, boosterRearZ, boosterY, boosterSpreadX);
  }

  // Custom live-updating Number Plate (scaled cleanly per vehicle type)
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
  const isTinyTwo = config.archetype === 'bike' || config.archetype === 'cycle';
  const isLarge = config.archetype === 'bus' || config.archetype === 'train' || config.archetype === 'tank';
  const pW = isTinyTwo ? 0.34 : isLarge ? 0.78 : 0.56;
  const pH = isTinyTwo ? 0.10 : isLarge ? 0.20 : 0.15;
  const mountSpecialPlate = (x: number, y: number, z: number, rotY: number) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    grp.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(pW + 0.03, pH + 0.025, 0.016),
        plateFrameMat,
      ),
    );
    const face = new THREE.Mesh(new THREE.PlaneGeometry(pW, pH), plateMat);
    face.position.z = 0.0095;
    grp.add(face);
    bodyGroup.add(grp);
  };
  const rearPlateY =
    config.archetype === 'helicopter'
      ? Math.max(0.95, boosterY - 0.18)
      : config.archetype === 'plane' || config.archetype === 'jet'
        ? Math.max(0.85, boosterY - 0.18)
        : Math.max(0.36, boosterY - 0.08);
  mountSpecialPlate(0, rearPlateY, boosterRearZ - 0.09, Math.PI);
  mountSpecialPlate(0, Math.max(0.38, headY - 0.18), headZ + 0.09, 0);

  // Headlight beams for night/tunnel
  let headSpotLeft: THREE.SpotLight | undefined;
  let headSpotRight: THREE.SpotLight | undefined;
  if (isPlayer && !isSoftwareGl) {
    headSpotLeft = new THREE.SpotLight(hlCol, 0, 120, Math.PI / 5.5, 0.58, 1.35);
    headSpotLeft.position.set(-0.35, headY, headZ);
    headSpotLeft.target.position.set(-0.4, -0.5, headZ + 28);
    bodyGroup.add(headSpotLeft);
    bodyGroup.add(headSpotLeft.target);

    headSpotRight = new THREE.SpotLight(hlCol, 0, 120, Math.PI / 5.5, 0.58, 1.35);
    headSpotRight.position.set(0.35, headY, headZ);
    headSpotRight.target.position.set(0.4, -0.5, headZ + 28);
    bodyGroup.add(headSpotRight);
    bodyGroup.add(headSpotRight.target);
  }

  const applyConfig = (cfg: VehicleConfig) => {
    paintMaterial.color.set(cfg.paintColor);
    if (cfg.finish === 'matte') {
      paintMaterial.metalness = 0.25;
      paintMaterial.roughness = 0.62;
      paintMaterial.clearcoat = 0.08;
      paintMaterial.envMapIntensity = 0.85;
    } else if (cfg.finish === 'chrome') {
      paintMaterial.metalness = 0.98;
      paintMaterial.roughness = 0.06;
      paintMaterial.clearcoat = 1.0;
      paintMaterial.envMapIntensity = 1.55;
    } else {
      paintMaterial.metalness = 0.82;
      paintMaterial.roughness = 0.2;
      paintMaterial.clearcoat = 0.95;
      paintMaterial.envMapIntensity = 1.32;
    }
    paintMaterial.needsUpdate = true;
    rimMaterial.color.set(cfg.rimColor);
    caliperMaterial.color.set(cfg.caliperColor);
    plateCanvas.setText(cfg.plateNumber);
  };

  const setBraking = (braking: boolean) => {
    tailLightMaterial.emissiveIntensity = braking ? 3.6 : 1.0;
  };

  const setHeadlights = (intensity: number) => {
    headLightMaterial.emissiveIntensity = 1.1 + intensity * 2.6;
    if (headSpotLeft) headSpotLeft.intensity = intensity * 16;
    if (headSpotRight) headSpotRight.intensity = intensity * 16;
  };

  const setDamage = (damage: number) => {
    const d = Math.max(0, Math.min(1, damage / 100));
    damageDentGroup.position.y = -d * 0.025;
    const baseRough =
      paintMaterial.metalness < 0.4 ? 0.62 : paintMaterial.metalness > 0.95 ? 0.06 : 0.2;
    paintMaterial.roughness = Math.min(0.85, baseRough + d * 0.22);
  };

  const setBooster = (active: boolean, time: number) => {
    for (let i = 0; i < boosterFlames.length; i++) {
      const f = boosterFlames[i];
      f.visible = active;
      if (active) {
        f.scale.set(1, 1, 0.82 + Math.sin(time * 52 + i * 2.1) * 0.22);
      }
    }
  };

  const updateAnimation = (dt: number) => {
    for (const r of animatedRotors) {
      r.obj.rotation[r.axis] += r.speed * dt;
    }
  };

  const dispose = () => {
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
    wheels,
    paintMaterial,
    rimMaterial,
    caliperMaterial,
    glassMaterial,
    tailLightMaterial,
    headLightMaterial,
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
    updateAnimation,
    dispose,
  };
}
