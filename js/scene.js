/* =====================================================
   scene.js — Three.js scenes & procedural fastener models
   ----------------------------------------------------
   Exports:
     · createHeroScene(canvas)
     · createAboutScene(canvas)
     · createCardScene(canvas, productId)
     · createModalScene(canvas)
     · FASTENER_FACTORY (id -> mesh group)
     · PRODUCTS (data driving the UI)
   ===================================================== */

import * as THREE from 'three';
import { OrbitControls }       from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment }     from 'three/addons/environments/RoomEnvironment.js';

// =====================================================
// Shared materials (single instances reused across scenes)
// =====================================================

/** Premium polished steel — used for bodies of bolts/clips. */
export const steelMat = new THREE.MeshStandardMaterial({
  color: 0xb8bfc9,
  metalness: 1.0,
  roughness: 0.18,
  envMapIntensity: 1.25,
});

/** Slightly darker, "machined" steel — for heads / hex prisms. */
export const machinedSteelMat = new THREE.MeshStandardMaterial({
  color: 0x9099a6,
  metalness: 1.0,
  roughness: 0.32,
  envMapIntensity: 1.1,
});

/** Hot-rolled / blackened steel — accents, spring washers. */
export const blackSteelMat = new THREE.MeshStandardMaterial({
  color: 0x2a2d34,
  metalness: 0.9,
  roughness: 0.55,
  envMapIntensity: 0.9,
});

/** Forge orange — accent emissive used sparingly. */
export const accentMat = new THREE.MeshStandardMaterial({
  color: 0xff7a1a,
  metalness: 0.6,
  roughness: 0.35,
  emissive: 0xff5500,
  emissiveIntensity: 0.25,
});

// =====================================================
// PROCEDURAL FASTENER FACTORIES
// Every factory returns a THREE.Group centred at origin,
// roughly fitting within a unit-ish bounding box.
// =====================================================

// -----------------------------------------------------
// Reusable building blocks
// -----------------------------------------------------

/** Helper: hex nut — hex prism with a darker through-hole. */
function buildHexNut(radius = 0.18, height = 0.14, mat = machinedSteelMat) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 6, 1),
    mat
  );
  g.add(outer);
  const innerHole = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, height * 1.02, 24),
    blackSteelMat
  );
  g.add(innerHole);
  return g;
}

/** Helper: washer — flat ring with bevelled edges. */
function buildWasher(outer = 0.4, inner = 0.12, thickness = 0.04, mat = machinedSteelMat) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 48,
  });
  geom.translate(0, 0, -thickness / 2);
  geom.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geom, mat);
}

/**
 * Parametric helix curve — used as the path for spring coils
 * and visible thread coils.
 */
class HelixCurve extends THREE.Curve {
  constructor({ radius, height, turns, yOffset = 0 }) {
    super();
    this.radius = radius;
    this.height = height;
    this.turns  = turns;
    this.yOffset = yOffset;
  }
  getPoint(t, target = new THREE.Vector3()) {
    const angle = t * Math.PI * 2 * this.turns;
    return target.set(
      Math.cos(angle) * this.radius,
      this.yOffset + t * this.height,
      Math.sin(angle) * this.radius
    );
  }
}

/** Helper: tight helical thread coil (looks like real screw threads). */
function buildThreads(shaftRadius, fromY, toY, {
  threadHeight = 0.022,
  pitch = 0.08,
  mat = steelMat,
} = {}) {
  const length = toY - fromY;
  const turns  = Math.max(2, Math.round(length / pitch));
  const curve = new HelixCurve({
    radius: shaftRadius * 1.04,
    height: length,
    turns,
    yOffset: fromY,
  });
  const geom = new THREE.TubeGeometry(curve, turns * 14, threadHeight, 6, false);
  return new THREE.Mesh(geom, mat);
}

/** Helper: open coil spring built as a tube along a helix. */
function buildSpring({ radius = 0.16, height = 0.7, turns = 7, wireRadius = 0.04, mat = steelMat } = {}) {
  const curve = new HelixCurve({ radius, height, turns, yOffset: -height / 2 });
  const geom = new THREE.TubeGeometry(curve, turns * 18, wireRadius, 8, false);
  return new THREE.Mesh(geom, mat);
}

/** Helper: smooth cylindrical shaft. */
function shaft(radius, height, mat = steelMat) {
  const geom = new THREE.CylinderGeometry(radius, radius, height, 32, 1);
  return new THREE.Mesh(geom, mat);
}

/** Helper: build a teardrop 2D Shape (point at the bottom). */
function makeTeardropShape(rx, ry) {
  const s = new THREE.Shape();
  s.moveTo(0, -ry);
  s.bezierCurveTo( rx * 0.55, -ry * 0.7,  rx * 0.95, -ry * 0.15,  rx * 0.95,  ry * 0.35);
  s.bezierCurveTo( rx * 0.95,  ry * 0.92, rx * 0.50,  ry * 1.10,  0,           ry * 1.10);
  s.bezierCurveTo(-rx * 0.50,  ry * 1.10,-rx * 0.95,  ry * 0.92, -rx * 0.95,  ry * 0.35);
  s.bezierCurveTo(-rx * 0.95, -ry * 0.15,-rx * 0.55, -ry * 0.7,   0,          -ry);
  return s;
}

/** Helper: same teardrop but as a Path (for use as a hole). */
function makeTeardropPath(rx, ry) {
  const p = new THREE.Path();
  p.moveTo(0, -ry);
  p.bezierCurveTo( rx * 0.55, -ry * 0.7,  rx * 0.95, -ry * 0.15,  rx * 0.95,  ry * 0.35);
  p.bezierCurveTo( rx * 0.95,  ry * 0.92, rx * 0.50,  ry * 1.10,  0,           ry * 1.10);
  p.bezierCurveTo(-rx * 0.50,  ry * 1.10,-rx * 0.95,  ry * 0.92, -rx * 0.95,  ry * 0.35);
  p.bezierCurveTo(-rx * 0.95, -ry * 0.15,-rx * 0.55, -ry * 0.7,   0,          -ry);
  return p;
}

