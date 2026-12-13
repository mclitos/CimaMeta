import test from 'node:test';
import assert from 'node:assert/strict';
import { PositionCache } from '../src/dashboard-state.js';
import { progressPercent } from '../src/logic.js';

test('a newly saved goal can immediately use the last loaded position', () => {
  const loadedPosition = { value: 105_0000000n };
  const savedGoalTarget = 200_0000000n;
  assert.equal(progressPercent(loadedPosition.value, savedGoalTarget), 52.5);
});

test('changing account or a failed position read clears the previous account balance', () => {
  const state = new PositionCache();
  assert.equal(state.selectAccount('G-account-one'), true);
  state.setPosition({ value: 105n, shares: 100n, price: 10_500_000n });
  assert.equal(state.selectAccount('G-account-one'), false);
  assert.equal(state.position.value, 105n);
  assert.equal(state.selectAccount('G-account-two'), true);
  assert.equal(state.position, null);
  state.setPosition({ value: 210n, shares: 200n, price: 10_500_000n });
  state.clearPosition();
  assert.equal(state.position, null);
});
