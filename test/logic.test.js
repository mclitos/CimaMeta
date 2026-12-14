import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPercent, formatStroops, parseAmount, positionValue, progressPercent } from '../src/logic.js';

test('parseAmount converts user XLM to seven-decimal stroops without rounding', () => {
  assert.equal(parseAmount('100'), 1_000_000_000n);
  assert.equal(parseAmount('0.0000001'), 1n);
  assert.throws(() => parseAmount('0.00000001'), /hasta 7 decimales/);
  assert.throws(() => parseAmount('-1'), /mayor que cero/);
  assert.throws(() => parseAmount('-0,0000001'), /mayor que cero/);
  assert.throws(() => parseAmount('1e2'), /Formato inválido/);
});

test('percent labels use a Spanish decimal comma like the Refugio artboard', () => {
  assert.equal(formatPercent(progressPercent(105_0000000n, 200_0000000n)), '52,5%');
  assert.equal(formatPercent(progressPercent(250_0000000n, 200_0000000n)), '100%');
});

test('formatStroops keeps exact seven-decimal values readable', () => {
  assert.equal(formatStroops(1_000_000_001n), '100,0000001');
  assert.equal(formatStroops(0n), '0');
});

test('positionValue multiplies shares by price using the contract scale', () => {
  assert.equal(positionValue(100_0000000n, 1_0500000n), 105_0000000n);
});

test('progressPercent reflects actual position value against a goal and caps at 100%', () => {
  assert.equal(progressPercent(105_0000000n, 200_0000000n), 52.5);
  assert.equal(progressPercent(250_0000000n, 200_0000000n), 100);
  assert.equal(progressPercent(0n, 200_0000000n), 0);
  assert.equal(progressPercent(1n, 0n), 0);
});
