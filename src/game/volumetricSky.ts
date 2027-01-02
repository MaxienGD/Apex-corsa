import * as THREE from 'three';

export interface VolumetricSkyOptions {
  topColor: THREE.Color;
  bottomColor: THREE.Color;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  cloudOpacity: number;
  cloudSteps?: number;
  cloudQuality?: 0 | 1 | 2;
  isSoftwareGl?: boolean;
}

export interface SkyUniformSet {
  topColor: { value: THREE.Color };
  bottomColor: { value: THREE.Color };
  sunDir: { value: THREE.Vector3 };
  sunColor: { value: THREE.Color };
  cloudOpacity: { value: number };
  time: { value: number };
  sunbreak: { value: number };
  cloudSteps: { value: number };
  cloudQuality: { value: number };
}

/**
 * Creates a real-time raymarched volumetric cloud sky dome material.
 * Preserves the exact uniform API expected by RaceEngine while delivering
 * perspective-correct 3D FBM cumulus clouds, Beer-Lambert self-shadowing,
 * Henyey-Greenstein silver linings, and horizon aerial perspective.
 */
export function createVolumetricSkyMaterial(opts: VolumetricSkyOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: opts.topColor.clone() },
      bottomColor: { value: opts.bottomColor.clone() },
      sunDir: { value: opts.sunDir.clone().normalize() },
      sunColor: { value: opts.sunColor.clone() },
      cloudOpacity: { value: opts.cloudOpacity },
      time: { value: 0 },
      sunbreak: { value: 0 },
      cloudSteps: { value: opts.cloudSteps ?? (opts.isSoftwareGl ? 5.0 : 6.0) },
      cloudQuality: { value: opts.cloudQuality ?? (opts.isSoftwareGl ? 0.0 : 1.0) },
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
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float cloudOpacity;
      uniform float time;
      uniform float sunbreak;
      uniform float cloudSteps;
      uniform float cloudQuality;

      varying vec3 vWorldDir;

      // Fast deterministic hash & quintic value noise (zero texture lookups, crisp across GPUs)
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i);
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }

      // Adaptive FBM: 2 octaves (1GI-2GI), 3 octaves (3GI-4GI), 4 octaves (5GI Ultra)
      float fbm3(vec3 p) {
        float val = 0.0;
        float amp = 0.56;
        val += amp * noise3(p);
        p = p * 2.04 + vec3(13.7, -7.3, 9.1);
        amp *= 0.5;
        val += amp * noise3(p);
        if (cloudQuality > 0.5) {
          p = p * 2.09 + vec3(-4.2, 11.4, -6.5);
          amp *= 0.5;
          val += amp * noise3(p);
          if (cloudQuality > 1.5) {
            p = p * 2.13 + vec3(8.5, 3.1, -12.3);
            amp *= 0.5;
            val += amp * noise3(p);
          }
        }
        return val;
      }

      // Cloud slab density with flat cumulus base and puffy anvil/dome tops
      float sampleCloudDensity(vec3 p, float coverage, float windTime) {
        // Height fraction within slab [0..1]
        float h = clamp((p.y - 1.0) / 0.52, 0.0, 1.0);
        // Sculpted cumulus vertical profile: crisp base, full belly, wispy crown
        float heightProfile = smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.42, h);
        vec3 q = p * vec3(1.38, 1.65, 1.38) + vec3(windTime * 0.042, 0.0, -windTime * 0.018);
        float baseShape = fbm3(q);
        // Add fine drifting detail erosion on 5GI Ultra (saves 3D noise cost on 1GI-4GI!)
        float density = baseShape;
        if (cloudQuality > 1.5) {
          float detail = noise3(q * 3.1 + vec3(windTime * 0.025, 1.7, 0.0));
          density = baseShape * 0.84 + detail * 0.16;
        }
        density *= heightProfile;
        float threshold = mix(0.40, 0.18, coverage);
        return smoothstep(threshold, threshold + 0.24, density);
      }

      // Henyey-Greenstein phase approximation for realistic solar silver lining
      float hgPhase(float cosTheta, float g) {
        float g2 = g * g;
        float denom = 1.0 + g2 - 2.0 * g * cosTheta;
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(denom, 0.001), 1.5));
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        vec3 sDir = normalize(sunDir);

        // Detect night mode in linear RGB space (#07142b ≈ 0.007 lum vs daylight #1554a6 ≈ 0.097 lum)
        float skyLum = dot(topColor, vec3(0.299, 0.587, 0.114));
        float isNight = 1.0 - smoothstep(0.015, 0.048, skyLum);

        // Rayleigh/Mie sky dome gradient with rich horizon atmospheric glow
        float elev = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(bottomColor, topColor, pow(elev, 0.68));
        float horizonBand = pow(1.0 - elev, 4.5);
        sky = mix(sky, bottomColor * (1.0 + (1.0 - isNight) * 0.12), horizonBand * 0.55);

        float sunDot = max(dot(d, sDir), 0.0);
        // Subtle Mie solar forward haze & crisp solar disc (suppressed at night)
        float mieStrength = (1.0 - isNight) * (1.0 + sunbreak * 1.4);
        sky += sunColor * pow(sunDot, 7.0) * 0.18 * mieStrength;
        sky += sunColor * pow(sunDot, 42.0) * 0.32 * mieStrength;
        sky += sunColor * pow(sunDot, 360.0) * 1.35 * (1.0 - isNight * 0.9);

        // Crisp subtle starfield in clear night skies
        if (isNight > 0.25 && elev > 0.06) {
          vec2 starUv = d.xz / (elev + 0.18) * 95.0;
          float sHash = hash21(floor(starUv));
          float star = smoothstep(0.9965, 0.9998, sHash) * smoothstep(0.06, 0.3, elev);
          float twinkle = 0.78 + 0.22 * sin(time * 1.8 + sHash * 120.0);
          sky += vec3(0.82, 0.9, 1.0) * star * twinkle * isNight * (1.0 - cloudOpacity * 0.85);
        }

        // High-altitude wispy cirrus veil for atmospheric depth
        if (d.y > 0.03) {
          vec2 cirrusUv = d.xz / (d.y + 0.22) * 1.35 + vec2(time * 0.008, -time * 0.004);
          float cirrus = smoothstep(0.56, 0.88, noise2(cirrusUv) * 0.65 + noise2(cirrusUv * 2.7 + 4.1) * 0.35);
          vec3 cirrusCol = mix(bottomColor, vec3(1.0, 0.98, 0.95), 0.65) * (1.0 - isNight * 0.72);
          sky = mix(sky, cirrusCol, cirrus * smoothstep(0.03, 0.25, d.y) * 0.20 * (1.0 - cloudOpacity * 0.35));
        }

        // --- Raymarched Volumetric Cumulus Cloud Slab ---
        if (d.y > 0.015 && cloudOpacity > 0.02) {
          // Slab spans y in [1.0, 1.52] relative to unit origin
          float tBase = 1.0 / max(d.y, 0.04);
          float tTop = 1.52 / max(d.y, 0.04);
          // Clamp far horizon ray length so grazing rays stay crisp & smooth
          float maxSpan = 3.2;
          float span = min(tTop - tBase, maxSpan);
          float steps = max(4.0, cloudSteps);
          float dt = span / steps;

          // Subtle per-pixel jitter prevents visible slicing bands
          float jitter = hash21(gl_FragCoord.xy) * 0.85;
          float t = tBase + dt * jitter;

          float coverage = clamp(cloudOpacity * 1.25 + 0.14 - sunbreak * 0.14, 0.12, 0.92);
          float stormFactor = clamp((cloudOpacity - 0.34) * 1.8, 0.0, 0.88);
          float phase = 0.65 + hgPhase(sunDot, 0.52) * 1.65;

          // Cloud palette: warm sunlit ridges + cool sky-ambient bases + moody storm bellies
          vec3 litColor = mix(
            mix(vec3(1.0, 0.98, 0.95), sunColor, 0.38 + sunbreak * 0.25),
            mix(vec3(0.58, 0.64, 0.72), sunColor, 0.18),
            stormFactor
          );
          vec3 shadowColor = mix(
            mix(topColor, vec3(0.36, 0.44, 0.58), 0.52),
            vec3(0.16, 0.20, 0.27),
            stormFactor
          );

          // Dim gracefully for night skies while preserving moonlight rims
          litColor = mix(litColor, mix(vec3(0.18, 0.24, 0.36), sunColor, 0.28), isNight);
          shadowColor = mix(shadowColor, vec3(0.03, 0.05, 0.10), isNight);

          float transmittance = 1.0;
          vec3 cloudAccum = vec3(0.0);

          for (int i = 0; i < 12; i++) {
            if (float(i) >= steps) break;
            if (transmittance < 0.04) break;

            vec3 pos = d * t;
            float dens = sampleCloudDensity(pos, coverage, time);
            if (dens > 0.005) {
              // Adaptive directional sun self-shadowing: 1 tap on 1GI-4GI, 2 taps on 5GI Ultra
              float dLight1 = sampleCloudDensity(pos + sDir * 0.19, coverage, time);
              float lightDepth = dLight1 * 1.15;
              if (cloudQuality > 1.5) {
                float dLight2 = sampleCloudDensity(pos + sDir * 0.38, coverage, time);
                lightDepth = dLight1 * 0.62 + dLight2 * 0.85;
              }
              lightDepth *= (1.2 + stormFactor * 0.65);
              float sunTrans = exp(-lightDepth * 2.25);

              // Dual-lobe energy: bright silver-lining scattering + smooth ambient underside bounce
              float heightAO = smoothstep(0.96, 1.48, pos.y);
              vec3 ambient = shadowColor * (0.62 + heightAO * 0.55);
              vec3 direct = litColor * sunTrans * phase * (1.0 - isNight * 0.48);
              vec3 sampleCol = ambient + direct * (0.72 + sunbreak * 0.34);

              float stepAlpha = 1.0 - exp(-dens * dt * 2.65);
              cloudAccum += sampleCol * stepAlpha * transmittance;
              transmittance *= (1.0 - stepAlpha);
            }
            t += dt;
          }

          float cloudAlpha = clamp(1.0 - transmittance, 0.0, 1.0);
          // Aerial perspective horizon fade so clouds blend softly into distant mist
          float horizFade = smoothstep(0.015, 0.16, d.y);
          float finalMix = cloudAlpha * horizFade * clamp(cloudOpacity * 1.45 + 0.2, 0.0, 0.96);
          vec3 hazeColor = mix(bottomColor, cloudAccum / max(cloudAlpha, 0.001), smoothstep(0.02, 0.28, d.y));
          sky = mix(sky, hazeColor, finalMix);
        }

        // Subtle warm bounce glow just below the horizon line
        float belowGlow = smoothstep(0.0, -0.25, d.y);
        sky = mix(sky, bottomColor * (0.72 - isNight * 0.2), belowGlow * 0.4);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

