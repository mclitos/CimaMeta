import { parseAmount, progressPercent } from './logic.js';

export function createGoalStore(storage) {
  return {
    lastAccount() {
      try { return storage.getItem('cima-meta-last-account') || ''; }
      catch { return ''; }
    },
    rememberAccount(account) {
      if (account) storage.setItem('cima-meta-last-account', account);
    },
    read(account) {
      if (!account) return null;
      try { return JSON.parse(storage.getItem(`cima-meta-goal:${account}`) || 'null'); }
      catch { return null; }
    },
    save(account, goal) {
      if (!account) throw new Error('No hay una cuenta seleccionada para guardar la meta.');
      storage.setItem(`cima-meta-goal:${account}`, JSON.stringify(goal));
    },
  };
}

export function previewMessage({ connected, hasPosition, hasGoal }) {
  if (!connected) return 'Conectá Freighter para consultar tu posición.';
  if (!hasPosition) return 'Actualizá tu posición para poder simular el aporte.';
  if (!hasGoal) return 'Definí tu meta para ver cuánto te acerca este aporte';
  return '';
}

export function simulatePreview(input, positionValue, goalTarget) {
  const contribution = parseAmount(input);
  const current = BigInt(positionValue);
  const target = BigInt(goalTarget);
  if (current < 0n) throw new Error('La posición no puede ser negativa.');
  if (target <= 0n) throw new Error('La meta tiene que ser mayor que cero.');

  const projectedValue = current + contribution;
  const remaining = projectedValue >= target ? 0n : target - projectedValue;
  return {
    contribution,
    projectedValue,
    remaining,
    progress: progressPercent(projectedValue, target),
    exceedsTarget: projectedValue > target,
  };
}
