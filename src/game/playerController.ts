import * as THREE from 'three';

export interface PlayerRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  jetpackMesh: THREE.Group;
  jetFlameLeft: THREE.Mesh;
  jetFlameRight: THREE.Mesh;
  superJumpRing: THREE.Mesh;
  setAnimationState: (
    time: number,
    horizSpeed: number,
    grounded: boolean,
    tumble: number,
    shieldActive: boolean,
    jetpackActive: boolean,
    superJumpActive: boolean
  ) => void;
}

/**
 * Low-poly "Şantiye Ustası" karakteri:
 * Sarı baret + baret lambası, kalın bıyık, fosforlu iş yeleği, iş botları,
 * Çelik kalkan kubbesi ve Jetpack sırt çantası.
 */
export function createSantiyeUstasiRig(): PlayerRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xfef08a,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.12 });
  const mustacheMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.95 });

  // Gövde (iş yeleği)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.48), vestMat);
  torso.position.y = 0.08;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Reflektör şeritleri
  const ref1 = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.11, 0.5), stripeMat);
  ref1.position.y = -0.05;
  const ref2 = ref1.clone();
  ref2.position.y = 0.22;
  bodyGroup.add(ref1, ref2);

  // Kafa
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.56), skinMat);
  head.position.y = 0.82;
  head.castShadow = true;
  bodyGroup.add(head);

  // Gözler
  const eyeGeo = new THREE.BoxGeometry(0.09, 0.09, 0.06);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.14, 0.87, -0.28);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.14;
  bodyGroup.add(leftEye, rightEye);

  // Klasik Pala Bıyık!
  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.12), mustacheMat);
  mustache.position.set(0, 0.72, -0.29);
  bodyGroup.add(mustache);

  // Sarı Baret
  const helmetDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.39, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmetDome.position.set(0, 1.03, 0);
  helmetDome.castShadow = true;
  const helmetBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.07, 14), helmetMat);
  helmetBrim.position.set(0, 1.04, -0.04);
  const headlamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.11, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.4 })
  );
  headlamp.position.set(0, 1.18, -0.34);
  bodyGroup.add(helmetDome, helmetBrim, headlamp);

  // Kollar
  const armGeo = new THREE.BoxGeometry(0.22, 0.62, 0.24);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.52, 0.12, 0);
  leftArm.castShadow = true;
  const rightArm = leftArm.clone();
  rightArm.position.x = 0.52;
  bodyGroup.add(leftArm, rightArm);

  // Bacaklar + botlar
  const legGeo = new THREE.BoxGeometry(0.26, 0.55, 0.28);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.2, -0.6, 0);
  leftLeg.castShadow = true;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.36), bootMat);
  bootL.position.set(0, -0.28, -0.05);
  leftLeg.add(bootL);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.2, -0.6, 0);
  rightLeg.castShadow = true;
  const bootR = bootL.clone();
  rightLeg.add(bootR);
  bodyGroup.add(leftLeg, rightLeg);

  // Jetpack sırt çantası
  const jetpackMesh = new THREE.Group();
  const jpMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 });
  const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.62, 10), jpMat);
  tankL.position.set(-0.18, 0.12, 0.34);
  const tankR = tankL.clone();
  tankR.position.x = 0.18;
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  const jetFlameLeft = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.65, 8), flameMat);
  jetFlameLeft.rotation.x = Math.PI;
  jetFlameLeft.position.set(-0.18, -0.45, 0.34);
  const jetFlameRight = jetFlameLeft.clone();
  jetFlameRight.position.x = 0.18;
  jetpackMesh.add(tankL, tankR, jetFlameLeft, jetFlameRight);
  jetpackMesh.visible = false;
  bodyGroup.add(jetpackMesh);

  // Çelik Kalkan kubbesi
  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.38, 1),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      wireframe: false,
      depthWrite: false,
    })
  );
  const shieldWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.4, 1),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true, transparent: true, opacity: 0.55 })
  );
  shieldMesh.add(shieldWire);
  shieldMesh.position.y = 0.18;
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // Süper zıplama halkası
  const superJumpRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.85 })
  );
  superJumpRing.rotation.x = Math.PI / 2;
  superJumpRing.position.y = -0.82;
  superJumpRing.visible = false;
  group.add(superJumpRing);

  const setAnimationState: PlayerRig['setAnimationState'] = (
    time,
    horizSpeed,
    grounded,
    tumble,
    shieldActive,
    jetpackActive,
    superJumpActive
  ) => {
    const moving = horizSpeed > 0.35 && grounded;
    const swing = moving ? Math.sin(time * 13) * Math.min(0.85, horizSpeed * 0.13) : 0;

    if (!grounded && !jetpackActive) {
      leftLeg.rotation.x = 0.45;
      rightLeg.rotation.x = -0.45;
      leftArm.rotation.x = -0.9;
      rightArm.rotation.x = -0.9;
    } else {
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.9;
      rightArm.rotation.x = swing * 0.9;
    }

    // Savrulma (tumble) animasyonu
    if (tumble > 0.01) {
      bodyGroup.rotation.x = Math.sin(time * 18) * tumble * 0.95;
      bodyGroup.rotation.z = Math.cos(time * 15) * tumble * 0.8;
    } else {
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, 0, 0.18);
      bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, 0, 0.18);
    }

    shieldMesh.visible = shieldActive;
    if (shieldActive) {
      shieldMesh.rotation.y += 0.025;
      const pulse = 1 + Math.sin(time * 6) * 0.04;
      shieldMesh.scale.setScalar(pulse);
    }

    jetpackMesh.visible = jetpackActive;
    if (jetpackActive) {
      const f = 0.7 + Math.sin(time * 40) * 0.3;
      jetFlameLeft.scale.set(1, f, 1);
      jetFlameRight.scale.set(1, f * 0.92, 1);
    }

    superJumpRing.visible = superJumpActive;
    if (superJumpActive) {
      const s = 0.95 + Math.sin(time * 10) * 0.12;
      superJumpRing.scale.setScalar(s);
    }
  };

  return {
    group,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    shieldMesh,
    jetpackMesh,
    jetFlameLeft,
    jetFlameRight,
    superJumpRing,
    setAnimationState,
  };
}
