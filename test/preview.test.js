import test from 'node:test';
import assert from 'node:assert/strict';
import { createGoalStore, previewMessage, simulatePreview } from '../src/preview.js';

const xlm = (value) => BigInt(value) * 10_000_000n;

test('saved goal restores after a page reload without reconnecting', () => {
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
  const firstPage = createGoalStore(storage);
  firstPage.rememberAccount('GACCOUNT1');
  firstPage.save('GACCOUNT1', { name: 'Viaje', target: '2000000000' });

  const reloadedPage = createGoalStore(storage);
  const account = reloadedPage.lastAccount();
  assert.equal(account, 'GACCOUNT1');
  assert.deepEqual(reloadedPage.read(account), { name: 'Viaje', target: '2000000000' });
});

test('saved goals remain isolated between accounts', () => {
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
  const goals = createGoalStore(storage);
  goals.rememberAccount('GACCOUNT1');
  goals.save('GACCOUNT1', { name: 'Viaje', target: '2000000000' });
  goals.rememberAccount('GACCOUNT2');
  goals.save('GACCOUNT2', { name: 'Casa', target: '5000000000' });

  assert.deepEqual(goals.read('GACCOUNT1'), { name: 'Viaje', target: '2000000000' });
  assert.deepEqual(goals.read('GACCOUNT2'), { name: 'Casa', target: '5000000000' });
  assert.equal(goals.lastAccount(), 'GACCOUNT2');
});

test('preview prompts distinguish disconnected, missing-goal, and ready states', () => {
  assert.equal(previewMessage({ connected: false, hasPosition: false, hasGoal: false }), 'Conectá Freighter para consultar tu posición.');
  assert.equal(previewMessage({ connected: true, hasPosition: true, hasGoal: false }), 'Definí tu meta para ver cuánto te acerca este aporte');
  assert.equal(previewMessage({ connected: true, hasPosition: true, hasGoal: true }), '');
});

test('a connected position without a goal gets the precise missing-goal prompt', () => {
  assert.equal(previewMessage({ connected: true, hasPosition: true, hasGoal: false }), 'Definí tu meta para ver cuánto te acerca este aporte');
});

test('preview simulates a contribution against the current position without mutating it', () => {
  const positionValue = xlm(105);
  const result = simulatePreview('10', positionValue, xlm(200));

  assert.deepEqual(result, {
    contribution: xlm(10),
    projectedValue: xlm(115),
    remaining: xlm(85),
    progress: 57.5,
    exceedsTarget: false,
  });
  assert.equal(positionValue, xlm(105));
});

test('preview caps progress at the target and reports the simulated excess', () => {
  assert.deepEqual(simulatePreview('120', xlm(105), xlm(200)), {
    contribution: xlm(120),
    projectedValue: xlm(225),
    remaining: 0n,
    progress: 100,
    exceedsTarget: true,
  });
});

test('preview rejects invalid amounts and non-positive goals', () => {
  assert.throws(() => simulatePreview('0', xlm(105), xlm(200)), /mayor que cero/);
  assert.throws(() => simulatePreview('1e2', xlm(105), xlm(200)), /Formato inválido/);
  assert.throws(() => simulatePreview('10', xlm(105), 0n), /meta tiene que ser mayor que cero/);
});