/**
 * Recentre a Group so its bounding-box centre coincides with its
 * own origin. Offsets every child by -boxCentre rather than moving
 * the group itself, so subsequent rotations around the group's
 * origin actually rotate around the visible centre of the model.
 */
function recenterGroup(g) {
  const box = new THREE.Box3().setFromObject(g);
  const center = box.getCenter(new THREE.Vector3());
  g.children.forEach((child) => child.position.sub(center));
  return g;
}

// =====================================================
// PRODUCT BUILDERS — modelled to match the actual
// product photographs from the JK reference site.
// =====================================================

// ---------- 1. Anchor Fastener ----------
// Sleeve / wedge anchor: cone wedge at top, slotted
// expansion sleeve, washer + hex nut + threaded stub
// at bottom.
function buildAnchorFastener() {
  const g = new THREE.Group();

  const sleeveR   = 0.30;
  const sleeveLen = 1.50;

  // The bolt's main shaft (passes through the entire assembly)
  const innerShaft = shaft(0.13, sleeveLen + 0.55, steelMat);
  innerShaft.position.y = 0.0;
  g.add(innerShaft);

  // Cone wedge sticking out the top of the sleeve.
  // Apex points UP; the wedge tapers down INTO the sleeve.
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(sleeveR * 0.95, 0.42, 32),
    steelMat
  );
  cone.position.y = sleeveLen / 2 + 0.21;
  g.add(cone);

  // Top rim of the sleeve (small chamfer above the slots)
  const topRim = new THREE.Mesh(
    new THREE.CylinderGeometry(sleeveR + 0.005, sleeveR + 0.005, 0.06, 32),
    machinedSteelMat
  );
  topRim.position.y = sleeveLen / 2 - 0.03;
  g.add(topRim);

  // 4-segment expansion sleeve with longitudinal slots between segments
  const slotGap = 0.10;                // radians of gap
  for (let i = 0; i < 4; i++) {
    const start  = i * (Math.PI / 2) + slotGap / 2;
    const length = (Math.PI / 2) - slotGap;
    const segGeom = new THREE.CylinderGeometry(
      sleeveR, sleeveR, sleeveLen - 0.18,
      28, 1, false,
      start, length
    );
    const seg = new THREE.Mesh(segGeom, steelMat);
    seg.position.y = -0.04;
    g.add(seg);
  }

  // Bottom rim of the sleeve
  const botRim = new THREE.Mesh(
    new THREE.CylinderGeometry(sleeveR + 0.005, sleeveR + 0.005, 0.05, 32),
    machinedSteelMat
  );
  botRim.position.y = -sleeveLen / 2 + 0.03;
  g.add(botRim);

  // Threaded section between sleeve and washer
  const threadOuter = buildThreads(0.13, -sleeveLen / 2 - 0.05, -sleeveLen / 2 - 0.32, { pitch: 0.06 });
  g.add(threadOuter);

  // Washer
  const washer = buildWasher(0.42, 0.135, 0.05);
  washer.position.y = -sleeveLen / 2 - 0.36;
  g.add(washer);

  // Hex nut
  const nut = buildHexNut(0.21, 0.18);
  nut.position.y = -sleeveLen / 2 - 0.50;
  g.add(nut);

  // Tip threads + small cap below the nut
  const tipThreads = buildThreads(0.13, -sleeveLen / 2 - 0.61, -sleeveLen / 2 - 0.78, { pitch: 0.05 });
  g.add(tipThreads);

  const tipCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    steelMat
  );
  tipCap.rotation.x = Math.PI;
  tipCap.position.y = -sleeveLen / 2 - 0.79;
  g.add(tipCap);

  return recenterGroup(g);
}

// ---------- 2. Guide Clip ----------
// Forged-head guide-clip bolt as shown in the reference photo: a
// chunky forged-block head with a single chamfered corner, an
// integrated smooth shank, washer, hex nut, and a short threaded
// stub continuing past the nut.
function buildGuideClip() {
  const g = new THREE.Group();

  // ===== Forged head — chamfered rectangular slab =====
  const headShape = new THREE.Shape();
  const hw = 0.42, hh = 0.20;
  const chamfer = 0.10;
  headShape.moveTo(-hw, -hh);                  // bottom-left
  headShape.lineTo( hw, -hh);                  // bottom-right
  headShape.lineTo( hw,  hh - chamfer);        // up the right side
  headShape.lineTo( hw - chamfer, hh);         // chamfered top-right corner
  headShape.lineTo(-hw, hh);                   // flat top going left
  headShape.closePath();

  const headGeom = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.45,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 4,
    curveSegments: 6,
  });
  headGeom.center();

  const head = new THREE.Mesh(headGeom, machinedSteelMat);
  head.position.y = 0.92;
  g.add(head);

  // ===== Smooth shank between the head and the washer =====
  const shankUpper = shaft(0.085, 0.30, steelMat);
  shankUpper.position.y = 0.55;
  g.add(shankUpper);

  // ===== Washer =====
  const washer = buildWasher(0.27, 0.090, 0.05);
  washer.position.y = 0.38;
  g.add(washer);

  // ===== Hex nut =====
  const nut = buildHexNut(0.17, 0.18);
  nut.position.y = 0.21;
  g.add(nut);

  // ===== Threaded section past the nut =====
  g.add(buildThreads(0.085, -0.35, 0.10, { pitch: 0.05 }));

  const stubShank = shaft(0.085, 0.55, steelMat);
  stubShank.position.y = -0.17;
  g.add(stubShank);

  // Tip cap
  const tipCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    steelMat
  );
  tipCap.rotation.x = Math.PI;
  tipCap.position.y = -0.45;
  g.add(tipCap);

  return recenterGroup(g);
}

