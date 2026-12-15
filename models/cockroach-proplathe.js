// Cockroach with segmented body, six legs, antennae, and wings.
export function build(scene) {
  const bodyMat = new BABYLON.StandardMaterial('bodyMat', scene);
  bodyMat.diffuseColor = new BABYLON.Color3(0.32, 0.18, 0.09);
  bodyMat.specularColor = new BABYLON.Color3(0.18, 0.12, 0.08);

  const darkMat = new BABYLON.StandardMaterial('darkMat', scene);
  darkMat.diffuseColor = new BABYLON.Color3(0.14, 0.08, 0.05);

  const legMat = new BABYLON.StandardMaterial('legMat', scene);
  legMat.diffuseColor = new BABYLON.Color3(0.20, 0.11, 0.06);

  const wingMat = new BABYLON.StandardMaterial('wingMat', scene);
  wingMat.diffuseColor = new BABYLON.Color3(0.24, 0.14, 0.07);
  wingMat.alpha = 0.82;

  const eyeMat = new BABYLON.StandardMaterial('eyeMat', scene);
  eyeMat.diffuseColor = new BABYLON.Color3(0.03, 0.02, 0.02);

  return buildRig(scene, { bodyMat, darkMat, legMat, wingMat, eyeMat }).root;
}

// From the back of the abdomen to the front of the head, without the feelers.
export const LONG = 0.043;