const _lightSpaceMat = new THREE.Matrix4();
const _lightSpaceInv = new THREE.Matrix4();
const _snapTarget = new THREE.Vector3();
const _sunOffset = new THREE.Vector3();
const _origin = new THREE.Vector3(0, 0, 0);

/**
 * Snaps a directional light's shadow camera target to exact shadow-map texel increments
 * in light space, eliminating shadow edge shimmering as the player car drives across the track.
 */
export function snapShadowLightTarget(
  targetPos: { x: number; y: number; z: number },
  sunDirection: { x: number; y: number; z: number },
  frustumHalfWidth: number,
  mapSize: number,
  outTarget: THREE.Vector3,
  outLightPos: THREE.Vector3,
  lightDistance = 115
): void {
  const safeMap = Math.max(128, mapSize);
  const worldUnitsPerTexel = (frustumHalfWidth * 2) / safeMap;

  _sunOffset.set(sunDirection.x, sunDirection.y, sunDirection.z).normalize();
  if (_sunOffset.lengthSq() < 0.0001) {
    _sunOffset.set(0.6, 0.7, 0.3).normalize();
  }

  // Construct orthonormal light basis matching DirectionalLight lookAt orientation
  const upRef = Math.abs(_sunOffset.y) > 0.95 ? _snapTarget.set(0, 0, 1) : _snapTarget.set(0, 1, 0);
  _lightSpaceMat.lookAt(_sunOffset, _origin, upRef);
  _lightSpaceInv.copy(_lightSpaceMat).invert();

  outTarget.set(targetPos.x, targetPos.y, targetPos.z).applyMatrix4(_lightSpaceInv);
  outTarget.x = Math.round(outTarget.x / worldUnitsPerTexel) * worldUnitsPerTexel;
  outTarget.y = Math.round(outTarget.y / worldUnitsPerTexel) * worldUnitsPerTexel;
  outTarget.z = Math.round(outTarget.z / worldUnitsPerTexel) * worldUnitsPerTexel;
  outTarget.applyMatrix4(_lightSpaceMat);

  outLightPos.copy(outTarget).addScaledVector(_sunOffset, lightDistance);
}