// ---------- 3. Gun Type Thimble ----------
// Spring-loaded rope clamp: alligator-style clamp head at the top,
// vertical threaded rod, compression spring with washers, twin lock
// nuts at the bottom.
function buildGunThimble() {
  const g = new THREE.Group();

  // ===== Clamp head (top) =====
  const head = new THREE.Group();

  // Main body — a stout flat slab with rounded ends
  const bodyShape = new THREE.Shape();
  const bw = 0.45, bh = 0.13, br = 0.07;
  bodyShape.moveTo(-bw + br, -bh);
  bodyShape.lineTo( bw - br, -bh);
  bodyShape.absarc( bw - br,  0, br, -Math.PI / 2, Math.PI / 2);
  bodyShape.lineTo(-bw + br,  bh);
  bodyShape.absarc(-bw + br,  0, br, Math.PI / 2, Math.PI * 1.5);
  const bodyGeom = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.32, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2,
  });
  bodyGeom.center();
  const body = new THREE.Mesh(bodyGeom, machinedSteelMat);
  head.add(body);

  // Tapered tooth/nose at one end (the "gun" muzzle)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0, -0.10);
  noseShape.lineTo(0.30, -0.04);
  noseShape.lineTo(0.32, 0.04);
  noseShape.lineTo(0, 0.10);
  noseShape.closePath();
  const noseGeom = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.26, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2,
  });
  noseGeom.center();
  const nose = new THREE.Mesh(noseGeom, steelMat);
  nose.position.x = 0.55;
  head.add(nose);

  // Pivot pin going through the body (visible on both sides)
  const pivot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.42, 16),
    blackSteelMat
  );
  pivot.rotation.x = Math.PI / 2;
  pivot.position.x = 0.18;
  head.add(pivot);

  head.rotation.z = -Math.PI / 12;   // slight angle, mimicking the photo
  head.position.y = 1.55;
  head.position.x = -0.05;
  g.add(head);

  // ===== Vertical threaded rod from clamp down to bottom =====
  const rod = shaft(0.05, 1.55);
  rod.position.y = 0.55;
  g.add(rod);

  // Threads visible along most of the rod
  g.add(buildThreads(0.05, -0.20, 1.30, { pitch: 0.06, threadHeight: 0.018 }));

  // ===== Top washer (above spring) =====
  const wTop = buildWasher(0.20, 0.055, 0.035);
  wTop.position.y = 0.65;
  g.add(wTop);

  // ===== Compression spring =====
  const spring = buildSpring({ radius: 0.13, height: 0.72, turns: 8, wireRadius: 0.038 });
  spring.position.y = 0.27;
  g.add(spring);

  // ===== Bottom washer =====
  const wBot = buildWasher(0.20, 0.055, 0.035);
  wBot.position.y = -0.13;
  g.add(wBot);

  // ===== Two stacked hex lock nuts at the very bottom =====
  const nut1 = buildHexNut(0.12, 0.10);
  nut1.position.y = -0.27;
  g.add(nut1);
  const nut2 = buildHexNut(0.12, 0.10);
  nut2.position.y = -0.40;
  g.add(nut2);

  // Small thread stub past the nuts
  const stub = shaft(0.05, 0.10);
  stub.position.y = -0.51;
  g.add(stub);

  return recenterGroup(g);
}

// ---------- 4. OTIS Type Thimble ----------
// Forged eye-bolt assembly: dark blackened almond-shaped eye at the
// bottom, long rod, compression spring around the upper rod, hex
// nut and small stub at the top.
function buildOtisThimble() {
  const g = new THREE.Group();

  // ===== Forged almond/oval eye at the bottom =====
  // Build by extruding a flat ring, then shaping into an oval.
  const eyeOuter = new THREE.Shape();
  // Outer almond profile
  eyeOuter.moveTo(0, 0.45);
  eyeOuter.bezierCurveTo( 0.35,  0.45,  0.40,  0.0,  0.20, -0.40);
  eyeOuter.bezierCurveTo( 0.10, -0.55, -0.10, -0.55, -0.20, -0.40);
  eyeOuter.bezierCurveTo(-0.40,  0.0, -0.35,  0.45,  0,    0.45);
  // Inner hole
  const eyeHole = new THREE.Path();
  eyeHole.moveTo(0, 0.30);
  eyeHole.bezierCurveTo( 0.22,  0.30,  0.25,  0.0,  0.13, -0.28);
  eyeHole.bezierCurveTo( 0.06, -0.38, -0.06, -0.38, -0.13, -0.28);
  eyeHole.bezierCurveTo(-0.25,  0.0, -0.22,  0.30,  0,    0.30);
  eyeOuter.holes.push(eyeHole);

  const eyeGeom = new THREE.ExtrudeGeometry(eyeOuter, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 32,
  });
  eyeGeom.translate(0, 0, -0.065);
  const eye = new THREE.Mesh(eyeGeom, blackSteelMat);
  eye.position.y = -1.30;
  g.add(eye);

  // Tapered transition where the eye meets the rod
  const trans = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.10, 0.16, 24),
    blackSteelMat
  );
  trans.position.y = -0.78;
  g.add(trans);

  // ===== Long blackened rod going up =====
  const rod = shaft(0.05, 1.55, blackSteelMat);
  rod.position.y = 0.0;
  g.add(rod);

  // ===== Bottom washer below the spring =====
  const wBot = buildWasher(0.20, 0.055, 0.035);
  wBot.position.y = 0.20;
  g.add(wBot);

  // ===== Compression spring around the upper rod =====
  // Bright zinc-plated finish here, contrasting with the dark rod.
  const spring = buildSpring({ radius: 0.13, height: 0.62, turns: 8, wireRadius: 0.038 });
  spring.position.y = 0.55;
  g.add(spring);

  // Top washer above the spring
  const wTop = buildWasher(0.20, 0.055, 0.035);
  wTop.position.y = 0.90;
  g.add(wTop);

  // ===== Hex nut compressing the spring =====
  const nut = buildHexNut(0.13, 0.12);
  nut.position.y = 1.04;
  g.add(nut);

  // Small protruding threaded stub at the top
  const stub = shaft(0.05, 0.13, machinedSteelMat);
  stub.position.y = 1.18;
  g.add(stub);

  return recenterGroup(g);
}