export function buildRig(scene, { bodyMat, darkMat, legMat, wingMat, eyeMat }) {
  const root = new BABYLON.TransformNode('prop', scene);
  const body = new BABYLON.TransformNode('body', scene);
  body.parent = root;

  const legs = [];
  const antennae = [];

  function orient(node, dir) {
    const norm = dir.clone().normalize();
    const up = BABYLON.Vector3.Up();
    const dot = Math.max(-1, Math.min(1, BABYLON.Vector3.Dot(up, norm)));
    const angle = Math.acos(dot);
    let axis = BABYLON.Vector3.Cross(up, norm);
    if (axis.lengthSquared() < 1e-8) axis = new BABYLON.Vector3(1, 0, 0);
    node.rotationQuaternion = BABYLON.Quaternion.RotationAxis(axis.normalize(), angle);
  }

  function segment(parent, name, start, end, diameter, material) {
    const dir = end.subtract(start);
    const length = dir.length();
    if (length < 1e-6) return null;

    const mesh = BABYLON.MeshBuilder.CreateCylinder(
      name,
      { height: length, diameter, tessellation: 6 },
      scene
    );
    mesh.material = material;
    mesh.position = start.add(end).scale(0.5);
    orient(mesh, dir);
    mesh.parent = parent;
    return mesh;
  }

  const abdomen = BABYLON.MeshBuilder.CreateSphere(
    'abdomen',
    { diameterX: 0.018, diameterY: 0.012, diameterZ: 0.026, segments: 20 },
    scene
  );
  abdomen.material = bodyMat;
  abdomen.position.set(0, 0.009, -0.009);
  abdomen.parent = body;

  const thorax = BABYLON.MeshBuilder.CreateSphere(
    'thorax',
    { diameterX: 0.017, diameterY: 0.012, diameterZ: 0.015, segments: 20 },
    scene
  );
  thorax.material = bodyMat;
  thorax.position.set(0, 0.010, 0.005);
  thorax.parent = body;

  const pronotum = BABYLON.MeshBuilder.CreateSphere(
    'pronotum',
    { diameterX: 0.018, diameterY: 0.008, diameterZ: 0.012, segments: 20 },
    scene
  );
  pronotum.material = bodyMat;
  pronotum.position.set(0, 0.0135, 0.007);
  pronotum.parent = body;

  const head = BABYLON.MeshBuilder.CreateSphere(
    'head',
    { diameterX: 0.010, diameterY: 0.008, diameterZ: 0.010, segments: 16 },
    scene
  );
  head.material = darkMat;
  head.position.set(0, 0.009, 0.016);
  head.parent = body;

  const eyeL = BABYLON.MeshBuilder.CreateSphere(
    'eyeL',
    { diameter: 0.0025, segments: 10 },
    scene
  );
  eyeL.material = eyeMat;
  eyeL.position.set(-0.0042, 0.0015, 0.0035);
  eyeL.parent = head;

  const eyeR = BABYLON.MeshBuilder.CreateSphere(
    'eyeR',
    { diameter: 0.0025, segments: 10 },
    scene
  );
  eyeR.material = eyeMat;
  eyeR.position.set(0.0042, 0.0015, 0.0035);
  eyeR.parent = head;

  const wingL = BABYLON.MeshBuilder.CreateSphere(
    'wingL',
    { diameterX: 0.005, diameterY: 0.0012, diameterZ: 0.024, segments: 16 },
    scene
  );
  wingL.material = wingMat;
  wingL.position.set(-0.0045, 0.0145, -0.006);
  wingL.rotation.y = 0.06;
  wingL.parent = body;

  const wingR = BABYLON.MeshBuilder.CreateSphere(
    'wingR',
    { diameterX: 0.005, diameterY: 0.0012, diameterZ: 0.024, segments: 16 },
    scene
  );
  wingR.material = wingMat;
  wingR.position.set(0.0045, 0.0145, -0.006);
  wingR.rotation.y = -0.06;
  wingR.parent = body;

  function makeAntenna(side) {
    // Keep the model's resting angle on the base. The joint above it sweeps the whole feeler.
    const joint = new BABYLON.TransformNode(`antennaJoint${side}`, scene);
    joint.parent = head;
    joint.position.set(side * 0.003, 0.002, 0.004);
    antennae.push({ side, joint });

    const base = new BABYLON.TransformNode(`antennaBase${side}`, scene);
    base.parent = joint;
    orient(base, new BABYLON.Vector3(side * 0.35, 0.15, 1));

    const seg1 = BABYLON.MeshBuilder.CreateCylinder(
      `antenna1${side}`,
      { height: 0.012, diameter: 0.0005, tessellation: 6 },
      scene
    );
    seg1.material = legMat;
    seg1.position.y = 0.006;
    seg1.parent = base;

    const tip = new BABYLON.TransformNode(`antennaTip${side}`, scene);
    tip.parent = base;
    tip.position.y = 0.012;
    // The tip is relative to the already tilted base, whose local Y runs along the shaft.
    orient(tip, new BABYLON.Vector3(side * 0.12, 1, 0.18));

    const seg2 = BABYLON.MeshBuilder.CreateCylinder(
      `antenna2${side}`,
      { height: 0.010, diameter: 0.0004, tessellation: 6 },
      scene
    );
    seg2.material = legMat;
    seg2.position.y = 0.005;
    seg2.parent = tip;
  }

  makeAntenna(-1);
  makeAntenna(1);

  function makeLeg(side, z) {
    const leg = new BABYLON.TransformNode(`leg_${side}_${z}`, scene);
    leg.parent = body;
    leg.position.set(side * 0.008, 0.009, z);

    const baseYaw = z > 0.005 ? -side * 0.35 : z < -0.005 ? side * 0.35 : 0;
    leg.rotation.y = baseYaw;
    // Front and rear feet move together, with the middle foot on the opposite side.
    const group = Math.abs(z) < 0.005 ? -side : side;
    legs.push({ hip: leg, side, baseYaw, group });

    const origin = new BABYLON.Vector3(0, 0, 0);
    const coxaEnd = new BABYLON.Vector3(side * 0.006, -0.0015, 0);
    const femurEnd = new BABYLON.Vector3(side * 0.010, -0.0055, 0);
    const tibiaEnd = new BABYLON.Vector3(side * 0.014, -0.0086, 0);
    const footEnd = new BABYLON.Vector3(side * 0.016, -0.0086, 0.0015);

    segment(leg, `coxa_${side}_${z}`, origin, coxaEnd, 0.0012, legMat);
    segment(leg, `femur_${side}_${z}`, coxaEnd, femurEnd, 0.0010, legMat);
    segment(leg, `tibia_${side}_${z}`, femurEnd, tibiaEnd, 0.0008, legMat);
    segment(leg, `tarsus_${side}_${z}`, tibiaEnd, footEnd, 0.0006, legMat);
  }

  makeLeg(-1, 0.009);
  makeLeg(1, 0.009);
  makeLeg(-1, -0.001);
  makeLeg(1, -0.001);
  makeLeg(-1, -0.011);
  makeLeg(1, -0.011);

  segment(
    body,
    'cercusL',
    new BABYLON.Vector3(-0.004, 0.008, -0.021),
    new BABYLON.Vector3(-0.008, 0.006, -0.026),
    0.0006,
    legMat
  );

  segment(
    body,
    'cercusR',
    new BABYLON.Vector3(0.004, 0.008, -0.021),
    new BABYLON.Vector3(0.008, 0.006, -0.026),
    0.0006,
    legMat
  );

  return { root, legs, antennae };
}
