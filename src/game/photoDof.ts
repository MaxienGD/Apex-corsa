import * as THREE from 'three';

/**
 * Lightweight, real-time WebGL Depth-of-Field post-pass using a DepthTexture
 * and a golden-angle 16-tap disc bokeh shader. Zero overhead during racing:
 * only renders when Photo Mode is active and aperture > 0.
 */
export class PhotoDofPass {
  private target: THREE.WebGLRenderTarget;
  private quadScene: THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private material: THREE.ShaderMaterial;
  private quadMesh: THREE.Mesh;

  constructor(width: number, height: number) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));

    const depthTex = new THREE.DepthTexture(w, h);
    depthTex.type = THREE.UnsignedIntType;
    depthTex.format = THREE.DepthFormat;

    this.target = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture: depthTex,
    });

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: depthTex },
        uResolution: { value: new THREE.Vector2(w, h) },
        uNear: { value: 0.25 },
        uFar: { value: 1600 },
        uFocusDist: { value: 8.0 },
        uAperture: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform vec2 uResolution;
        uniform float uNear;
        uniform float uFar;
        uniform float uFocusDist;
        uniform float uAperture;
        varying vec2 vUv;

        float getLinearDepth(vec2 uv) {
          float fragCoordZ = texture2D(tDepth, uv).x;
          float viewZ = perspectiveDepthToViewZ(fragCoordZ, uNear, uFar);
          return -viewZ;
        }

        float computeCoc(float depth) {
          float dist = abs(depth - uFocusDist);
          float focusRange = mix(4.2, 0.9, clamp(uAperture, 0.0, 1.0));
          float coc = clamp((dist - focusRange) / max(uFocusDist * 0.85, 4.5), 0.0, 1.0);
          return coc * coc * uAperture;
        }

        void main() {
          vec4 baseCol = texture2D(tColor, vUv);
          vec3 finalRgb = baseCol.rgb;

          if (uAperture > 0.015) {
            float centerDepth = getLinearDepth(vUv);
            float centerCoc = computeCoc(centerDepth);

            float maxRadius = 10.5 * (uResolution.y / 900.0);
            vec2 texel = 1.0 / uResolution;

            vec3 sum = baseCol.rgb;
            float totalW = 1.0;

            const float GOLDEN = 2.39996323;
            for (int i = 1; i <= 24; i++) {
              float fi = float(i);
              float rNorm = sqrt(fi / 24.0);
              float angle = fi * GOLDEN;
              float tapRadius = maxRadius * rNorm * max(centerCoc, 0.14);
              vec2 offset = vec2(cos(angle), sin(angle)) * tapRadius * texel;
              vec2 sampleUv = clamp(vUv + offset, vec2(0.001), vec2(0.999));

              float sDepth = getLinearDepth(sampleUv);
              float sCoc = computeCoc(sDepth);

              float w = 1.0;
              if (sDepth < centerDepth - 0.5) {
                w = clamp(sCoc * 2.2, 0.12, 1.0);
              } else {
                w = clamp(max(centerCoc, sCoc) * 1.4, 0.25, 1.0);
              }

              vec3 sCol = texture2D(tColor, sampleUv).rgb;
              float luma = dot(sCol, vec3(0.299, 0.587, 0.114));
              float highlightBoost = 1.0 + max(0.0, luma - 0.72) * centerCoc * 0.55;

              sum += sCol * w * highlightBoost;
              totalW += w * highlightBoost;
            }

            vec3 outCol = sum / totalW;
            finalRgb = mix(baseCol.rgb, outCol, clamp(centerCoc * 1.85, 0.0, 1.0));
          }

          gl_FragColor = vec4(finalRgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    const geom = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(geom, this.material);
    this.quadScene.add(this.quadMesh);
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (this.target.width === w && this.target.height === h) return;
    this.target.setSize(w, h);
    this.material.uniforms.uResolution.value.set(w, h);
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    focusDistance: number,
    aperture01: number
  ): void {
    if (aperture01 <= 0.015) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }

    const prevTarget = renderer.getRenderTarget();

    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);

    this.material.uniforms.uNear.value = camera.near;
    this.material.uniforms.uFar.value = camera.far;
    this.material.uniforms.uFocusDist.value = Math.max(1.5, focusDistance);
    this.material.uniforms.uAperture.value = Math.max(0, Math.min(1, aperture01));

    renderer.setRenderTarget(prevTarget);
    renderer.render(this.quadScene, this.quadCamera);
  }

  public dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.quadMesh.geometry.dispose();
    this.material.dispose();
  }
}