// ---------- 5. Pan Thimble ----------
// Bent-sheet wire-rope thimble. The cross-section is a C-profile
// (U-channel) with rounded outer corners and uniform sheet thickness,
// swept along an OPEN teardrop centreline. The C-profile opens
// RADIALLY OUTWARD so the rope sits in the outer groove. Beveled
// extrusion ends produce the rounded cut "tongues" at the bottom.
function buildPanThimble() {
  const g = new THREE.Group();

  // 🔥 Improved realistic teardrop (less symmetric, more industrial)
  const pts = [
    new THREE.Vector3( 0.12, -1.05, 0),
    new THREE.Vector3( 0.35, -0.95, 0),
    new THREE.Vector3( 0.65, -0.65, 0),
    new THREE.Vector3( 0.85, -0.20, 0),
    new THREE.Vector3( 0.80,  0.30, 0),
    new THREE.Vector3( 0.55,  0.75, 0),
    new THREE.Vector3( 0.00,  1.00, 0),
    new THREE.Vector3(-0.55,  0.75, 0),
    new THREE.Vector3(-0.80,  0.30, 0),
    new THREE.Vector3(-0.85, -0.20, 0),
    new THREE.Vector3(-0.65, -0.65, 0),
    new THREE.Vector3(-0.35, -0.95, 0),
    new THREE.Vector3(-0.12, -1.05, 0),
  ];

  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.6);

  // 🔥 Better proportions (more realistic metal)
  const W = 0.22;
  const D = 0.18;
  const T = 0.05;

  // 🔥 Slightly rounded profile (bevel effect)
  const csVerts = [
    [ 0.00,  W],
    [-D*0.9, W],
    [-D-T,   W*0.9],
    [-D-T,  -W*0.9],
    [-D*0.9,-W],
    [ 0.00, -W],
    [ 0.02, -W+T],
    [-D*0.8,-W+T],
    [-D*0.8, W-T],
    [ 0.02,  W-T],
  ];

  const segments = 300;
  const csCount = csVerts.length;
  const positions = [];
  const indices = [];
  const binormal = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const outward = new THREE.Vector3()
      .crossVectors(tangent, binormal)
      .normalize();

    // 🔥 Add slight organic variation (for forged look)
    const noise = (Math.sin(t * Math.PI * 4) * 0.01);

    for (const [n, b] of csVerts) {
      positions.push(
        point.x + outward.x * (n + noise) + binormal.x * b,
        point.y + outward.y * (n + noise) + binormal.y * b,
        point.z + outward.z * (n + noise) + binormal.z * b
      );
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < csCount; j++) {
      const jNext = (j + 1) % csCount;
      const a = i * csCount + j;
      const b = i * csCount + jNext;
      const c = (i + 1) * csCount + j;
      const d = (i + 1) * csCount + jNext;

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, steelMat);
  g.add(mesh);

  // 🔥 Improved tongue caps (more flat & realistic)
  const capGeom = new THREE.BoxGeometry(0.12, 0.18, 0.05);

  function addCap(t) {
    const point = curve.getPointAt(t);
    const cap = new THREE.Mesh(capGeom, steelMat);
    cap.position.copy(point);
    cap.rotation.z = Math.PI / 8;
    g.add(cap);
  }

  addCap(0);
  addCap(1);

  // Centre the children on the group origin BEFORE applying the tilt
  // rotations — recenterGroup uses world bounding-box, which would
  // otherwise see the rotated frame and miscompute the centre.
  recenterGroup(g);

  g.rotation.y = -Math.PI / 10;
  g.rotation.x = -Math.PI / 16;

  return g;
}
// ---------- 6. RAV Bolt ----------
// Y-tail toggle bolt: two angled prongs at the top, long shaft,
// washer + hex nut on the threaded section.
function buildRavBolt() {
  const g = new THREE.Group();

  // ===== Y-shaped wings at the top =====
  const angle    = Math.PI / 5.5;     // outward tilt of each prong
  const prongLen = 0.95;
  const prongR   = 0.085;

  const leftPron = new THREE.Mesh(
    new THREE.CylinderGeometry(prongR, prongR * 0.85, prongLen, 16),
    steelMat
  );
  leftPron.rotation.z = angle;
  leftPron.position.set(
    -Math.sin(angle) * prongLen / 2,
     1.20 + Math.cos(angle) * prongLen / 2,
     0
  );
  g.add(leftPron);

  const rightPron = leftPron.clone();
  rightPron.rotation.z = -angle;
  rightPron.position.x = -leftPron.position.x;
  g.add(rightPron);

  // Junction sphere where prongs meet the shaft
  const junction = new THREE.Mesh(
    new THREE.SphereGeometry(prongR * 1.55, 24, 16),
    steelMat
  );
  junction.position.y = 1.20;
  g.add(junction);

  // Rounded prong tips
  for (const sign of [-1, 1]) {
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(prongR * 0.85, 16, 12),
      steelMat
    );
    tip.position.set(
      sign * Math.sin(angle) * prongLen,
      1.20 + Math.cos(angle) * prongLen,
      0
    );
    g.add(tip);
  }

  // ===== Main shaft =====
  const main = shaft(0.085, 1.85);
  main.position.y = 0.30;
  g.add(main);

  // ===== Washer near the top of the threaded section =====
  const washer = buildWasher(0.30, 0.09, 0.05);
  washer.position.y = 0.30;
  g.add(washer);

  // ===== Hex nut just below the washer =====
  const nut = buildHexNut(0.16, 0.18);
  nut.position.y = 0.10;
  g.add(nut);

  // ===== Threaded section below the nut =====
  g.add(buildThreads(0.085, -0.55, 0.0, { pitch: 0.06 }));

  // ===== Rounded tip at the very bottom =====
  const tipCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    steelMat
  );
  tipCap.rotation.x = Math.PI;
  tipCap.position.y = -0.62;
  g.add(tipCap);

  // Re-centre so the Y-tail prongs and threaded shaft balance
  // visually around the group's origin (the auto-rotate axis).
  return recenterGroup(g);
}

