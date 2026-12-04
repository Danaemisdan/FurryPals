import * as THREE from 'three';
import { COAT_PALETTES, EYE_COLOR_OPTIONS, sanitizeCustomizationForSpecies } from './config.js';

function createToonGradientMap() {
  const data = new Uint8Array([
    155, 155, 165, 255,
    200, 200, 210, 255,
    235, 235, 240, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function createShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
  grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.40)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCurvedBeakGeometry() {
  const uSteps = 14;
  const rSteps = 18;
  const positions = [];
  const indices = [];

  // Quadratic Bezier centerline from embedded face base (z=9.2) curving into macaw hook (y=-3.3, z=12.9)
  const p0 = [0, -0.5, 9.2];
  const p1 = [0, -0.2, 13.4];
  const p2 = [0, -3.4, 12.7];

  for (let i = 0; i <= uSteps; i++) {
    const u = i / uSteps;
    const inv = 1 - u;
    const cy = inv * inv * p0[1] + 2 * inv * u * p1[1] + u * u * p2[1];
    const cz = inv * inv * p0[2] + 2 * inv * u * p1[2] + u * u * p2[2];

    const ty = 2 * inv * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
    const tz = 2 * inv * (p1[2] - p0[2]) + 2 * u * (p2[2] - p1[2]);
    const tLen = Math.hypot(ty, tz) || 1;
    // Outward normal in YZ plane perpendicular to tangent
    const ny = tz / tLen;
    const nz = -ty / tLen;

    const rx = 1.62 * Math.pow(1 - u, 0.72) + 0.14;
    const ry = 1.98 * Math.pow(1 - u, 0.76) + 0.14;

    for (let j = 0; j <= rSteps; j++) {
      const theta = (j / rSteps) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Slightly keel-tapered upper ridge vs flatter lower edge for authentic parrot bill shape
      const ridgeBoost = sinT > 0 ? 1.08 : 0.72;
      const px = cosT * rx;
      const py = cy + sinT * ry * ridgeBoost * ny;
      const pz = cz + sinT * ry * ridgeBoost * nz;
      positions.push(px, py, pz);
    }
  }

  const rowStride = rSteps + 1;
  for (let i = 0; i < uSteps; i++) {
    for (let j = 0; j < rSteps; j++) {
      const a = i * rowStride + j;
      const b = (i + 1) * rowStride + j;
      const c = (i + 1) * rowStride + (j + 1);
      const d = i * rowStride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function configurePetStage(renderer, scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene.add(new THREE.HemisphereLight(0xfffdf8, 0xcbd8eb, 1.48));
  const key = new THREE.DirectionalLight(0xfffcf5, 0.92);
  key.position.set(110, 195, 195);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xeef5ff, 0.56);
  fill.position.set(-145, 70, 145);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xfff0dd, 0.36);
  rim.position.set(-100, 120, -145);
  scene.add(rim);
}

export class PetRig {
  constructor() {
    this.gradientMap = createToonGradientMap();
    this.root = new THREE.Group();
    this.squashGroup = new THREE.Group();
    this.root.add(this.squashGroup);

    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 28),
      new THREE.MeshBasicMaterial({
        map: createShadowTexture(),
        color: 0x0b0e18,
        transparent: true,
        depthWrite: false
      })
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;

    this.parts = {};
    this.species = null;
    this.coat = null;
    this.hat = null;
    this.eyeColor = 'classic';
    this.customPrimary = '';
    this.customSecondary = '';

    this.blinkTimer = 2.4;
    this.blinkProgress = 0;
    this.animTime = 0;
    this.barkTimer = 0;
    this.spinTimer = 0;
    this.bonkTimer = 0;
    this.squashScale = new THREE.Vector3(1, 1, 1);
    this.squashVel = new THREE.Vector3(0, 0, 0);
  }

  _toonMat(color, roughness = 0.96, metalness = 0.0, matOpts = {}) {
    const rimStrength = matOpts.rim ?? this._surfaceProfile?.rim ?? 0.16;
    const grainAmp = matOpts.grain ?? this._surfaceProfile?.grain ?? 0.014;
    const edgeDef = matOpts.edgeDef ?? this._surfaceProfile?.edgeDef ?? 0.44;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: matOpts.roughness ?? roughness,
      metalness
    });
    if (rimStrength > 0 || grainAmp > 0 || edgeDef > 0) {
      mat.customProgramCacheKey = () => `cel-pixel-cartoon-v3-${rimStrength}-${grainAmp}-${edgeDef}`;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFurRim = { value: rimStrength };
        shader.uniforms.uGrainAmp = { value: grainAmp };
        shader.uniforms.uEdgeDef = { value: edgeDef };
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vPetLocalPos;'
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvPetLocalPos = position;'
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vPetLocalPos;\nuniform float uFurRim;\nuniform float uGrainAmp;\nuniform float uEdgeDef;'
          )
          .replace(
            '#include <dithering_fragment>',
            `
            vec3 nViewDir = normalize(vViewPosition);
            vec3 nNorm = normalize(vNormal);
            float ndotv = clamp(dot(nNorm, nViewDir), 0.0, 1.0);
            float invN = 1.0 - ndotv;

            // Subtle 2x2 screen-space pixel-art Bayer matrix for cozy pixel-cartoon texture
            vec2 pxCell = mod(floor(gl_FragCoord.xy * 0.5), 2.0);
            float bayer = (pxCell.x * 2.0 + pxCell.y * 3.0) * 0.25 - 0.375;

            // Crisp directional cartoon cel bands (separates wings, belly, cheeks cleanly!)
            float keyNdotL = dot(nNorm, normalize(vec3(0.42, 0.72, 0.56))) * 0.5 + 0.5;
            float ditheredLight = keyNdotL + bayer * 0.045;
            float celShade = mix(0.76, 1.06, smoothstep(0.32, 0.38, ditheredLight) * 0.55 + smoothstep(0.62, 0.70, ditheredLight) * 0.45);
            gl_FragColor.rgb *= mix(1.0, celShade, 0.68);

            // Warm sunlit highlight vs clean cool-lavender shadow tint
            float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
            vec3 coolShade = gl_FragColor.rgb * vec3(0.94, 0.96, 1.06);
            vec3 warmLit = gl_FragColor.rgb * vec3(1.04, 1.01, 0.97);
            gl_FragColor.rgb = mix(coolShade, warmLit, smoothstep(0.2, 0.78, luma));

            // Tactile fur nap + crisp micro-pixel stipple
            float furNap = sin(vPetLocalPos.x * 32.0 + cos(vPetLocalPos.y * 27.0))
                         * cos(vPetLocalPos.z * 29.0 + sin(vPetLocalPos.x * 21.0));
            gl_FragColor.rgb *= (1.0 + furNap * uGrainAmp + bayer * (uGrainAmp * 1.15));

            // Soft cartoon rim crescent inside contour + universal dark hue-matched outer ink contour
            float celRim = smoothstep(0.42, 0.58, invN) * (1.0 - smoothstep(0.64, 0.78, invN));
            vec3 rimColor = mix(gl_FragColor.rgb, vec3(1.0, 0.98, 0.94), 0.52);
            gl_FragColor.rgb += rimColor * (celRim * uFurRim);

            float outerInk = smoothstep(0.65, 0.89, invN);
            vec3 inkCol = mix(gl_FragColor.rgb * 0.44, vec3(0.08, 0.10, 0.16), 0.24);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, inkCol, outerInk * uEdgeDef);
            gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 0.99);
            #include <dithering_fragment>
            `
          );
      };
    }
    return mat;
  }

  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  setAppearance(species, coatId, hatId, opts = {}) {
    const clean = sanitizeCustomizationForSpecies({
      species,
      coat: coatId,
      hat: hatId,
      eyeColor: opts.eyeColor
    });
    const cleanSpecies = clean.species;
    const cleanCoat = clean.coat;
    const cleanHat = clean.hat;
    const eyeColor = clean.eyeColor;
    const customPrimary = '';
    const customSecondary = '';
    const needsRebuild =
      this.species !== cleanSpecies ||
      this.coat !== cleanCoat ||
      this.eyeColor !== eyeColor ||
      this.customPrimary !== customPrimary ||
      this.customSecondary !== customSecondary;

    this.species = cleanSpecies;
    this.coat = cleanCoat;
    this.eyeColor = eyeColor;
    this.customPrimary = customPrimary;
    this.customSecondary = customSecondary;

    if (needsRebuild) {
      this._rebuildBody(cleanSpecies, cleanCoat, { eyeColor, customPrimary, customSecondary });
    }
    if (needsRebuild || this.hat !== cleanHat) {
      this.hat = cleanHat;
      this._rebuildHat(cleanHat);
    }
  }

  _rebuildBody(species, coatId, opts = {}) {
    while (this.squashGroup.children.length > 0) {
      const child = this.squashGroup.children[0];
      this.squashGroup.remove(child);
      this._disposeGroup(child);
    }

    const basePalette = COAT_PALETTES[coatId] || COAT_PALETTES.cream;
    const palette = {
      ...basePalette,
      primary: opts.customPrimary || basePalette.primary,
      secondary: opts.customSecondary || basePalette.secondary
    };
    const eyePreset = EYE_COLOR_OPTIONS.find((e) => e.id === opts.eyeColor);
    const leftEyeColor = eyePreset?.left || palette.eye;
    const rightEyeColor = eyePreset?.right || palette.eye;

    const isCat = species === 'cat';
    const isDog = species === 'dog';
    const isShiba = species === 'shiba';
    const isBunny = species === 'bunny';
    const isHamster = species === 'hamster';
    const isCapy = species === 'capybara';
    const isParrot = species === 'parrot';
    const isFrog = species === 'frog';
    const isAxolotl = species === 'axolotl';
    const isPanda = species === 'panda';

    // Stylized cel-cartoon + subtle pixel-dither surface profile per animal class
    this._surfaceProfile = (isFrog || isAxolotl)
      ? { rim: 0.22, grain: 0.008, edgeDef: 0.36, roughness: 0.38 }
      : isParrot
        ? { rim: 0.18, grain: 0.014, edgeDef: 0.44, roughness: 0.78 }
        : { rim: 0.16, grain: 0.013, edgeDef: 0.42, roughness: 0.96 };

    const primaryMat = this._toonMat(palette.primary);
    const secondaryMat = this._toonMat(palette.secondary);
    const earInnerMat = this._toonMat(palette.earInner);
    const noseMat = this._toonMat(palette.nose, 0.32, 0.04, { rim: 0.12, grain: 0.0 });
    const blushMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(palette.blush),
      transparent: true,
      opacity: 0.72
    });
    const eyeMatLeft = new THREE.MeshBasicMaterial({ color: new THREE.Color(leftEyeColor) });
    const eyeMatRight = new THREE.MeshBasicMaterial({ color: new THREE.Color(rightEyeColor) });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x3b242b });

    const bodyGroup = new THREE.Group();
    this.squashGroup.add(bodyGroup);

    // Proportioned torso by species
    const pandaDarkMat = this._toonMat(coatId === 'panda_qinling' ? '#664938' : '#25272e');
    const torsoMat = isPanda ? this._toonMat(palette.primary || '#faf7f1') : primaryMat;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(10.8, 28, 22), torsoMat);
    if (isHamster) {
      // Compact low chubby crouched Syrian hamster body
      torso.scale.set(1.06, 0.9, 1.12);
      torso.position.set(0, 10.8, -0.2);
    } else if (isCapy) {
      torso.scale.set(1.06, 0.9, 1.24);
      torso.position.set(0, 13.4, -0.8);
    } else if (isParrot) {
      // Slimmer V-tapered macaw chest & keel silhouette (less round/egg-like!)
      torso.scale.set(0.64, 1.18, 0.78);
      torso.rotation.x = -0.24;
      torso.position.set(0, 14.2, -0.4);
    } else if (isFrog) {
      // Authentic sloped sitting tree frog torso
      torso.scale.set(0.88, 0.76, 1.18);
      torso.rotation.x = -0.34;
      torso.position.set(0, 10.6, 0.2);
    } else if (isAxolotl) {
      // Horizontal aquatic salamander torso
      torso.scale.set(0.84, 0.7, 1.44);
      torso.position.set(0, 8.2, 0.4);
    } else if (isPanda) {
      // Stocky, chubby standing Giant Panda bear barrel (NOT sitting on butt!)
      torso.scale.set(1.14, 0.96, 1.26);
      torso.rotation.x = 0.08;
      torso.position.set(0, 14.0, -0.4);
    } else if (isBunny) {
      torso.scale.set(0.96, 1.04, 1.1);
      torso.position.set(0, 12.6, -0.8);
    } else if (isCat) {
      torso.scale.set(0.86, 0.96, 1.16);
      torso.position.set(0, 15.8, -0.4);
    } else if (isDog || isShiba) {
      // Horizontal sleek dog/shiba torso stance
      torso.scale.set(0.84, 0.86, 1.32);
      torso.position.set(0, 14.2, -0.4);
    } else {
      torso.scale.set(0.95, 0.92, 0.98);
      torso.position.set(0, 12.5, 0);
    }
    bodyGroup.add(torso);

    // Organic neck/chest bridge so quadruped heads sit seamlessly into shoulders
    if (isCat || isDog || isShiba || isCapy || isPanda) {
      const neckBridge = new THREE.Mesh(
        new THREE.SphereGeometry(isPanda ? 8.2 : 6.8, 20, 16),
        torsoMat
      );
      neckBridge.scale.set(isPanda ? 1.04 : 0.86, 0.88, 0.94);
      neckBridge.position.set(0, isPanda ? 20.4 : isCapy ? 19.8 : (isDog || isShiba) ? 20.6 : 22.0, (isDog || isShiba) ? 4.4 : isPanda ? 3.2 : 2.2);
      bodyGroup.add(neckBridge);
    }

    // Soft belly / chest patch
    const torsoY = torso.position.y;
    if (!isAxolotl) {
      const belly = new THREE.Mesh(
        new THREE.SphereGeometry(7.6, 22, 18),
        isPanda ? this._toonMat('#f8f5ef') : secondaryMat
      );
      belly.scale.set(isParrot ? 0.68 : isFrog ? 0.86 : 0.78, isParrot ? 1.02 : 0.86, 0.5);
      belly.position.set(0, torsoY - (isParrot ? 0.2 : 0.8), isParrot ? 4.8 : isFrog ? 4.6 : 5.8);
      if (isFrog) belly.rotation.x = -0.3;
      bodyGroup.add(belly);
    }

    if (isPanda) {
      // Classic Giant Panda black/sepia shoulder cape wrapping over upper back and chest
      const saddle = new THREE.Mesh(new THREE.TorusGeometry(8.2, 2.9, 12, 26), pandaDarkMat);
      saddle.rotation.x = Math.PI / 2 - 0.14;
      saddle.scale.set(1.06, 0.96, 0.92);
      saddle.position.set(0, 18.8, 2.4);
      bodyGroup.add(saddle);
    }

    // Expressive puppy collar with gold tag!
    if (isDog) {
      const collarMat = this._toonMat('#e0445b', 0.45, 0.05, { rim: 0.15, grain: 0.0 });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(6.3, 1.05, 8, 22), collarMat);
      collar.rotation.x = Math.PI / 2 + 0.24;
      collar.position.set(0, 20.4, 3.8);
      bodyGroup.add(collar);
      const tag = new THREE.Mesh(new THREE.SphereGeometry(1.35, 10, 10), this._toonMat('#ffd154', 0.25, 0.3, { rim: 0.1, grain: 0.0 }));
      tag.position.set(0, 18.8, 9.8);
      bodyGroup.add(tag);
    }

    // Wings for parrot (long layered macaw wing capes folded along back flanks)
    this.parts.wings = [];
    if (isParrot) {
      const wingBlueMat = this._toonMat(palette.earInner || '#1d4ed8', 0.65);
      const wingGoldMat = this._toonMat(palette.secondary || '#eab308', 0.68);
      const wingGeo = new THREE.SphereGeometry(5.6, 18, 14);
      for (const sx of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(sx * 7.2, torsoY + 3.4, -2.2);
        wingPivot.rotation.x = -0.24;
        wingPivot.rotation.z = sx * 0.1;

        const shoulderCover = new THREE.Mesh(wingGeo.clone(), primaryMat);
        shoulderCover.scale.set(0.32, 1.35, 0.92);
        shoulderCover.position.set(sx * 0.8, -3.2, -0.4);
        wingPivot.add(shoulderCover);

        const midGold = new THREE.Mesh(wingGeo.clone(), wingGoldMat);
        midGold.scale.set(0.28, 1.05, 0.78);
        midGold.position.set(sx * 0.9, -5.8, -1.2);
        wingPivot.add(midGold);

        const tipCobalt = new THREE.Mesh(wingGeo.clone(), wingBlueMat);
        tipCobalt.scale.set(0.26, 1.45, 0.7);
        tipCobalt.position.set(sx * 0.7, -9.2, -2.4);
        wingPivot.add(tipCobalt);

        bodyGroup.add(wingPivot);
        this.parts.wings.push(wingPivot);
      }
      wingGeo.dispose();
    }

    // Species-tailored legs & paws
    this.parts.paws = {};
    const capyFootMat = this._toonMat(coatId === 'cream' ? '#8c6954' : palette.secondary);
    if (isParrot) {
      const birdFootMat = this._toonMat('#57534e', 0.78);
      for (const sx of [-1, 1]) {
        const key = sx < 0 ? 'pawBL' : 'pawBR';
        const legPivot = new THREE.Group();
        legPivot.position.set(sx * 3.4, 4.6, 0.8);

        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 2.8, 6, 8), birdFootMat);
        leg.position.set(0, -1.6, 0);
        legPivot.add(leg);

        // Two distinct forward gripping macaw toes
        for (const tx of [-0.65, 0.65]) {
          const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 2.0, 6, 8), birdFootMat);
          toe.rotation.x = Math.PI / 2;
          toe.rotation.z = tx * -0.3;
          toe.position.set(tx, -3.4, 1.4);
          legPivot.add(toe);
        }

        bodyGroup.add(legPivot);
        this.parts.paws[key] = legPivot;
      }
    } else if (isFrog) {
      // Authentic folded muscular amphibian hind legs + splayed front arms with sticky toe pads
      const toePadMat = secondaryMat;
      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 7.6, 11.2, 4.8);
        const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 6.2, 8, 10), primaryMat);
        forearm.rotation.z = sx * 0.36;
        forearm.rotation.x = -0.35;
        forearm.position.set(-sx * 0.8, -3.8, 1.2);
        armPivot.add(forearm);
        for (const td of [-0.9, 0, 0.9]) {
          const pad = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), toePadMat);
          pad.scale.set(1.0, 0.55, 1.3);
          pad.position.set(-sx * 1.8 + td, -7.2, 3.2);
          armPivot.add(pad);
        }
        bodyGroup.add(armPivot);
        this.parts.paws[sx < 0 ? 'pawFL' : 'pawFR'] = armPivot;

        const hindPivot = new THREE.Group();
        hindPivot.position.set(sx * 7.8, 6.2, -3.6);
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(2.5, 5.4, 8, 12), primaryMat);
        thigh.rotation.x = -0.95;
        thigh.rotation.z = sx * -0.28;
        thigh.position.set(sx * 1.4, -0.4, 1.8);
        hindPivot.add(thigh);

        const foot = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10), toePadMat);
        foot.scale.set(1.15, 0.38, 1.65);
        foot.position.set(sx * 2.2, -3.2, 4.4);
        hindPivot.add(foot);
        bodyGroup.add(hindPivot);
        this.parts.paws[sx < 0 ? 'pawBL' : 'pawBR'] = hindPivot;
      }
    } else if (isAxolotl) {
      // 4 short splayed aquatic salamander legs stepping out to sides
      for (const [key, sx, z] of [
        ['pawFL', -1, 5.6], ['pawFR', 1, 5.6],
        ['pawBL', -1, -5.8], ['pawBR', 1, -5.8]
      ]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(sx * 7.6, 5.8, z);
        const limb = new THREE.Mesh(new THREE.CapsuleGeometry(1.35, 3.8, 6, 8), primaryMat);
        limb.rotation.z = sx * 0.92;
        limb.position.set(sx * 1.8, -1.6, 0);
        legPivot.add(limb);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(1.85, 10, 8), primaryMat);
        foot.scale.set(1.2, 0.45, 1.35);
        foot.position.set(sx * 3.8, -3.2, 0.6);
        legPivot.add(foot);
        bodyGroup.add(legPivot);
        this.parts.paws[key] = legPivot;
      }
    } else if (isPanda) {
      // Real standing chubby Giant Panda bear legs: sculpted shoulders & haunches + chunky columns + broad bear paws!
      const shoulderGeo = new THREE.SphereGeometry(3.6, 16, 14);
      const colGeo = new THREE.CapsuleGeometry(2.65, 5.4, 10, 14);
      const pawPositions = [
        { key: 'pawFL', x: -6.0, y: 9.8, z: 5.5, isFront: true },
        { key: 'pawFR', x: 6.0, y: 9.8, z: 5.5, isFront: true },
        { key: 'pawBL', x: -6.3, y: 9.6, z: -5.2, isFront: false },
        { key: 'pawBR', x: 6.3, y: 9.6, z: -5.2, isFront: false }
      ];
      for (const p of pawPositions) {
        const legPivot = new THREE.Group();
        legPivot.position.set(p.x, p.y, p.z);

        const upperFlare = new THREE.Mesh(shoulderGeo.clone(), pandaDarkMat);
        upperFlare.scale.set(0.95, 1.15, p.isFront ? 1.08 : 1.24);
        upperFlare.position.set(0, -0.4, p.isFront ? 0.2 : -0.4);
        legPivot.add(upperFlare);

        const limbCol = new THREE.Mesh(colGeo.clone(), pandaDarkMat);
        limbCol.position.set(0, -4.1, 0);
        legPivot.add(limbCol);

        const pawFoot = new THREE.Mesh(new THREE.SphereGeometry(2.95, 14, 12), pandaDarkMat);
        pawFoot.scale.set(1.04, 0.72, 1.32);
        pawFoot.position.set(0, -p.y + 1.9, 1.0);
        legPivot.add(pawFoot);

        bodyGroup.add(legPivot);
        this.parts.paws[p.key] = legPivot;
      }
      shoulderGeo.dispose();
      colGeo.dispose();
    } else if (isBunny) {
      // Short tucked front arms on upper chest (held in front, NOT standing down like a dog!)
      const armGeo = new THREE.CapsuleGeometry(1.75, 3.6, 8, 12);
      for (const sx of [-1, 1]) {
        const key = sx < 0 ? 'pawFL' : 'pawFR';
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 4.5, 16.2, 6.8);
        armPivot.rotation.x = -0.85;
        armPivot.rotation.z = sx * -0.22;

        const armMesh = new THREE.Mesh(armGeo.clone(), primaryMat);
        armMesh.position.set(0, -1.8, 0);
        armPivot.add(armMesh);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(1.85, 12, 10), secondaryMat);
        tip.scale.set(0.95, 0.85, 1.15);
        tip.position.set(0, -3.7, 0.4);
        armPivot.add(tip);

        bodyGroup.add(armPivot);
        this.parts.paws[key] = armPivot;
      }
      armGeo.dispose();

      // Big crouched hind haunches + long flat forward bunny feet on ground (y = 0)
      const thighGeo = new THREE.SphereGeometry(4.4, 16, 14);
      const footGeo = new THREE.CapsuleGeometry(1.9, 4.4, 8, 12);
      for (const sx of [-1, 1]) {
        const key = sx < 0 ? 'pawBL' : 'pawBR';
        const legPivot = new THREE.Group();
        legPivot.position.set(sx * 6.4, 7.2, -1.4);

        const thigh = new THREE.Mesh(thighGeo.clone(), primaryMat);
        thigh.scale.set(0.78, 1.05, 1.18);
        thigh.position.set(0, 0, -0.4);
        legPivot.add(thigh);

        const foot = new THREE.Mesh(footGeo.clone(), secondaryMat);
        foot.rotation.x = Math.PI / 2;
        foot.scale.set(0.96, 1.0, 0.72);
        foot.position.set(0, -5.6, 2.8);
        legPivot.add(foot);

        bodyGroup.add(legPivot);
        this.parts.paws[key] = legPivot;
      }
      thighGeo.dispose();
      footGeo.dispose();
    } else {
      // Smooth continuous tapered quadruped limbs (zero glued-on upper egg seams!)
      const legCfg = isCat
        ? { len: 8.6, topRad: 2.55, botRad: 1.9, hipY: 9.6, x: 4.1, zF: 5.2, zB: -5.2 }
        : (isDog || isShiba)
          ? { len: 7.8, topRad: 2.5, botRad: 1.85, hipY: 8.8, x: 4.1, zF: 5.8, zB: -5.6 }
          : isCapy
            ? { len: 6.2, topRad: 2.65, botRad: 2.1, hipY: 7.4, x: 4.7, zF: 5.4, zB: -5.2 }
            : { len: 2.6, topRad: 1.85, botRad: 1.45, hipY: 3.4, x: 4.5, zF: 4.6, zB: -4.2 };

      const pawGeo = new THREE.CylinderGeometry(legCfg.topRad, legCfg.botRad, legCfg.len, 16);
      const hipCapGeo = new THREE.SphereGeometry(legCfg.topRad, 14, 12);
      const pawPositions = [
        { key: 'pawFL', x: -legCfg.x, y: legCfg.hipY, z: legCfg.zF },
        { key: 'pawFR', x: legCfg.x, y: legCfg.hipY, z: legCfg.zF },
        { key: 'pawBL', x: -legCfg.x - 0.15, y: legCfg.hipY, z: legCfg.zB },
        { key: 'pawBR', x: legCfg.x + 0.15, y: legCfg.hipY, z: legCfg.zB }
      ];
      for (const p of pawPositions) {
        const pawPivot = new THREE.Group();
        pawPivot.position.set(p.x, p.y, p.z);
        const pawMat = isHamster ? secondaryMat : primaryMat;

        const hipCap = new THREE.Mesh(hipCapGeo.clone(), pawMat);
        hipCap.position.set(0, 0.2, 0);
        pawPivot.add(hipCap);

        const pawMesh = new THREE.Mesh(pawGeo.clone(), pawMat);
        pawMesh.position.set(0, -(legCfg.len * 0.5) + 0.2, 0);
        pawPivot.add(pawMesh);

        const toe = new THREE.Mesh(
          new THREE.SphereGeometry(legCfg.botRad + 0.25, 12, 10),
          isCapy ? capyFootMat : (isHamster ? earInnerMat : secondaryMat)
        );
        toe.scale.set(1.02, 0.72, 1.32);
        toe.position.set(0, -p.y + 1.45, 0.85);
        pawPivot.add(toe);

        bodyGroup.add(pawPivot);
        this.parts.paws[p.key] = pawPivot;
      }
      pawGeo.dispose();
      hipCapGeo.dispose();
    }

    // Miniature 3D Keyboard prop (visible only while state === 'typing')
    const kbGroup = new THREE.Group();
    kbGroup.position.set(0, isCat || isDog || isShiba ? 11.4 : 9.2, 11.2);
    kbGroup.rotation.x = 0.24;
    kbGroup.visible = false;
    const kbBaseMat = this._toonMat('#272b38');
    const kbKeyMat = new THREE.MeshBasicMaterial({ color: 0xe2f3ff });
    const kbAccentMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const kbBase = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.35, 7.0), kbBaseMat);
    kbGroup.add(kbBase);
    const keyGeo = new THREE.BoxGeometry(1.7, 0.55, 1.35);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        const isAccent = (r === 2 && (c === 2 || c === 3)) || (r === 0 && c === 5);
        const key = new THREE.Mesh(keyGeo.clone(), isAccent ? kbAccentMat : kbKeyMat);
        key.position.set(-5.3 + c * 2.12, 0.82, -1.9 + r * 1.9);
        kbGroup.add(key);
      }
    }
    keyGeo.dispose();
    bodyGroup.add(kbGroup);
    this.parts.typingProp = kbGroup;

    // Proportioned Head
    const headGroup = new THREE.Group();
    const headY = isHamster ? 20.6 : isCapy ? 23.2 : isFrog ? 16.8 : isParrot ? 24.8 : isAxolotl ? 10.6 : isPanda ? 23.4 : isBunny ? 26.2 : (isDog || isShiba) ? 24.4 : 27.2;
    const headZ = isCapy ? 4.4 : isAxolotl ? 11.4 : isFrog ? 5.2 : isPanda ? 5.6 : (isDog || isShiba) ? 5.2 : isParrot ? 2.4 : 1.8;
    headGroup.position.set(0, headY, headZ);
    bodyGroup.add(headGroup);
    this.parts.head = headGroup;

    // Thinking 3-dots bubble above head (visible only while state === 'thinking')
    const thinkGroup = new THREE.Group();
    thinkGroup.position.set(0, isBunny ? 23.0 : 20.0, 2.2);
    thinkGroup.visible = false;
    const thinkPillMat = new THREE.MeshBasicMaterial({ color: 0x1e2230, transparent: true, opacity: 0.72 });
    const thinkPill = new THREE.Mesh(new THREE.CapsuleGeometry(2.8, 8.2, 6, 12), thinkPillMat);
    thinkPill.rotation.z = Math.PI / 2;
    thinkPill.scale.set(1.0, 1.0, 0.55);
    thinkGroup.add(thinkPill);
    const dotGeo = new THREE.SphereGeometry(1.35, 12, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    this.parts.thinkingDots = [];
    for (let i = 0; i < 3; i++) {
      const dot = new THREE.Mesh(dotGeo.clone(), dotMat);
      dot.position.set((i - 1) * 3.6, 0, 1.6);
      thinkGroup.add(dot);
      this.parts.thinkingDots.push(dot);
    }
    dotGeo.dispose();
    headGroup.add(thinkGroup);
    this.parts.thinkingGroup = thinkGroup;

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(12.2, 28, 22),
      isPanda ? torsoMat : primaryMat
    );
    if (isCapy) {
      headMesh.scale.set(0.96, 0.88, 1.12);
    } else if (isHamster) {
      headMesh.scale.set(1.16, 0.94, 0.96);
    } else if (isFrog) {
      // Broad tapered amphibian cranium sloping cleanly toward snout
      headMesh.scale.set(1.04, 0.64, 1.16);
    } else if (isAxolotl) {
      // Broad flat aquatic salamander head
      headMesh.scale.set(1.08, 0.66, 1.02);
    } else if (isParrot) {
      // Narrower sculpted oval macaw bird head (NOT wide round ball!)
      headMesh.scale.set(0.58, 0.72, 0.94);
    } else if (isPanda) {
      headMesh.scale.set(1.12, 0.92, 0.96);
    } else if (isBunny) {
      headMesh.scale.set(1.04, 0.94, 0.96);
    } else {
      headMesh.scale.set(1.08, 0.94, 0.98);
    }
    headGroup.add(headMesh);

    // Species muzzle, cheeks & signature features — exact Z surface bounds so faces NEVER clip!
    const darkFeatureMat = new THREE.MeshBasicMaterial({ color: 0x2a1d22 });
    if (isCapy) {
      // Iconic flat-faced toasted capybara rectangular pill snout
      const capySnoutMat = this._toonMat(coatId === 'cream' ? '#d8b496' : palette.secondary);
      const snout = new THREE.Mesh(new THREE.CapsuleGeometry(4.2, 3.0, 10, 16), capySnoutMat);
      snout.rotation.z = Math.PI / 2;
      snout.scale.set(0.95, 1.05, 0.72);
      snout.position.set(0, -1.8, 12.6);
      headGroup.add(snout);

      // Two cute dark nostril dots on front of snout (z > snout front ~15.6)
      const nostrilGeo = new THREE.SphereGeometry(0.62, 10, 8);
      for (const sx of [-1, 1]) {
        const nos = new THREE.Mesh(nostrilGeo.clone(), darkFeatureMat);
        nos.scale.set(0.85, 1.15, 0.5);
        nos.position.set(sx * 1.45, -0.4, 15.8);
        headGroup.add(nos);
      }
      nostrilGeo.dispose();
    } else if (isDog || isShiba) {
      if (isShiba) {
        // Tapered fox-wedge Shiba snout + soft sculpted Urajiro cheeks + cream brow beans
        const foxSnout = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 3.2, 4.4, 18), secondaryMat);
        foxSnout.rotation.x = Math.PI / 2;
        foxSnout.scale.set(1.04, 0.82, 1.0);
        foxSnout.position.set(0, -2.25, 11.45);
        headGroup.add(foxSnout);

        const cheekRuffGeo = new THREE.SphereGeometry(4.4, 16, 12);
        for (const sx of [-1, 1]) {
          const ruff = new THREE.Mesh(cheekRuffGeo.clone(), secondaryMat);
          ruff.scale.set(1.06, 0.72, 0.78);
          ruff.position.set(sx * 5.4, -3.3, 7.2);
          headGroup.add(ruff);
        }
        cheekRuffGeo.dispose();

        const jawCurve = new THREE.Mesh(new THREE.SphereGeometry(4.5, 18, 14), secondaryMat);
        jawCurve.scale.set(1.16, 0.58, 0.74);
        jawCurve.position.set(0, -4.05, 8.2);
        headGroup.add(jawCurve);

        const browGeo = new THREE.SphereGeometry(1.18, 10, 10);
        for (const sx of [-1, 1]) {
          const brow = new THREE.Mesh(browGeo.clone(), secondaryMat);
          brow.scale.set(1.1, 0.72, 0.48);
          brow.position.set(sx * 3.9, 2.85, 11.35);
          headGroup.add(brow);
        }
        browGeo.dispose();
      } else {
        // Soft rounded Puppy muzzle bridge + cream snout cushion + playful rosy tongue
        const pupSnout = new THREE.Mesh(new THREE.CapsuleGeometry(2.7, 2.2, 10, 16), secondaryMat);
        pupSnout.rotation.x = Math.PI / 2;
        pupSnout.scale.set(1.14, 0.86, 1.0);
        pupSnout.position.set(0, -2.35, 11.8);
        headGroup.add(pupSnout);

        const snoutBridge = new THREE.Mesh(new THREE.SphereGeometry(2.7, 16, 12), primaryMat);
        snoutBridge.scale.set(0.88, 0.82, 1.12);
        snoutBridge.position.set(0, -0.7, 10.7);
        headGroup.add(snoutBridge);

        const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.82, 0.9, 6, 8), earInnerMat);
        tongue.scale.set(1.0, 0.85, 0.45);
        tongue.rotation.x = -0.3;
        tongue.position.set(0.5, -3.9, 13.85);
        headGroup.add(tongue);
      }
    } else if (isHamster) {
      // Plump puffy cheek pouches + tiny cream hamster snout + mini teeth!
      const cheekGeo = new THREE.SphereGeometry(4.4, 18, 14);
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(cheekGeo.clone(), secondaryMat);
        cheek.scale.set(1.14, 0.88, 0.72);
        cheek.position.set(sx * 6.2, -2.5, 8.6);
        headGroup.add(cheek);
      }
      cheekGeo.dispose();

      const hamSnout = new THREE.Mesh(new THREE.SphereGeometry(3.1, 16, 12), secondaryMat);
      hamSnout.scale.set(1.06, 0.76, 0.72);
      hamSnout.position.set(0, -2.4, 10.8);
      headGroup.add(hamSnout);

      const tooth = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.55, 6, 8), catchlightMat);
      tooth.scale.set(1.2, 0.9, 0.5);
      tooth.position.set(0, -3.9, 12.35);
      headGroup.add(tooth);
    } else if (isBunny) {
      // Sculpted puffy bunny muzzle cheeks + two distinct buck teeth!
      const cheekMuzzle = new THREE.Mesh(new THREE.SphereGeometry(4.0, 16, 14), secondaryMat);
      cheekMuzzle.scale.set(1.22, 0.72, 0.5);
      cheekMuzzle.position.set(0, -3.1, 10.2);
      headGroup.add(cheekMuzzle);

      const cheekFluffGeo = new THREE.SphereGeometry(3.6, 14, 12);
      for (const sx of [-1, 1]) {
        const puff = new THREE.Mesh(cheekFluffGeo.clone(), primaryMat);
        puff.scale.set(1.05, 0.88, 0.72);
        puff.position.set(sx * 7.8, -3.2, 6.2);
        headGroup.add(puff);
      }
      cheekFluffGeo.dispose();

      // Two cute distinct rounded bunny buck teeth side-by-side!
      const toothGeo = new THREE.CapsuleGeometry(0.46, 0.72, 6, 8);
      for (const sx of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo.clone(), catchlightMat);
        tooth.scale.set(1.0, 1.0, 0.55);
        tooth.position.set(sx * 0.62, -4.65, 12.15);
        headGroup.add(tooth);
      }
      toothGeo.dispose();
    } else if (isParrot) {
      // Sleek Macaw profile: flush pale bare facial patch + smooth Bezier curved macaw bill + flush eyes!
      const cheekSkinMat = this._toonMat('#f2ece1', 0.82);
      const upperBeakColor = palette.nose || '#e0d6c2';
      const upperBeakMat = this._toonMat(upperBeakColor, 0.36, 0.06, { rim: 0.16, grain: 0.0 });
      const lowerBeakMat = this._toonMat('#242224', 0.44, 0.05, { rim: 0.12, grain: 0.0 });

      for (const sx of [-1, 1]) {
        const cheekPatch = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), cheekSkinMat);
        cheekPatch.scale.set(0.32, 0.64, 0.92);
        cheekPatch.position.set(sx * 5.6, 0.75, 5.75);
        headGroup.add(cheekPatch);
      }

      const upperBeak = new THREE.Mesh(createCurvedBeakGeometry(), upperBeakMat);
      headGroup.add(upperBeak);

      const lowerMandible = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 12), lowerBeakMat);
      lowerMandible.scale.set(0.76, 0.56, 1.02);
      lowerMandible.position.set(0, -2.15, 10.65);
      headGroup.add(lowerMandible);
    } else if (isFrog) {
      // Subtle lower frog throat/jaw & natural closed snout line (NO cartoon U-circle!)
      const throat = new THREE.Mesh(new THREE.SphereGeometry(7.2, 18, 14), secondaryMat);
      throat.scale.set(1.12, 0.48, 0.96);
      throat.position.set(0, -3.6, 2.2);
      headGroup.add(throat);

      const mouthLine = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.24, 6, 20, Math.PI * 0.72), darkFeatureMat);
      mouthLine.rotation.x = Math.PI / 2 + 0.1;
      mouthLine.rotation.z = -Math.PI * 0.86;
      mouthLine.position.set(0, -1.4, 8.8);
      headGroup.add(mouthLine);
    } else if (isAxolotl) {
      const throat = new THREE.Mesh(new THREE.SphereGeometry(7.4, 16, 12), secondaryMat);
      throat.scale.set(1.16, 0.45, 0.88);
      throat.position.set(0, -2.8, 1.6);
      headGroup.add(throat);

      const smile = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.22, 6, 18, Math.PI * 0.65), mouthMat);
      smile.rotation.x = Math.PI / 2 + 0.14;
      smile.rotation.z = -Math.PI * 0.82;
      smile.position.set(0, -1.6, 7.8);
      headGroup.add(smile);
    } else if (isPanda) {
      // Soft plush Giant Panda cream muzzle + slanted cozy charcoal eye patches
      const bearMuzzle = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 14), this._toonMat('#fdfbf7'));
      bearMuzzle.scale.set(1.08, 0.76, 0.84);
      bearMuzzle.position.set(0, -2.55, 10.65);
      headGroup.add(bearMuzzle);

      const patchGeo = new THREE.SphereGeometry(3.6, 18, 14);
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(patchGeo.clone(), pandaDarkMat);
        p.scale.set(0.92, 1.18, 0.34);
        p.rotation.z = sx * -0.38;
        p.position.set(sx * 4.85, 0.85, 10.65);
        headGroup.add(p);
      }
      patchGeo.dispose();
    } else {
      const cheekMuzzle = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 14), secondaryMat);
      cheekMuzzle.scale.set(1.16, 0.72, 0.48);
      cheekMuzzle.position.set(0, -3.3, 10.1);
      headGroup.add(cheekMuzzle);
    }

    // Natural realistic animal eyes per species (side-set bird eyes for Parrot, golden horizontal slit eyes for Frog!)
    this.parts.eyes = [];
    const eyeGeo = new THREE.SphereGeometry(isParrot ? 1.55 : isAxolotl ? 1.35 : isFrog ? 2.15 : 1.9, 18, 14);
    const frogRidgeGeo = new THREE.SphereGeometry(3.3, 18, 14);
    const catchGeo = new THREE.SphereGeometry(isParrot || isAxolotl ? 0.48 : 0.62, 10, 10);
    const capyEyeGeo = new THREE.CapsuleGeometry(0.55, 2.5, 6, 8);
    const frogIrisMat = this._toonMat(opts.eyeColor && opts.eyeColor !== 'classic' ? leftEyeColor : '#c78926', 0.25);

    for (const sx of [-1, 1]) {
      const activeEyeMat = sx < 0 ? eyeMatLeft : eyeMatRight;
      const eyePivot = new THREE.Group();
      if (isCapy) {
        eyePivot.position.set(sx * 5.2, 2.0, 13.3);
        const chillEye = new THREE.Mesh(capyEyeGeo.clone(), opts.eyeColor && opts.eyeColor !== 'classic' ? activeEyeMat : darkFeatureMat);
        chillEye.rotation.z = Math.PI / 2 + sx * -0.14;
        chillEye.scale.set(1.0, 1.0, 0.55);
        eyePivot.add(chillEye);
      } else if (isParrot) {
        // Seated proudly along the bare white facial patch so front and 3/4 angles stay clean
        eyePivot.position.set(sx * 5.9, 1.15, 6.2);
        const irisRing = new THREE.Mesh(new THREE.SphereGeometry(1.38, 16, 12), this._toonMat('#e0c879', 0.35, 0.02, { rim: 0.1, grain: 0.0, edgeDef: 0.2 }));
        irisRing.scale.set(0.45, 0.92, 0.92);
        eyePivot.add(irisRing);

        const eyeMesh = new THREE.Mesh(eyeGeo.clone(), activeEyeMat);
        eyeMesh.scale.set(0.42, 0.68, 0.68);
        eyeMesh.position.set(sx * 0.34, 0, 0.28);
        eyePivot.add(eyeMesh);

        const catchMesh = new THREE.Mesh(catchGeo.clone(), catchlightMat);
        catchMesh.position.set(sx * 0.68, 0.32, 0.52);
        eyePivot.add(catchMesh);
      } else if (isFrog) {
        // Tree frog lateral eye ridges with amber-gold iris & realistic dark horizontal pupil!
        const ridge = new THREE.Mesh(frogRidgeGeo.clone(), primaryMat);
        ridge.scale.set(0.92, 0.88, 1.04);
        ridge.position.set(sx * 5.5, 5.2, 4.6);
        headGroup.add(ridge);

        eyePivot.position.set(sx * 6.0, 5.4, 6.4);
        const eyeball = new THREE.Mesh(eyeGeo.clone(), frogIrisMat);
        eyeball.scale.set(0.95, 0.9, 0.76);
        eyePivot.add(eyeball);

        const slitPupil = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.72, 0.85), darkFeatureMat);
        slitPupil.position.set(sx * 0.25, 0.05, 1.18);
        eyePivot.add(slitPupil);

        const catchMesh = new THREE.Mesh(catchGeo.clone(), catchlightMat);
        catchMesh.position.set(-0.45, 0.65, 1.48);
        eyePivot.add(catchMesh);
      } else if (isPanda) {
        // Sweet glossy button Panda eyes inside soft patches (zero eerie eye rings!)
        eyePivot.position.set(sx * 4.8, 0.95, 12.15);
        const buttonMat = (opts.eyeColor && opts.eyeColor !== 'classic')
          ? activeEyeMat
          : new THREE.MeshBasicMaterial({ color: 0x07080b });
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), buttonMat);
        pupil.scale.set(0.96, 1.04, 0.45);
        eyePivot.add(pupil);

        const catchMesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 10), catchlightMat);
        catchMesh.position.set(-0.46, 0.56, 0.78);
        eyePivot.add(catchMesh);

        const microCatch = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), catchlightMat);
        microCatch.position.set(0.45, -0.45, 0.78);
        eyePivot.add(microCatch);
      } else {
        const eyeX = isAxolotl ? sx * 6.4 : sx * 4.9;
        const eyeY = isAxolotl ? 0.8 : 0.0;
        const eyeZ = isAxolotl ? 11.35 : 11.7;
        eyePivot.position.set(eyeX, eyeY, eyeZ);

        const eyeMesh = new THREE.Mesh(eyeGeo.clone(), activeEyeMat);
        eyeMesh.scale.set(0.92, 1.02, 0.6);
        eyePivot.add(eyeMesh);

        const catchMesh = new THREE.Mesh(catchGeo.clone(), catchlightMat);
        catchMesh.position.set(-0.45, 0.58, 0.95);
        eyePivot.add(catchMesh);
      }

      headGroup.add(eyePivot);
      this.parts.eyes.push(eyePivot);
    }
    eyeGeo.dispose();
    frogRidgeGeo.dispose();
    catchGeo.dispose();
    capyEyeGeo.dispose();

    // Subtle soft cheek warmth only on stylized mammals (not glowing stickers on frogs/parrots!)
    if (!isParrot && !isFrog) {
      const blushGeo = new THREE.SphereGeometry(1.65, 14, 10);
      for (const sx of [-1, 1]) {
        const blush = new THREE.Mesh(blushGeo.clone(), blushMat);
        blush.scale.set(1.15, 0.62, 0.3);
        blush.position.set(sx * (isAxolotl ? 7.6 : 7.5), isCapy ? -0.8 : -2.6, isCapy ? 11.8 : isAxolotl ? 8.2 : 10.6);
        headGroup.add(blush);
      }
      blushGeo.dispose();
    }

    // Crisp visible nose (except capybara, parrot beak, frog, axolotl)
    if (!isCapy && !isParrot && !isFrog && !isAxolotl) {
      const activeNoseMat = (isDog || isShiba || isPanda) ? darkFeatureMat : noseMat;
      const noseZ = isPanda ? 14.0 : isShiba ? 13.85 : isDog ? 14.4 : isHamster ? 12.8 : 12.4;
      const noseY = isPanda ? -1.45 : isShiba ? -1.45 : isDog ? -1.35 : isHamster ? -1.6 : -2.1;
      const nose = new THREE.Mesh(new THREE.SphereGeometry((isDog || isShiba || isPanda) ? 1.28 : 1.12, 12, 10), activeNoseMat);
      nose.scale.set(1.32, 0.85, 0.7);
      nose.position.set(0, noseY, noseZ);
      headGroup.add(nose);
    }

    if (!isParrot && !isFrog && !isAxolotl) {
      const mouthZ = isCapy ? 15.65 : isPanda ? 13.85 : isShiba ? 13.5 : isDog ? 14.0 : 12.15;
      const mouthY = isCapy ? -2.8 : isPanda ? -3.35 : isShiba ? -3.45 : isDog ? -3.55 : -3.8;
      const cuteMouthMat = new THREE.MeshBasicMaterial({ color: 0x5c3640 });
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 10), cuteMouthMat);
      mouth.scale.set(1.15, 0.18, 0.45);
      mouth.position.set(0, mouthY, mouthZ);
      headGroup.add(mouth);
      this.parts.mouth = mouth;
    } else {
      this.parts.mouth = null;
    }

    // Ears by species
    this.parts.ears = [];
    this.parts.floppyEars = false;
    if (isBunny) {
      // Real sculpted teardrop/paddle bunny ears (slim stalk -> lush rounded paddle -> gentle cute lop tip!)
      const stalkGeo = new THREE.CapsuleGeometry(1.4, 3.2, 6, 10);
      const bladeGeo = new THREE.SphereGeometry(3.2, 16, 14);
      const innerGeo = new THREE.SphereGeometry(2.1, 14, 12);
      for (const sx of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(sx * 4.4, 9.4, -0.4);
        earPivot.rotation.z = -sx * 0.24;
        earPivot.rotation.x = 0.1;

        const stalk = new THREE.Mesh(stalkGeo.clone(), primaryMat);
        stalk.scale.set(0.95, 1.0, 0.65);
        stalk.position.set(0, 2.2, 0);
        earPivot.add(stalk);

        const bladeGroup = new THREE.Group();
        bladeGroup.position.set(0, 6.2, 0);
        // Subtle natural bunny curve on right ear tip!
        if (sx > 0) {
          bladeGroup.rotation.z = -0.26;
          bladeGroup.rotation.x = 0.28;
        }
        const blade = new THREE.Mesh(bladeGeo.clone(), primaryMat);
        blade.scale.set(0.88, 2.05, 0.38);
        bladeGroup.add(blade);

        const inner = new THREE.Mesh(innerGeo.clone(), earInnerMat);
        inner.scale.set(0.76, 1.85, 0.24);
        inner.position.set(0, -0.2, 0.68);
        bladeGroup.add(inner);

        earPivot.add(bladeGroup);
        headGroup.add(earPivot);
        this.parts.ears.push(earPivot);
      }
      stalkGeo.dispose();
      bladeGeo.dispose();
      innerGeo.dispose();
    } else if (isDog) {
      // Prominent floppy puppy ears seated cleanly outside the cheeks so both ears silhouette nicely!
      this.parts.floppyEars = true;
      const earGeo = new THREE.CapsuleGeometry(2.85, 6.4, 8, 14);
      const earColor = coatId === 'golden_pup'
        ? '#be762e'
        : coatId === 'cream'
          ? '#d6a980'
          : palette.secondary;
      const earMat = this._toonMat(earColor);
      for (const sx of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(sx * 12.1, 5.4, 2.3);
        earPivot.rotation.z = sx * 0.28;
        earPivot.rotation.y = sx * 0.2;
        earPivot.rotation.x = 0.16;

        const earMesh = new THREE.Mesh(earGeo.clone(), earMat);
        earMesh.scale.set(0.95, 1.0, 0.56);
        earMesh.position.set(0, -3.7, 0);
        earPivot.add(earMesh);

        headGroup.add(earPivot);
        this.parts.ears.push(earPivot);
      }
      earGeo.dispose();
    } else if (isParrot) {
      // Soft swept 2-feather tuft curving backward from top of head
      const crestMat = this._toonMat(palette.secondary);
      const crestGeo = new THREE.SphereGeometry(2.2, 12, 10);
      for (const [dx, dy, dz, rx, rz] of [[-0.9, 10.2, -1.6, -0.45, 0.25], [0.8, 9.6, -2.4, -0.55, -0.22]]) {
        const feather = new THREE.Mesh(crestGeo.clone(), dx < 0 ? earInnerMat : crestMat);
        feather.scale.set(0.58, 1.45, 0.85);
        feather.position.set(dx, dy, dz);
        feather.rotation.x = rx;
        feather.rotation.z = rz;
        headGroup.add(feather);
      }
      crestGeo.dispose();
    } else if (isAxolotl) {
      // Organic curving external gill stalks with feathery filament barbs arching back along sides of neck!
      const gillMat = this._toonMat(palette.earInner || '#c85a72', 0.65);
      const stalkGeo = new THREE.CapsuleGeometry(0.45, 5.4, 6, 8);
      const barbGeo = new THREE.CapsuleGeometry(0.24, 1.7, 4, 6);
      for (const sx of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(sx * 11.4, 0.6, -1.6);
        for (const [ang, dy] of [[0.52, 2.8], [0.06, 0.1], [-0.4, -2.5]]) {
          const gillBranch = new THREE.Group();
          gillBranch.position.set(0, dy, 0);
          gillBranch.rotation.z = sx * ang;
          gillBranch.rotation.y = sx * -0.45;

          const stem = new THREE.Mesh(stalkGeo.clone(), gillMat);
          stem.rotation.z = Math.PI / 2;
          stem.position.set(sx * 2.4, 0, 0);
          gillBranch.add(stem);

          for (const bx of [1.4, 2.7, 4.0]) {
            const barb = new THREE.Mesh(barbGeo.clone(), gillMat);
            barb.rotation.z = sx * -0.25;
            barb.position.set(sx * bx, 0.85, 0);
            gillBranch.add(barb);
          }
          earPivot.add(gillBranch);
        }
        headGroup.add(earPivot);
        this.parts.ears.push(earPivot);
      }
      stalkGeo.dispose();
      barbGeo.dispose();
    } else if (isFrog) {
      // No outer ears (eye domes define silhouette)
    } else if (isHamster || isCapy || isPanda) {
      // Small rounded ears
      const earGeo = new THREE.SphereGeometry(isHamster ? 3.1 : isPanda ? 3.9 : 2.6, 14, 12);
      const innerGeo = new THREE.SphereGeometry(isHamster ? 1.85 : 1.75, 12, 10);
      for (const sx of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(
          sx * (isCapy ? 7.8 : isPanda ? 8.8 : 8.2),
          isCapy ? 8.2 : isPanda ? 9.2 : 8.6,
          isCapy ? -1.8 : -0.4
        );
        const outer = new THREE.Mesh(earGeo.clone(), isCapy ? capyFootMat : isPanda ? pandaDarkMat : primaryMat);
        outer.scale.set(1.0, 1.0, 0.52);
        earPivot.add(outer);

        const inner = new THREE.Mesh(innerGeo.clone(), isCapy ? darkFeatureMat : earInnerMat);
        inner.scale.set(1.0, 1.0, 0.35);
        inner.position.set(0, 0, 0.85);
        earPivot.add(inner);

        headGroup.add(earPivot);
        this.parts.ears.push(earPivot);
      }
      earGeo.dispose();
      innerGeo.dispose();
    } else {
      // Cat or Shiba pointed ears
      const earHeight = species === 'cat' ? 7.6 : 6.4;
      const earRadius = species === 'cat' ? 4.3 : 4.0;
      const earGeo = new THREE.ConeGeometry(earRadius, earHeight, 12);
      const innerGeo = new THREE.ConeGeometry(earRadius * 0.58, earHeight * 0.66, 10);
      for (const sx of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(sx * 6.8, 8.4, 0.2);
        earPivot.rotation.z = -sx * (species === 'cat' ? 0.34 : 0.42);
        earPivot.rotation.x = species === 'shiba' ? 0.22 : 0.08;

        const outer = new THREE.Mesh(earGeo.clone(), primaryMat);
        outer.scale.set(1.0, 1.0, 0.62);
        outer.position.set(0, earHeight * 0.42, 0);
        earPivot.add(outer);

        const inner = new THREE.Mesh(innerGeo.clone(), earInnerMat);
        inner.scale.set(1.0, 1.0, 0.45);
        inner.position.set(0, earHeight * 0.36, 1.1);
        earPivot.add(inner);

        headGroup.add(earPivot);
        this.parts.ears.push(earPivot);
      }
      earGeo.dispose();
      innerGeo.dispose();
    }

    // Whiskers for cat & hamster
    if (species === 'cat' || isHamster) {
      const wMat = new THREE.MeshBasicMaterial({ color: coatId === 'void' ? 0x9aa0b8 : 0x5c4b51 });
      const wGeo = new THREE.CapsuleGeometry(0.24, isHamster ? 2.6 : 3.8, 4, 6);
      for (const sx of [-1, 1]) {
        for (const dy of [-0.6, 0.5]) {
          const w = new THREE.Mesh(wGeo.clone(), wMat);
          w.rotation.z = Math.PI / 2 + sx * dy * 0.22;
          w.position.set(sx * (isHamster ? 11.4 : 10.6), -2.5 + dy * 1.4, 7.6);
          headGroup.add(w);
        }
      }
      wGeo.dispose();
    }

    // Tail by species
    this.parts.tailSegments = [];
    if (isBunny) {
      // Neat centered soft cotton pom-pom tail (clean single round puff, zero lumps!)
      const puffPivot = new THREE.Group();
      puffPivot.position.set(0, 7.4, -10.8);
      const mainCotton = new THREE.Mesh(new THREE.SphereGeometry(3.1, 20, 16), secondaryMat);
      mainCotton.scale.set(0.96, 1.0, 0.88);
      puffPivot.add(mainCotton);
      bodyGroup.add(puffPivot);
      this.parts.tailSegments.push(puffPivot);
    } else if (isParrot) {
      // Real long tapered macaw tail extending gracefully down behind perch
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 8.8, -7.8);
      const featherGeo = new THREE.CapsuleGeometry(1.25, 11.5, 6, 10);
      const mats = [primaryMat, this._toonMat(palette.earInner || '#1d4ed8', 0.65), primaryMat];
      for (let i = -1; i <= 1; i++) {
        const f = new THREE.Mesh(featherGeo.clone(), mats[i + 1]);
        f.scale.set(0.82, 1.0, 0.34);
        f.rotation.x = -0.34;
        f.rotation.z = i * 0.14;
        f.position.set(i * 1.35, -4.6, -2.0);
        tailPivot.add(f);
      }
      featherGeo.dispose();
      bodyGroup.add(tailPivot);
      this.parts.tailSegments.push(tailPivot);
    } else if (isAxolotl) {
      // Tapered aquatic salamander tail with delicate translucent fin crest extending backward
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 8.0, -11.8);
      const finMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette.earInner || palette.primary),
        transparent: true,
        opacity: 0.78,
        roughness: 0.55
      });
      const baseTail = new THREE.Mesh(new THREE.CapsuleGeometry(2.6, 10.4, 8, 12), primaryMat);
      baseTail.rotation.x = Math.PI / 2 - 0.12;
      baseTail.scale.set(0.75, 1.0, 0.92);
      baseTail.position.set(0, -0.4, -5.0);
      tailPivot.add(baseTail);

      const dorsalFin = new THREE.Mesh(new THREE.SphereGeometry(5.8, 16, 12), finMat);
      dorsalFin.scale.set(0.18, 0.68, 1.9);
      dorsalFin.position.set(0, 1.4, -5.8);
      tailPivot.add(dorsalFin);
      bodyGroup.add(tailPivot);
      this.parts.tailSegments.push(tailPivot);
    } else if (isHamster || isPanda) {
      const puffPivot = new THREE.Group();
      puffPivot.position.set(0, isPanda ? 12.6 : 9.4, isPanda ? -12.8 : -10.5);
      const puffMat = isPanda ? torsoMat : secondaryMat;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(isPanda ? 2.7 : 2.6, 14, 12), puffMat);
      puffPivot.add(puff);
      bodyGroup.add(puffPivot);
      this.parts.tailSegments.push(puffPivot);
    } else if (isFrog) {
      // Frogs have sleek tailless silhouettes
    } else if (isShiba) {
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 16.0, -9.4);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.0, 2.2, 10, 18, Math.PI * 1.35), primaryMat);
      ring.rotation.y = Math.PI / 2;
      ring.rotation.z = 0.4;
      ring.position.set(0, 3.2, -1.8);
      tailPivot.add(ring);
      bodyGroup.add(tailPivot);
      this.parts.tailSegments.push(tailPivot);
    } else if (isDog) {
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 13.8, -9.8);
      tailPivot.rotation.x = -0.65;
      const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(2.1, 6.2, 8, 12), primaryMat);
      tailMesh.position.set(0, 3.2, 0);
      tailPivot.add(tailMesh);
      bodyGroup.add(tailPivot);
      this.parts.tailSegments.push(tailPivot);
    } else if (!isCapy) {
      let parent = bodyGroup;
      const segGeo = new THREE.CapsuleGeometry(1.75, 4.4, 6, 10);
      for (let i = 0; i < 3; i++) {
        const segPivot = new THREE.Group();
        segPivot.position.set(0, i === 0 ? (isCat ? 14.2 : 10.2) : 4.5, i === 0 ? -9.2 : 0);
        segPivot.rotation.x = i === 0 ? -0.85 : 0.35;
        const segMesh = new THREE.Mesh(segGeo.clone(), primaryMat);
        segMesh.position.set(0, 2.2, 0);
        segPivot.add(segMesh);
        parent.add(segPivot);
        this.parts.tailSegments.push(segPivot);
        parent = segPivot;
      }
      segGeo.dispose();
    }

    const hatAnchor = new THREE.Group();
    headGroup.add(hatAnchor);
    this.parts.hatAnchor = hatAnchor;
    this.parts.bodyGroup = bodyGroup;
  }

  _rebuildHat(hatId) {
    const anchor = this.parts.hatAnchor;
    if (!anchor) return;
    while (anchor.children.length > 0) {
      const child = anchor.children[0];
      anchor.remove(child);
      this._disposeGroup(child);
    }
    this.parts.hatBob = null;

    if (!hatId || hatId === 'none') return;

    const isParrot = this.species === 'parrot';
    const isFrog = this.species === 'frog';
    const isAxolotl = this.species === 'axolotl';
    const isCapy = this.species === 'capybara';
    const headTopY = isParrot ? 8.6 : (isFrog || isAxolotl) ? 7.8 : 11.4;
    const hatScale = isParrot ? 0.64 : (isFrog || isAxolotl) ? 0.78 : 1.0;

    if (hatId === 'tie') {
      const tieGroup = new THREE.Group();
      tieGroup.position.set(0, isParrot ? -9.2 : isFrog ? -7.2 : -10.5, isParrot ? 7.6 : 9.8);
      tieGroup.scale.setScalar(isParrot ? 0.72 : isFrog ? 0.8 : 1.0);
      const redMat = this._toonMat('#e0445b');
      const knot = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 10), redMat);
      knot.scale.set(1.1, 0.8, 0.7);
      tieGroup.add(knot);

      const blade = new THREE.Mesh(new THREE.ConeGeometry(2.1, 7.2, 4), redMat);
      blade.rotation.x = Math.PI;
      blade.rotation.y = Math.PI / 4;
      blade.scale.set(0.95, 1.0, 0.35);
      blade.position.set(0, -4.2, 0.2);
      tieGroup.add(blade);
      anchor.add(tieGroup);
      this.parts.hatBob = tieGroup;
      return;
    }

    if (hatId === 'headphones') {
      const bandMat = this._toonMat('#353b4c');
      const cupMat = this._toonMat('#6dd5c7');
      const group = new THREE.Group();
      const band = new THREE.Mesh(new THREE.TorusGeometry(13.0, 1.3, 10, 28, Math.PI), bandMat);
      band.position.set(0, 0.5, 0);
      group.add(band);

      const cupGeo = new THREE.CylinderGeometry(3.8, 3.8, 2.8, 16);
      for (const sx of [-1, 1]) {
        const cup = new THREE.Mesh(cupGeo.clone(), cupMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx * 13.4, 0.2, 0.4);
        group.add(cup);
      }
      cupGeo.dispose();
      anchor.add(group);
      return;
    }

    if (hatId === 'beanie') {
      const knitMat = this._toonMat('#ff7a6b');
      const rimMat = this._toonMat('#ffd6cd');
      const group = new THREE.Group();
      group.position.set(0, 8.6, -1.2);
      group.rotation.x = -0.22;

      group.add(new THREE.Mesh(new THREE.SphereGeometry(7.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), knitMat));
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(6.8, 1.6, 10, 24), rimMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = 0.4;
      group.add(cuff);

      const pom = new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 10), rimMat);
      pom.position.set(0, 8.2, 0);
      group.add(pom);
      anchor.add(group);
      this.parts.hatBob = pom;
      return;
    }

    if (hatId === 'glasses' || hatId === 'shades') {
      const isShades = hatId === 'shades';
      const frameMat = this._toonMat('#1c1e26');
      const lensMat = isShades
        ? new THREE.MeshBasicMaterial({ color: 0x161822 })
        : new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.35 });
      const group = new THREE.Group();
      group.position.set(0, isCapy ? 1.8 : -0.6, isCapy ? 14.0 : 12.2);

      const ringGeo = new THREE.TorusGeometry(3.2, isShades ? 0.65 : 0.42, 8, 20);
      const lensGeo = new THREE.CircleGeometry(3.0, 18);
      for (const sx of [-1, 1]) {
        const offset = sx * (isCapy ? 5.3 : 4.9);
        const ring = new THREE.Mesh(ringGeo.clone(), frameMat);
        ring.position.set(offset, 0, 0);
        group.add(ring);
        const lens = new THREE.Mesh(lensGeo.clone(), lensMat);
        lens.position.set(offset, 0, -0.05);
        group.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 3.6, 4, 6), frameMat);
      bridge.rotation.z = Math.PI / 2;
      bridge.position.set(0, 0.3, 0);
      group.add(bridge);
      ringGeo.dispose();
      lensGeo.dispose();
      anchor.add(group);
      return;
    }

    if (hatId === 'crown') {
      const goldMat = this._toonMat('#ffd154');
      const gemMat = this._toonMat('#ff5f87');
      const group = new THREE.Group();
      group.position.set(0, headTopY, isParrot ? 0.2 : 0.8);
      group.scale.setScalar(hatScale);
      group.rotation.z = -0.1;

      group.add(new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.6, 3.2, 6), goldMat));
      const pointGeo = new THREE.ConeGeometry(1.3, 3.2, 8);
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const pt = new THREE.Mesh(pointGeo.clone(), goldMat);
        pt.position.set(Math.cos(angle) * 3.1, 2.5, Math.sin(angle) * 3.1);
        group.add(pt);
      }
      pointGeo.dispose();
      const gem = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), gemMat);
      gem.position.set(0, 0.2, 3.8);
      group.add(gem);
      anchor.add(group);
      this.parts.hatBob = group;
      return;
    }

    if (hatId === 'yuzu') {
      const orangeMat = this._toonMat('#ffa126');
      const leafMat = this._toonMat('#4eb862');
      const group = new THREE.Group();
      group.position.set(0, headTopY + 0.2, 0.4);
      group.scale.setScalar(hatScale);

      const fruit = new THREE.Mesh(new THREE.SphereGeometry(3.8, 18, 14), orangeMat);
      fruit.scale.set(1.08, 0.9, 1.08);
      group.add(fruit);

      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8), leafMat);
      leaf.scale.set(1.3, 0.35, 0.65);
      leaf.rotation.z = 0.45;
      leaf.position.set(1.4, 3.6, 0);
      group.add(leaf);
      anchor.add(group);
      this.parts.hatBob = group;
      return;
    }

    if (hatId === 'wizard') {
      const hatMat = this._toonMat('#312e81');
      const bandMat = this._toonMat('#fbbf24');
      const group = new THREE.Group();
      group.position.set(0, headTopY, -0.4);
      group.scale.setScalar(isParrot ? 0.56 : 1.0);
      group.rotation.z = -0.08;
      group.rotation.x = -0.14;

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(11.0, 11.2, 0.9, 24), hatMat);
      group.add(brim);

      const band = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.9, 8, 22), bandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.8;
      group.add(band);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(6.2, 12.6, 18), hatMat);
      cone.position.set(0, 6.6, -0.4);
      cone.rotation.z = 0.14;
      group.add(cone);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), bandMat);
      star.position.set(0, 1.4, 6.2);
      group.add(star);

      anchor.add(group);
      this.parts.hatBob = group;
      return;
    }

    if (hatId === 'halo') {
      const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      const group = new THREE.Group();
      group.position.set(0, headTopY + 4.8, 0);
      group.scale.setScalar(isParrot ? 0.72 : 1.0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.85, 10, 28), haloMat);
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      anchor.add(group);
      this.parts.hatBob = group;
      return;
    }

    if (hatId === 'sprout') {
      const stemMat = this._toonMat('#22c55e');
      const group = new THREE.Group();
      group.position.set(0, headTopY - 0.3, 0.4);
      group.scale.setScalar(hatScale);
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 3.8, 6, 8), stemMat);
      stem.position.y = 2.0;
      group.add(stem);
      for (const sx of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), stemMat);
        leaf.scale.set(1.35, 0.35, 0.72);
        leaf.rotation.z = -sx * 0.45;
        leaf.position.set(sx * 2.2, 4.2, 0);
        group.add(leaf);
      }
      anchor.add(group);
      this.parts.hatBob = group;
      return;
    }

    if (hatId === 'bandana') {
      const bandMat = this._toonMat('#ef4444');
      const group = new THREE.Group();
      if (isParrot) {
        // Snug explorer scarf around the slim parrot neck rather than poking out past shoulders!
        group.position.set(0, -8.6, 0.2);
        group.scale.set(0.46, 0.46, 0.54);
      } else {
        group.position.set(0, 4.8, 0.4);
      }
      const strap = new THREE.Mesh(new THREE.TorusGeometry(11.4, 1.35, 8, 28), bandMat);
      strap.rotation.x = Math.PI / 2 - 0.12;
      group.add(strap);
      for (const sx of [-1, 1]) {
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 4.6, 6, 8), bandMat);
        tail.position.set(sx * 2.4, -1.6, -12.6);
        tail.rotation.z = sx * 0.52;
        tail.rotation.x = -0.35;
        group.add(tail);
      }
      anchor.add(group);
      this.parts.hatBob = group;
    }
  }

  triggerSquash(sx, sy, sz) {
    this.squashScale.set(sx, sy, sz);
  }

  triggerBark(duration = 0.55) {
    this.barkTimer = Math.max(this.barkTimer, duration);
  }

  triggerSpin(duration = 0.65) {
    this.spinTimer = Math.max(this.spinTimer, duration);
  }

  triggerBonk(duration = 0.95) {
    this.bonkTimer = Math.max(this.bonkTimer, duration);
    this.spinTimer = Math.max(this.spinTimer, duration);
  }

  update(dt, state, speed, lookYaw = 0, lookPitch = 0) {
    if (!Number.isFinite(lookYaw)) lookYaw = 0;
    if (!Number.isFinite(lookPitch)) lookPitch = 0;
    this.animTime += dt;
    const t = this.animTime;
    if (this.bonkTimer > 0) this.bonkTimer = Math.max(0, this.bonkTimer - dt);

    // Spring-back squash & stretch
    const stiffness = 140;
    const damping = 16;
    for (const axis of ['x', 'y', 'z']) {
      const diff = 1 - this.squashScale[axis];
      this.squashVel[axis] = (this.squashVel[axis] + diff * stiffness * dt) * Math.exp(-damping * dt);
      this.squashScale[axis] += this.squashVel[axis] * dt;
    }
    this.squashGroup.scale.copy(this.squashScale);

    // Toggle typing keyboard & thinking 3-dots props
    if (this.parts.typingProp) {
      this.parts.typingProp.visible = state === 'typing';
      if (state === 'typing') {
        const baseY = this.species === 'cat' ? 11.4 : 8.6;
        this.parts.typingProp.position.y = baseY + Math.sin(t * 28) * 0.3;
      }
    }
    if (this.parts.thinkingGroup) {
      this.parts.thinkingGroup.visible = state === 'thinking';
      if (state === 'thinking' && this.parts.thinkingDots) {
        this.parts.thinkingDots.forEach((dot, idx) => {
          const wave = Math.max(0, Math.sin(t * 7.2 - idx * 0.9));
          dot.position.y = wave * 2.2;
          const s = 0.82 + wave * 0.35;
          dot.scale.set(s, s, s);
        });
      }
    }

    // Random blinking (wide startled eyes during head bonk!)
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 9;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.0 + Math.random() * 3.0;
      }
    }
    const blinkScale = state === 'sleep'
      ? 0.12
      : (this.bonkTimer > 0 ? 1.18 : (this.blinkProgress > 0 ? Math.max(0.1, 1 - Math.sin(this.blinkProgress)) : 1));
    for (const eye of this.parts.eyes || []) {
      eye.scale.y = blinkScale;
    }

    // Talking / barking mouth bob & reactive head gaze
    if (this.barkTimer > 0) {
      this.barkTimer -= dt;
      const open = 0.18 + Math.abs(Math.sin(t * 24)) * 0.36;
      if (this.parts.mouth) this.parts.mouth.scale.set(1.08, open, 0.5);
      if (this.parts.head) this.parts.head.rotation.x = -0.08 * Math.abs(Math.sin(t * 24));
    } else {
      if (this.parts.mouth) this.parts.mouth.scale.set(1.0, this.bonkTimer > 0 ? 0.38 : 0.16, 0.45);
      if (this.parts.head) {
        const clampedPitch = THREE.MathUtils.clamp(lookPitch, -0.14, 0.3);
        const targetX = state === 'sleep'
          ? 0.25
          : state === 'typing'
            ? 0.2 + Math.sin(t * 14) * 0.05
            : state === 'thinking'
              ? -0.08 + Math.sin(t * 2.4) * 0.04
              : (clampedPitch + Math.sin(t * 2.2) * 0.03);
        this.parts.head.rotation.x += (targetX - this.parts.head.rotation.x) * Math.min(1, dt * 10);
      }
    }

    if (this.parts.head) {
      const canLook = state === 'idle' || state === 'sit' || state === 'walk';
      const targetY = canLook ? THREE.MathUtils.clamp(lookYaw * 0.72, -0.45, 0.45) : 0;
      const targetZ = this.bonkTimer > 0
        ? Math.sin(t * 18) * 0.24
        : state === 'thinking'
          ? 0.18
          : (canLook ? THREE.MathUtils.clamp(lookYaw * 0.16, -0.16, 0.16) : 0);
      this.parts.head.rotation.y += (targetY - this.parts.head.rotation.y) * Math.min(1, dt * 8);
      this.parts.head.rotation.z += (targetZ - this.parts.head.rotation.z) * Math.min(1, dt * 8);
    }

    // Body & limb poses (yaw stays strictly within +-90 deg so pet never turns its back to viewer!)
    const body = this.parts.bodyGroup;
    const paws = this.parts.paws || {};
    if (body) {
      if (this.spinTimer > 0) {
        this.spinTimer -= dt;
        // Snappy playful shimmy/twirl capped under +-55 deg so face always stays visible!
        body.rotation.y = Math.sin(t * 20) * 0.95;
      } else if (state !== 'celebrate') {
        body.rotation.y *= 0.85;
      }

      if (state === 'typing') {
        body.position.y = Math.sin(t * 10) * 0.4;
        body.rotation.x = 0.14;
        body.rotation.z = Math.sin(t * 14) * 0.03;
        if (paws.pawFL) { paws.pawFL.rotation.x = -1.05 + Math.sin(t * 28) * 0.34; paws.pawFL.rotation.z = 0.08; }
        if (paws.pawFR) { paws.pawFR.rotation.x = -1.05 - Math.sin(t * 28) * 0.34; paws.pawFR.rotation.z = -0.08; }
        if (paws.pawBL) paws.pawBL.rotation.x = 0.12;
        if (paws.pawBR) paws.pawBR.rotation.x = 0.12;
      } else if (state === 'thinking') {
        body.position.y = Math.sin(t * 2.4) * 0.6;
        body.rotation.z = 0.06;
        body.rotation.x = -0.04;
        if (paws.pawFL) { paws.pawFL.rotation.x = 0; paws.pawFL.rotation.z = 0; }
        if (paws.pawFR) { paws.pawFR.rotation.x = -1.32 + Math.sin(t * 3.2) * 0.06; paws.pawFR.rotation.z = 0.32; }
        if (paws.pawBL) paws.pawBL.rotation.x = 0;
        if (paws.pawBR) paws.pawBR.rotation.x = 0;
      } else if (state === 'sit' || state === 'sleep') {
        const isBunnySpecies = this.species === 'bunny';
        body.position.y += (-2.2 - body.position.y) * Math.min(1, dt * 10);
        body.rotation.z *= 0.85;
        body.rotation.x *= 0.85;
        if (isBunnySpecies) {
          if (paws.pawFL) { paws.pawFL.rotation.x = -0.85; paws.pawFL.rotation.z = 0.22; }
          if (paws.pawFR) { paws.pawFR.rotation.x = -0.85; paws.pawFR.rotation.z = -0.22; }
          if (paws.pawBL) { paws.pawBL.rotation.x = 0; paws.pawBL.rotation.z = 0; }
          if (paws.pawBR) { paws.pawBR.rotation.x = 0; paws.pawBR.rotation.z = 0; }
        } else {
          for (const p of Object.values(paws)) { p.rotation.z = 0; }
        }
      } else if (state === 'walk') {
        const isBunnySpecies = this.species === 'bunny';
        const isPandaSpecies = this.species === 'panda';
        const stride = t * (isBunnySpecies ? 11 : isPandaSpecies ? 10.5 : 15);
        body.position.y = Math.abs(Math.sin(stride)) * (isBunnySpecies ? 4.4 : isPandaSpecies ? 2.0 : 2.8);
        body.rotation.z = isBunnySpecies ? 0 : Math.sin(stride) * (isPandaSpecies ? 0.09 : 0.08);
        body.rotation.x = isBunnySpecies ? Math.sin(stride) * 0.14 : body.rotation.x * 0.85;
        if (isBunnySpecies) {
          if (paws.pawFL) { paws.pawFL.rotation.x = -0.78 + Math.sin(stride) * 0.25; paws.pawFL.rotation.z = 0.22; }
          if (paws.pawFR) { paws.pawFR.rotation.x = -0.78 + Math.sin(stride) * 0.25; paws.pawFR.rotation.z = -0.22; }
          if (paws.pawBL) { paws.pawBL.rotation.x = Math.sin(stride) * 0.52; paws.pawBL.rotation.z = 0; }
          if (paws.pawBR) { paws.pawBR.rotation.x = Math.sin(stride) * 0.52; paws.pawBR.rotation.z = 0; }
        } else {
          const swingAmp = isPandaSpecies ? 0.56 : 0.72;
          for (const p of Object.values(paws)) p.rotation.z = 0;
          if (paws.pawFL) paws.pawFL.rotation.x = Math.sin(stride) * swingAmp;
          if (paws.pawBR) paws.pawBR.rotation.x = Math.sin(stride) * swingAmp;
          if (paws.pawFR) paws.pawFR.rotation.x = -Math.sin(stride) * swingAmp;
          if (paws.pawBL) paws.pawBL.rotation.x = -Math.sin(stride) * swingAmp;
        }
      } else if (state === 'fall') {
        // Cute mid-air flailing & dizzy wobble (more frantic when bonked!)
        const flail = t * (this.bonkTimer > 0 ? 30 : 24);
        body.position.y = 0;
        body.rotation.z = Math.sin(t * 13) * (this.bonkTimer > 0 ? 0.28 : 0.16);
        body.rotation.x = this.bonkTimer > 0 ? -0.18 : 0.16;
        for (const p of Object.values(paws)) p.rotation.z = 0;
        if (paws.pawFL) paws.pawFL.rotation.x = -0.8 + Math.sin(flail) * 0.55;
        if (paws.pawFR) paws.pawFR.rotation.x = -0.8 - Math.sin(flail) * 0.55;
        if (paws.pawBL) paws.pawBL.rotation.x = 0.45 - Math.sin(flail) * 0.4;
        if (paws.pawBR) paws.pawBR.rotation.x = 0.45 + Math.sin(flail) * 0.4;
      } else if (state === 'jump') {
        const isBunnySpecies = this.species === 'bunny';
        body.position.y = 0;
        body.rotation.z = 0;
        body.rotation.x *= 0.85;
        if (isBunnySpecies) {
          if (paws.pawFL) { paws.pawFL.rotation.x = -1.05; paws.pawFL.rotation.z = 0.22; }
          if (paws.pawFR) { paws.pawFR.rotation.x = -1.05; paws.pawFR.rotation.z = -0.22; }
          if (paws.pawBL) { paws.pawBL.rotation.x = 0.65; paws.pawBL.rotation.z = 0; }
          if (paws.pawBR) { paws.pawBR.rotation.x = 0.65; paws.pawBR.rotation.z = 0; }
        } else {
          for (const p of Object.values(paws)) { p.rotation.x = 0.58; p.rotation.z = 0; }
        }
      } else if (state === 'celebrate') {
        body.position.y = Math.abs(Math.sin(t * 10)) * 5;
        body.rotation.y = Math.sin(t * 11) * 0.85;
        body.rotation.x *= 0.85;
        for (const p of Object.values(paws)) p.rotation.z = 0;
        if (paws.pawFL) paws.pawFL.rotation.x = -1.1 + Math.sin(t * 16) * 0.4;
        if (paws.pawFR) paws.pawFR.rotation.x = -1.1 - Math.sin(t * 16) * 0.4;
      } else {
        const isBunnySpecies = this.species === 'bunny';
        body.position.y = Math.sin(t * 2.4) * 0.7;
        body.rotation.z *= 0.88;
        body.rotation.x *= 0.88;
        if (isBunnySpecies) {
          const armX = -0.85 + Math.sin(t * 2.4) * 0.06;
          const armZ = 0.22;
          const alpha = Math.min(1, dt * 10);
          if (paws.pawFL) {
            paws.pawFL.rotation.x += (armX - paws.pawFL.rotation.x) * alpha;
            paws.pawFL.rotation.z += (armZ - paws.pawFL.rotation.z) * alpha;
          }
          if (paws.pawFR) {
            paws.pawFR.rotation.x += (armX - paws.pawFR.rotation.x) * alpha;
            paws.pawFR.rotation.z += (-armZ - paws.pawFR.rotation.z) * alpha;
          }
          if (paws.pawBL) { paws.pawBL.rotation.x += (0 - paws.pawBL.rotation.x) * alpha; paws.pawBL.rotation.z = 0; }
          if (paws.pawBR) { paws.pawBR.rotation.x += (0 - paws.pawBR.rotation.x) * alpha; paws.pawBR.rotation.z = 0; }
        } else {
          for (const p of Object.values(paws)) {
            p.rotation.x += (0 - p.rotation.x) * Math.min(1, dt * 10);
            p.rotation.z += (0 - p.rotation.z) * Math.min(1, dt * 10);
          }
        }
      }
    }

    const tailFreq = state === 'walk' || state === 'celebrate' ? 9.5 : 3.2;
    const tailAmp = state === 'celebrate' ? 0.5 : 0.25;
    (this.parts.tailSegments || []).forEach((seg, idx) => {
      seg.rotation.z = Math.sin(t * tailFreq - idx * 0.7) * tailAmp;
    });

    (this.parts.ears || []).forEach((ear, idx) => {
      const sign = idx === 0 ? -1 : 1;
      if (this.parts.floppyEars) {
        const flap = state === 'jump' || state === 'walk' ? Math.sin(t * 15) * 0.22 : Math.sin(t * 2.6) * 0.035;
        ear.rotation.z = sign * (0.28 + Math.abs(flap));
      } else {
        const baseZ = -sign * (this.species === 'bunny' ? 0.24 : this.species === 'cat' ? 0.34 : 0.42);
        const wiggle = state === 'jump' ? -sign * 0.16 : Math.sin(t * 3.1 + idx) * 0.03;
        ear.rotation.z = baseZ + wiggle;
      }
    });

    if (this.parts.wings?.length) {
      const flapFreq = state === 'jump' || state === 'celebrate' || state === 'fall' ? 16 : 3.2;
      const flapAmp = state === 'jump' || state === 'celebrate' || state === 'fall' ? 0.58 : 0.1;
      this.parts.wings.forEach((wing, idx) => {
        const sx = idx === 0 ? -1 : 1;
        wing.rotation.z = sx * (0.18 + Math.abs(Math.sin(t * flapFreq)) * flapAmp);
      });
    }

    if (this.parts.hatBob) {
      this.parts.hatBob.rotation.z = Math.sin(t * 5.2) * 0.08 + THREE.MathUtils.clamp(speed * 0.0005, -0.15, 0.15);
    }
  }
}
