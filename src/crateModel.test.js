import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createCrateModel } from './crateModel.js';

test('sleeves clear both crate walls and the floor throughout a flip', () => {
  const { group, records, animateCrate } = createCrateModel(THREE);
  const rimY = 0.262;
  const innerWallZ = 0.174;
  const floorY = 0.025;
  const tolerance = 1e-6;

  for (const reducedMotion of [false, true]) {
    // Fractional scroll positions, jumps to the back of the stack, and reversals.
    for (const cursor of [0, 0.4, 1, 1.6, 3, records.length - 1, 5, 0.4, 0, -1]) {
      for (let frame = 0; frame < 24; frame++) {
        animateCrate(1 / 60, cursor, reducedMotion);
        group.updateMatrixWorld(true);

        for (const record of records) {
          for (const sleeve of record.children) {
            const { height, depth } = sleeve.geometry.parameters;
            for (const z of [-depth / 2, depth / 2]) {
              const bottom = new THREE.Vector3(0, -height / 2, z).applyMatrix4(sleeve.matrixWorld);
              const top = new THREE.Vector3(0, height / 2, z).applyMatrix4(sleeve.matrixWorld);
              const atRim = (rimY - bottom.y) / (top.y - bottom.y);
              const belowRim = bottom.clone().lerp(top, Math.min(1, atRim));
              const context = `${record.name}, cursor ${cursor}, frame ${frame}, reduced motion ${reducedMotion}`;

              assert.ok(Math.abs(bottom.z) <= innerWallZ + tolerance, `Bottom beyond wall: ${context}`);
              assert.ok(Math.abs(belowRim.z) <= innerWallZ + tolerance, `Sleeve through wall: ${context}`);
              assert.ok(bottom.y >= floorY - tolerance, `Sleeve through floor: ${context}`);
            }
          }
        }
      }

      if (Number.isInteger(cursor) && cursor >= 0) {
        assert.ok(records[cursor].position.y > 0.2, 'The selected sleeve still lifts');
      }
    }
  }
});