// ---------- 7. Rope Clip ----------
// Wire-rope clamp matching the reference photo: a chunky FORGED
// SADDLE block with a SEMICIRCULAR rope-channel cut into its top
// face, a small tight U-bolt whose curve nests into that channel
// (the rope sits between the U-bolt and the channel), and two hex
// nuts at the bottom of the U-bolt legs.
function buildRopeClip() {
  const g = new THREE.Group();

  const uR        = 0.18;       // U-bolt curve radius
  const legR      = 0.06;
  const channelR  = 0.20;       // semicircular channel radius (slightly larger than uR so the rope fits)

  // ===== Forged saddle: rectangular block with a semicircular
  //       cutout on the TOP centre =====
  const saddleShape = new THREE.Shape();
  const sw = 0.55, sBot = -0.30, sTop = 0.18;
  saddleShape.moveTo(-sw, sBot);
  saddleShape.lineTo( sw, sBot);
  saddleShape.lineTo( sw, sTop);
  saddleShape.lineTo( channelR, sTop);
  // Arc goes DOWN into the saddle (clockwise = true)
  saddleShape.absarc(0, sTop, channelR, 0, Math.PI, true);
  saddleShape.lineTo(-sw, sTop);
  saddleShape.closePath();

  const saddleGeom = new THREE.ExtrudeGeometry(saddleShape, {
    depth: 0.50,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 24,
  });
  saddleGeom.center();

  const saddle = new THREE.Mesh(saddleGeom, machinedSteelMat);
  saddle.position.y = -0.05;
  g.add(saddle);

  // ===== U-bolt: tight half-torus that nests into the saddle's
  //       channel + two vertical legs going down through the saddle =====
  const uTop = new THREE.Mesh(
    new THREE.TorusGeometry(uR, legR, 16, 32, Math.PI),
    steelMat
  );
  // Position the U-bolt's straight (open) edge at the saddle's top
  // face so the half-torus arches above the channel.
  uTop.position.y = 0.18;
  g.add(uTop);

  for (const x of [-uR, uR]) {
    const leg = shaft(legR, 1.20, steelMat);
    leg.position.set(x, -0.42, 0);
    g.add(leg);

    // Threaded section near the bottom of each leg
    g.add(buildThreads(legR, -0.95, -0.55, { pitch: 0.05 }).translateX(x));
  }

  // ===== Two hex nuts at the bottom of the legs =====
  for (const x of [-uR, uR]) {
    const nut = buildHexNut(0.13, 0.14);
    nut.position.set(x, -1.05, 0);
    g.add(nut);

    // Threaded stub past the nut
    const stub = shaft(legR, 0.13, steelMat);
    stub.position.set(x, -1.18, 0);
    g.add(stub);
  }

  return recenterGroup(g);
}

// ---------- 8. T-Bolt ----------
// Long-shank T-bolt: forged mushroom/oval head on top, very long
// smooth shank running most of the body, washer + hex nut grouped
// near the bottom, short threaded stub past the nut.
function buildTBolt() {
  const g = new THREE.Group();

  const shankR    = 0.07;
  const totalH    = 3.10;            // overall vertical span (≈ 8× head height)
  const yTop      = totalH / 2;
  const yBottom   = -totalH / 2;

  // ===== Forged mushroom / flattened-oval head =====
  // Top dome — half-sphere, scaled into an elongated oval.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    machinedSteelMat
  );
  dome.scale.set(1.55, 0.48, 0.95);
  dome.position.y = yTop - 0.05;
  g.add(dome);

  // Underside flange of the head (slight collar where head meets shank).
  const headBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.30, 0.09, 32),
    machinedSteelMat
  );
  headBase.scale.set(1.55, 1, 0.95);
  headBase.position.y = yTop - 0.13;
  g.add(headBase);

  // ===== Long smooth shank (the dominant feature) =====
  const shankLen = totalH - 0.30 - 0.40;     // leave room for head and bottom hardware
  const shankCenterY = yTop - 0.18 - shankLen / 2;
  const shank = shaft(shankR, shankLen, steelMat);
  shank.position.y = shankCenterY;
  g.add(shank);

  // ===== Washer near the bottom =====
  const washerY = yBottom + 0.30;
  const washer = buildWasher(0.24, 0.075, 0.045);
  washer.position.y = washerY;
  g.add(washer);

  // ===== Hex nut just below the washer =====
  const nutH = 0.16;
  const nutY = washerY - 0.10;
  const nut = buildHexNut(0.13, nutH);
  nut.position.y = nutY;
  g.add(nut);

  // ===== Short threaded stub emerging past the nut =====
  const threadFromY = nutY - nutH / 2 - 0.02;
  g.add(buildThreads(shankR, yBottom + 0.04, threadFromY, { pitch: 0.05 }));

  // Tip cap
  const tipCap = new THREE.Mesh(
    new THREE.SphereGeometry(shankR, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    steelMat
  );
  tipCap.rotation.x = Math.PI;
  tipCap.position.y = yBottom + 0.02;
  g.add(tipCap);

  // Centre the children before applying the group-level scale —
  // recenterGroup uses world bounding-box, which would otherwise see
  // the scaled frame.
  recenterGroup(g);

  // Slightly scale down the whole bolt so it fits the standard product viewport.
  g.scale.setScalar(0.85);

  return g;
}

// =====================================================
// PRODUCT REGISTRY (drives UI grid + modal)
// =====================================================

