import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createVolumetricSkyMaterial, snapShadowLightTarget } from './volumetricSky';

test('createVolumetricSkyMaterial exposes expected uniforms and software-safe step scaling', () => {
  const gpuMat = createVolumetricSkyMaterial({
    topColor: new THREE.Color('#2c6bb5'),
    bottomColor: new THREE.Color('#c7e1f7'),
    sunDir: new THREE.Vector3(10, 12, 5),
    sunColor: new THREE.Color('#ffefb0'),
    cloudOpacity: 0.3,
    isSoftwareGl: false,
  });
  const swMat = createVolumetricSkyMaterial({
    topColor: new THREE.Color('#2c6bb5'),
    bottomColor: new THREE.Color('#c7e1f7'),
    sunDir: new THREE.Vector3(10, 12, 5),
    sunColor: new THREE.Color('#ffefb0'),
    cloudOpacity: 0.3,
    isSoftwareGl: true,
  });

  assert.equal(gpuMat.uniforms.cloudSteps.value, 6);
  assert.equal(swMat.uniforms.cloudSteps.value, 5);
  assert.equal(gpuMat.uniforms.cloudQuality.value, 1);
  assert.equal(swMat.uniforms.cloudQuality.value, 0);
  assert.ok(Math.abs(gpuMat.uniforms.sunDir.value.length() - 1) < 1e-4);
  assert.equal(gpuMat.depthWrite, false);
  assert.equal(gpuMat.fog, false);

  gpuMat.dispose();
  swMat.dispose();
});

test('snapShadowLightTarget snaps stably to texel increments without drifting away from car', () => {
  const frustumHalf = 46;
  const mapSize = 2048;
  const texel = (frustumHalf * 2) / mapSize;
  const sunDir = { x: 120, y: 110, z: 60 };

  const outTargetA = new THREE.Vector3();
  const outLightA = new THREE.Vector3();
  snapShadowLightTarget({ x: 12.34, y: 1.2, z: -45.67 }, sunDir, frustumHalf, mapSize, outTargetA, outLightA, 115);

  const distFromInput = outTargetA.distanceTo(new THREE.Vector3(12.34, 1.2, -45.67));
  assert.ok(distFromInput <= texel * 1.1, `snapped offset ${distFromInput} should be within ~1 texel (${texel})`);

  const lightDist = outLightA.distanceTo(outTargetA);
  assert.ok(Math.abs(lightDist - 115) < 0.01);

  // Tiny sub-texel micro motion snaps to the exact same light-space target (zero shadow shimmer!)
  const outTargetB = new THREE.Vector3();
  const outLightB = new THREE.Vector3();
  snapShadowLightTarget(
    { x: outTargetA.x + texel * 0.12, y: outTargetA.y, z: outTargetA.z + texel * 0.08 },
    sunDir,
    frustumHalf,
    mapSize,
    outTargetB,
    outLightB,
    115
  );
  assert.ok(outTargetB.distanceTo(outTargetA) < 1e-3, 'sub-texel shift must lock shadow target to eliminate shimmer');
});