export const PRODUCTS = [
  {
    id: 'anchor-fastener',
    title: 'Anchor Fastener',
    sub: 'Heavy-duty mechanical anchor',
    category: 'Anchors',
    desc: 'Expansion-sleeve anchor fastener engineered for secure fixing into concrete and masonry. Manufactured from cold-forged steel with precision-cut threads for reliable load transfer in lift, structural and industrial installations.',
    specs: [
      ['Material', 'Cold-forged steel'],
      ['Finish', 'Zinc plated / passivated'],
      ['Thread', 'Metric coarse'],
      ['Size range', 'M8 — M24'],
    ],
    builder: buildAnchorFastener,
  },
  {
    id: 'guide-clip',
    title: 'Guide Clip',
    sub: 'Lift rail guide fastener',
    category: 'Lift Components',
    desc: 'Precision-machined guide clip used to secure guide rails inside lift shafts. Designed for vibration resistance and consistent rail alignment under repeated dynamic loads.',
    specs: [
      ['Material', 'Forged carbon steel'],
      ['Finish', 'Black oxide'],
      ['Application', 'Lift / elevator rail systems'],
      ['Standard', 'EN 81 compatible'],
    ],
    builder: buildGuideClip,
  },
  {
    id: 'gun-thimble',
    title: 'Gun Type Thimble',
    sub: 'Spring-loaded rope tensioner',
    category: 'Lift Components',
    desc: 'Spring-loaded gun-type rope tensioner used at hoist rope terminations in lift systems. Combines a forged clamping head, a compression spring around a vertical threaded rod, and twin lock nuts for adjustable, vibration-resistant tensioning.',
    specs: [
      ['Material', 'Drop-forged steel'],
      ['Spring', 'High-tensile compression coil'],
      ['Application', 'Lift hoist rope ends'],
      ['Finish', 'Zinc plated / galvanized'],
    ],
    builder: buildGunThimble,
  },
  {
    id: 'otis-thimble',
    title: 'OTIS Type Thimble',
    sub: 'OEM-pattern eye-bolt assembly',
    category: 'Lift Components',
    desc: 'OTIS-pattern spring-loaded eye-bolt assembly built to OEM specifications. The forged blackened almond eye terminates the hoist rope while the spring-and-thread assembly maintains constant tension across the rope set.',
    specs: [
      ['Material', 'Forged steel, blackened'],
      ['Pattern', 'OTIS OEM'],
      ['Eye', 'Almond / oval forged loop'],
      ['Finish', 'Black oxide + zinc spring'],
    ],
    builder: buildOtisThimble,
  },
  {
    id: 'pan-thimble',
    title: 'Pan Thimble',
    sub: 'Teardrop wire-rope thimble',
    category: 'Thimbles',
    desc: 'Classic teardrop-profile wire-rope thimble pressed from polished steel. The U-channel groove preserves rope geometry and prevents crushing where the rope forms an eye at terminations and shackle connections.',
    specs: [
      ['Material', 'Pressed steel'],
      ['Profile', 'Teardrop, U-channel groove'],
      ['Use with', '6 — 22 mm wire rope'],
      ['Finish', 'Galvanized / electro-polished'],
    ],
    builder: buildPanThimble,
  },
  {
    id: 'rav-bolt',
    title: 'RAV Bolt',
    sub: 'Y-tail toggle / wing bolt',
    category: 'Bolts',
    desc: 'Y-tail RAV bolt designed for fixings into hollow walls, channel frames or wing-anchor applications. The two angled prongs spread the load behind the substrate while the threaded shank carries the fastener nut.',
    specs: [
      ['Material', 'Cold-forged steel'],
      ['Head', 'Y / V wing tail'],
      ['Thread', 'Metric coarse'],
      ['Finish', 'Zinc plated'],
    ],
    builder: buildRavBolt,
  },
  {
    id: 'rope-clip',
    title: 'Rope Clip',
    sub: 'U-bolt wire rope clamp',
    category: 'Clamps',
    desc: 'Forged U-bolt rope clip with machined saddle and matched hex nuts for secure wire rope termination loops. Manufactured to consistent torque-to-clamp characteristics.',
    specs: [
      ['Type', 'Forged U-bolt'],
      ['Material', 'Drop-forged steel'],
      ['Finish', 'Galvanized'],
      ['Use with', '6 — 26 mm wire rope'],
    ],
    builder: buildRopeClip,
  },
  {
    id: 't-bolt',
    title: 'T-Bolt',
    sub: 'Slotted-channel T-head bolt',
    category: 'Bolts',
    desc: 'T-head bolt designed for slotted channels and structural framing systems. Square neck prevents rotation when seated, enabling single-tool tightening.',
    specs: [
      ['Grade', '4.6 / 8.8'],
      ['Head', 'T-head with square neck'],
      ['Thread', 'Metric coarse'],
      ['Size range', 'M8 — M20'],
    ],
    builder: buildTBolt,
  },
];

// Quick-lookup map for builders by id.
export const FASTENER_FACTORY = Object.fromEntries(
  PRODUCTS.map(p => [p.id, p.builder])
);

// =====================================================
// SCENE BUILDERS
// Each scene returns { renderer, scene, camera, dispose, ... }
// so the caller can wire it into the main render loop and
// clean it up cleanly.
// =====================================================

let sharedEnvMap = null;
let sharedPMREM = null;

/** Lazily create one shared HDR-like environment map (RoomEnvironment). */
function getEnvMap(renderer) {
  if (sharedEnvMap) return sharedEnvMap;
  sharedPMREM = new THREE.PMREMGenerator(renderer);
  sharedPMREM.compileEquirectangularShader();
  sharedEnvMap = sharedPMREM.fromScene(new RoomEnvironment(), 0.04).texture;
  return sharedEnvMap;
}

/** Standard renderer creation helper. */
function makeRenderer(canvas, { alpha = false, antialias = true } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias,
    alpha,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}

/** Resize helper that respects pixel ratio. */
function resizeRendererToDisplaySize(renderer, camera) {
  const canvas = renderer.domElement;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== w * renderer.getPixelRatio() ||
      canvas.height !== h * renderer.getPixelRatio()) {
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
}

// -----------------------------------------------------
// HERO SCENE — large rotating bolt with mouse-drag rotation
// -----------------------------------------------------

export function createHeroScene(canvas) {
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x07080b, 8, 22);
  scene.environment = getEnvMap(renderer);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0.4, 7.2);

  // Lighting
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 5, 6);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xff7a1a, 1.4);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0x6080ff, 0.4);
  fill.position.set(0, -3, 2);
  scene.add(fill);

  scene.add(new THREE.AmbientLight(0xffffff, 0.18));

  // Subtle ground glow disc (no real ground plane — keeps the look airy)
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(4, 64),
    new THREE.MeshBasicMaterial({
      color: 0xff7a1a, transparent: true, opacity: 0.08,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -2.4;
  scene.add(glow);

  // Particle field — tiny metallic dust covering the FULL hero width.
  // Density and spread bumped so the dust fills the entire frame
  // (including the right side where the cluster lives) rather than
  // hugging the centre. centerX biases the field toward where the
  // camera is actually looking on desktop.
  const particles = makeParticleField(
    320,
    16,
    window.innerWidth >= 980 ? 1.7 : 0
  );
  scene.add(particles);

  // ===== Hero product CONSTELLATION =====
  // All eight products scattered across the right side of the hero,
  // each spinning on its own axes and bobbing on its own phase. The
  // whole cluster also swings together when the user drags.
  const heroCluster = new THREE.Group();
  scene.add(heroCluster);

  // On desktop, push the cluster well to the right and use a wider
  // baseline so the products actually fill the right column of the
  // screen instead of stacking in a thin strip.
  function getHeroLayout() {
    return window.innerWidth >= 980 ? 1.7 : 0;
  }
  let heroOffsetX = getHeroLayout();
  heroCluster.position.x = heroOffsetX;
  window.addEventListener('resize', () => {
    heroOffsetX = getHeroLayout();
    heroCluster.position.x = heroOffsetX;
  });

  // Deterministic jitter so the layout is the same on every reload
  // but still feels organic.
  let _seed = 1337;
  const rand = () => (_seed = (_seed * 1664525 + 1013904223) >>> 0) / 0xffffffff;

  // Hand-chosen scattered slots covering a WIDE 5-unit horizontal
  // range and a full 3-unit vertical range, with strong Z-depth
  // variation so the cluster reads as a 3D space rather than a flat
  // grid. Slots are biased to the right (combined with cluster's
  // own +heroOffsetX shift, world-x reaches ~5.2) so products
  // actually fill the right half of the screen.
  const slots = [
    { x: -1.50, y:  1.45, z:  0.55 },   // top-left
    { x:  0.55, y:  1.65, z: -0.55 },   // top-centre
    { x:  2.45, y:  1.05, z:  0.65 },   // top-right
    { x:  3.50, y:  0.05, z: -0.45 },   // mid far-right
    { x: -1.10, y: -0.05, z: -0.65 },   // mid-left
    { x:  1.30, y: -0.55, z:  0.70 },   // mid-centre
    { x:  3.05, y: -1.40, z:  0.45 },   // bottom-right
    { x: -0.20, y: -1.55, z: -0.50 },   // bottom-left of centre
  ];

  const productItems = [];
  PRODUCTS.forEach((product, i) => {
    const mesh = product.builder();
    mesh.scale.setScalar(0.42);

    const slot  = slots[i % slots.length];
    const baseX = slot.x + (rand() - 0.5) * 0.25;
    const baseY = slot.y + (rand() - 0.5) * 0.20;
    const baseZ = slot.z + (rand() - 0.5) * 0.20;

    mesh.position.set(baseX, baseY, baseZ);
    mesh.rotation.set(
      rand() * Math.PI,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.6
    );

    // Per-mesh animation parameters
    mesh.userData = {
      baseY,
      bobPhase: rand() * Math.PI * 2,
      bobAmp:   0.06 + rand() * 0.06,
      rotSpeed: {
        x: (rand() - 0.5) * 0.30,
        y: 0.18 + rand() * 0.45,
        z: (rand() - 0.5) * 0.18,
      },
    };

    heroCluster.add(mesh);
    productItems.push(mesh);
  });

  // Mouse drag rotation
  const drag = { active: false, x: 0, y: 0, vx: 0, vy: 0 };
  const onDown  = (e) => { drag.active = true;  drag.x = (e.touches?.[0]?.clientX ?? e.clientX); drag.y = (e.touches?.[0]?.clientY ?? e.clientY); };
  const onUp    = ()  => { drag.active = false; };
  const onMove  = (e) => {
    const cx = (e.touches?.[0]?.clientX ?? e.clientX);
    const cy = (e.touches?.[0]?.clientY ?? e.clientY);
    if (drag.active) {
      const dx = cx - drag.x;
      const dy = cy - drag.y;
      drag.vx += dx * 0.005;
      drag.vy += dy * 0.005;
      drag.x = cx; drag.y = cy;
    }
  };
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup',   onUp);
  window.addEventListener('pointermove', onMove, { passive: true });

  // Pointer-driven parallax even when not dragging
  const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('mousemove', (e) => {
    parallax.tx = (e.clientX / window.innerWidth  - 0.5);
    parallax.ty = (e.clientY / window.innerHeight - 0.5);
  });

  let scrollY = 0;
  window.addEventListener('scroll', () => { scrollY = window.scrollY || 0; }, { passive: true });

  // Animation loop
  let raf = 0;
  const clock = new THREE.Clock();

  function render() {
    raf = requestAnimationFrame(render);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t  = clock.getElapsedTime();

    resizeRendererToDisplaySize(renderer, camera);

    // Smooth parallax
    parallax.x += (parallax.tx - parallax.x) * 0.06;
    parallax.y += (parallax.ty - parallax.y) * 0.06;

    // Damping on drag velocity
    drag.vx *= 0.94;
    drag.vy *= 0.94;

    // Whole-cluster slow swing when idle; drag accelerates it.
    if (!drag.active) heroCluster.rotation.y += dt * 0.08;
    heroCluster.rotation.y += drag.vx * 0.8;
    heroCluster.rotation.x += drag.vy * 0.8;
    heroCluster.rotation.x = THREE.MathUtils.clamp(heroCluster.rotation.x, -0.5, 0.5);

    // Each product spins on its own random axes and bobs on its own phase.
    for (const mesh of productItems) {
      const u = mesh.userData;
      mesh.rotation.x += dt * u.rotSpeed.x;
      mesh.rotation.y += dt * u.rotSpeed.y;
      mesh.rotation.z += dt * u.rotSpeed.z;
      mesh.position.y = u.baseY + Math.sin(t * 0.6 + u.bobPhase) * u.bobAmp;
    }

    // Camera parallax + scroll-based zoom-out.
    // Camera tracks the cluster centre so the products stay framed
    // when the cluster is offset to the right on desktop.
    camera.position.x = heroOffsetX * 0.5 + parallax.x * 0.6;
    camera.position.y = 0.4 - parallax.y * 0.4 + scrollY * 0.0006;
    camera.position.z = 7.4 + Math.min(scrollY, 600) * 0.0025;
    camera.lookAt(heroOffsetX, 0, 0);

    // Particles drift
    particles.rotation.y += dt * 0.04;

    renderer.render(scene, camera);
  }
  render();

  return {
    renderer, scene, camera, cluster: heroCluster, items: productItems,
    dispose() {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      renderer.dispose();
    },
  };
}

/** Re-usable particle / dust field. */
function makeParticleField(count, spread, centerX = 0) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = centerX + (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = (Math.random() - 0.5) * spread * 0.8;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread - 2;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xff9a4a,
    size: 0.045,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Points(geom, mat);
}

// -----------------------------------------------------
// ABOUT SCENE — slowly drifting background fasteners
// -----------------------------------------------------

export function createAboutScene(canvas) {
  const renderer = makeRenderer(canvas, { alpha: true });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = getEnvMap(renderer);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
  camera.position.set(0, 0, 9);

  scene.add(new THREE.AmbientLight(0xffffff, 0.2));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a1a, 0.7);
  rim.position.set(-4, -1, -2);
  scene.add(rim);

  // A handful of fasteners drifting, low opacity
  const items = [
    buildAnchorFastener(),
    buildTBolt(),
    buildRopeClip(),
    buildGunThimble(),
    buildRavBolt(),
  ];
  items.forEach((m, i) => {
    m.scale.setScalar(0.5);
    m.position.set(
      (i - items.length / 2) * 2.2,
      Math.sin(i) * 0.6,
      -Math.abs(i - 2) * 0.8
    );
    m.rotation.set(Math.random(), Math.random() * Math.PI, Math.random());
    scene.add(m);
  });

  let raf = 0;
  const clock = new THREE.Clock();
  function render() {
    raf = requestAnimationFrame(render);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t  = clock.getElapsedTime();
    resizeRendererToDisplaySize(renderer, camera);
    items.forEach((m, i) => {
      m.rotation.y += dt * (0.18 + i * 0.04);
      m.rotation.x += dt * 0.06;
      m.position.y += Math.sin(t * 0.4 + i) * dt * 0.05;
    });
    renderer.render(scene, camera);
  }
  render();

  return {
    renderer, scene, camera,
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
  };
}

// -----------------------------------------------------
// PRODUCT CARD SCENE — small auto-rotating thumbnail
// Pause when offscreen for performance.
// -----------------------------------------------------

export function createCardScene(canvas, productId) {
  const renderer = makeRenderer(canvas, { alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = getEnvMap(renderer);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
  camera.position.set(0, 0.2, 5.4);

  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a1a, 1.0);
  rim.position.set(-3, 1, -2); scene.add(rim);

  const builder = FASTENER_FACTORY[productId];
  const product = builder ? builder() : buildRavBolt();
  // Auto-fit: rough scale tuning
  product.scale.setScalar(1.05);
  scene.add(product);

  // Idle rotation — pauseable when card is offscreen
  let active = true;
  const obs = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
  }, { threshold: 0.05 });
  obs.observe(canvas);

  // Hover boost on parent card
  const card = canvas.closest('.product-card');
  let hover = 0;
  if (card) {
    card.addEventListener('mouseenter', () => hover = 1);
    card.addEventListener('mouseleave', () => hover = 0);
  }

  let raf = 0;
  const clock = new THREE.Clock();
  function render() {
    raf = requestAnimationFrame(render);
    const dt = Math.min(clock.getDelta(), 0.05);
    resizeRendererToDisplaySize(renderer, camera);
    if (active) {
      product.rotation.y += dt * (0.35 + hover * 0.7);
      product.rotation.x += dt * 0.05;
      renderer.render(scene, camera);
    }
  }
  render();

  return {
    renderer, scene, camera, product,
    dispose() {
      cancelAnimationFrame(raf);
      obs.disconnect();
      renderer.dispose();
    },
  };
}

// -----------------------------------------------------
// MODAL SCENE — full OrbitControls 360° viewer
// -----------------------------------------------------

export function createModalScene(canvas) {
  const renderer = makeRenderer(canvas, { antialias: true });
  renderer.setClearColor(0x07080b, 0);

  const scene = new THREE.Scene();
  scene.environment = getEnvMap(renderer);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0.4, 6);

  // Lighting
  scene.add(new THREE.AmbientLight(0xffffff, 0.28));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(4, 5, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a1a, 1.2);
  rim.position.set(-4, 1, -3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x6080ff, 0.4);
  fill.position.set(0, -3, 2); scene.add(fill);

  // Soft glow disc
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 64),
    new THREE.MeshBasicMaterial({
      color: 0xff7a1a, transparent: true, opacity: 0.10,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -2.0;
  scene.add(glow);

  // Orbit controls
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = 12;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.2;

  // Dynamically replaced model
  let current = null;
  const modelHolder = new THREE.Group();
  scene.add(modelHolder);

  function setProduct(productId) {
    if (current) {
      modelHolder.remove(current);
      current.traverse(o => o.geometry?.dispose?.());
    }
    const builder = FASTENER_FACTORY[productId] ?? buildRavBolt;
    current = builder();
    current.scale.setScalar(1.2);
    modelHolder.add(current);
    controls.reset();
    camera.position.set(0, 0.4, 6);
  }

  let raf = 0;
  let active = true;
  function render() {
    raf = requestAnimationFrame(render);
    if (!active) return;
    resizeRendererToDisplaySize(renderer, camera);
    controls.update();
    renderer.render(scene, camera);
  }
  render();

  return {
    renderer, scene, camera, controls, setProduct,
    pause()  { active = false; },
    resume() { active = true; },
    dispose() {
      cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
    },
  };
}
