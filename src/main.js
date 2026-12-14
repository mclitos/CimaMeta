import { configuredContracts, connectTestnet, invest, loadPosition, validateInvestorVault } from './stellar.js';
import { formatPercent, formatStroops, parseAmount, progressPercent } from './logic.js';
import { createGoalStore, previewMessage, simulatePreview } from './preview.js';
import { refugioMarkup } from './refugio.js';
import { PositionCache } from './dashboard-state.js';
import './style.css';

const plantIllustration = new URL('./plant.svg', import.meta.url).href;
const config = configuredContracts();
const app = document.querySelector('#app');
app.innerHTML = refugioMarkup(plantIllustration);

const $ = (selector) => document.querySelector(selector);
let wallet = '';
let busy = false;
const goalStore = createGoalStore(localStorage);
let goalAccount = goalStore.lastAccount();
const positionCache = new PositionCache();
const notice = $('#notice');
const setup = $('#setup');
const connectButton = $('#connect-button');
const investButton = $('#invest-button');
const refreshButton = $('#refresh-button');
const goalInput = $('#goal-name');
const targetInput = $('#goal-target');
const goalEditButton = $('#goal-edit-button');
const goalForm = $('#goal-form');
const announce = (message, kind = '') => {
  notice.textContent = message;
  notice.className = `notice ${kind}`;
};
const savedGoal = () => goalStore.read(goalAccount);
const currentPreviewMessage = () => previewMessage({
  connected: Boolean(wallet),
  hasPosition: Boolean(positionCache.position),
  hasGoal: Boolean(savedGoal()?.target),
});
const updatePreviewPrompt = () => {
  $('#preview-result').textContent = currentPreviewMessage();
};
const setBusy = (value) => {
  busy = value;
  connectButton.disabled = value;
  investButton.disabled = value || !wallet || !config.ready;
  refreshButton.disabled = value || !wallet || !config.ready;
};

if (!config.ready) {
  setup.hidden = false;
  $('#setup-message').textContent = config.reason;
  connectButton.disabled = true;
  investButton.disabled = true;
  announce('La app está en modo configuración. No hay contratos conectados.', 'info');
}

goalEditButton.addEventListener('click', () => {
  goalForm.hidden = !goalForm.hidden;
  goalEditButton.setAttribute('aria-expanded', String(!goalForm.hidden));
});

goalForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!goalAccount) return announce('Conectá Freighter para identificar la cuenta y guardar tu meta.', 'error');
  const name = goalInput.value.trim();
  if (!name) return announce('Escribí un nombre para tu meta antes de guardar.', 'error');
  let target;
  try { target = parseAmount(targetInput.value); }
  catch (error) { return announce(`Indicá una meta en XLM: ${error.message}`, 'error'); }
  goalStore.save(goalAccount, { name, target: target.toString() });
  goalForm.hidden = true;
  goalEditButton.setAttribute('aria-expanded', 'false');
  $('#goal-caption').textContent = name;
  $('#goal-target-value').textContent = formatStroops(target);
  renderGoalProgress();
  updatePreviewPrompt();
  announce('Meta guardada en este navegador.', 'success');
});

function renderGoalProgress() {
  const position = positionCache.position;
  const goal = savedGoal();
  const progress = position && goal?.target ? progressPercent(position.value, goal.target) : 0;
  $('#progress-fill').style.width = `${progress}%`;
  $('.progress-track').setAttribute('aria-valuenow', String(progress));
  const measured = Boolean(position && goal?.target);
  $('#goal-percent').textContent = measured ? formatPercent(progress) : '—';
  $('#goal-percent-label').textContent = !position ? 'Sin datos' : goal?.target ? 'de tu meta' : 'Definí tu meta';
  $('.progress-orbit').style.setProperty('--orbit-progress', String(measured ? progress : 0));
  $('.progress-orbit').setAttribute('aria-valuenow', String(measured ? progress : 0));
  $('.progress-orbit').setAttribute('aria-valuetext', measured
    ? `${formatPercent(progress)} de la meta`
    : !position ? 'Sin datos de tu posición' : 'Definí tu meta para medir el avance');
  $('#goal-detail').textContent = position && goal?.target
    ? `${formatStroops(position.value)} de ${formatStroops(BigInt(goal.target))} XLM · la posición refleja el valor reportado por el contrato.`
    : goal?.target ? 'La posición no está actualizada; usá “Actualizar posición”.' : 'Agregá un monto objetivo para ver tu progreso.';
}

function restoreSavedGoal() {
  const goal = savedGoal();
  goalInput.value = goal?.name || '';
  targetInput.value = goal?.target ? formatStroops(BigInt(goal.target)) : '';
  $('#goal-caption').textContent = goal?.name || 'Tu viaje por descubrir';
  $('#goal-target-value').textContent = goal?.target ? formatStroops(BigInt(goal.target)) : '—';
  renderGoalProgress();
  updatePreviewPrompt();
}

restoreSavedGoal();

function clearPositionDisplay() {
  positionCache.clearPosition();
  $('#position-value').textContent = '—';
  $('#goal-target-value').textContent = '—';
  $('#shares-value').textContent = '—';
  $('#price-value').textContent = '—';
  $('#goal-percent').textContent = '—';
  $('#goal-percent-label').textContent = 'Sin datos';
  $('.progress-orbit').style.setProperty('--orbit-progress', '0');
  $('.progress-orbit').setAttribute('aria-valuenow', '0');
  $('.progress-orbit').setAttribute('aria-valuetext', 'Sin datos de tu posición');
  $('#progress-fill').style.width = '0%';
  $('.progress-track').setAttribute('aria-valuenow', '0');
  $('#goal-detail').textContent = 'Conectá o actualizá tu cuenta para consultar el avance.';
  updatePreviewPrompt();
}

function renderPosition(position) {
  positionCache.setPosition(position);
  const goal = savedGoal();
  $('#position-value').textContent = formatStroops(position.value);
  $('#goal-target-value').textContent = goal?.target ? formatStroops(BigInt(goal.target)) : '—';
  $('#shares-value').textContent = formatStroops(position.shares);
  $('#price-value').textContent = formatStroops(position.price);
  goalInput.value = goal?.name || '';
  targetInput.value = goal?.target ? formatStroops(BigInt(goal.target)) : '';
  $('#goal-caption').textContent = goal?.name || 'Tu viaje por descubrir';
  renderGoalProgress();
  updatePreviewPrompt();
}

$('#preview-amount').addEventListener('input', () => {
  $('#preview-result').textContent = '';
});

$('#preview-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const goal = savedGoal();
  const position = positionCache.position;
  const message = currentPreviewMessage();
  if (message) {
    $('#preview-result').textContent = message;
    return;
  }
  try {
    const result = simulatePreview($('#preview-amount').value, position.value, BigInt(goal.target));
    const excess = result.exceedsTarget ? ' El aporte simulado supera lo que falta para llegar.' : '';
    $('#preview-result').textContent = `Con ${formatStroops(result.contribution)} XLM simulados, tu posición proyectada sería ${formatStroops(result.projectedValue)} XLM y quedarías a ${formatStroops(result.remaining)} XLM de tu meta (${formatPercent(result.progress)}).${excess} Esta simulación no invierte ni solicita acceso a Freighter.`;
  } catch (error) {
    $('#preview-result').textContent = error.message;
  }
});

async function refreshPosition() {
  try {
    const position = await loadPosition(config.investor, wallet);
    renderPosition(position);
  } catch (error) {
    clearPositionDisplay();
    throw error;
  }
}

connectButton.addEventListener('click', async () => {
  if (!config.ready || busy) return;
  setBusy(true);
  wallet = '';
  positionCache.selectAccount('');
  clearPositionDisplay();
  goalInput.value = '';
  targetInput.value = '';
  $('#wallet-label').textContent = 'Conectando…';
  announce('Revisando Freighter y Testnet…');
  try {
    const nextWallet = await connectTestnet();
    await validateInvestorVault(config.investor, config.vault, nextWallet);
    positionCache.selectAccount(nextWallet);
    wallet = nextWallet;
    goalAccount = nextWallet;
    goalStore.rememberAccount(nextWallet);
    $('#wallet-label').textContent = `Conectada · ${wallet.slice(0, 6)}…${wallet.slice(-5)}`;
    $('#goal-caption').textContent = savedGoal()?.name || 'Tu viaje por descubrir';
    await refreshPosition();
    announce('Cuenta conectada. Posición actualizada desde Testnet.', 'success');
  } catch (error) {
    wallet = '';
    positionCache.selectAccount('');
    clearPositionDisplay();
    $('#wallet-label').textContent = 'Conectá Freighter para consultar tu posición.';
    restoreSavedGoal();
    announce(error.message || 'No se pudo conectar o leer la posición.', 'error');
  } finally {
    setBusy(false);
  }
});

refreshButton.addEventListener('click', async () => {
  if (!wallet || busy) return;
  setBusy(true);
  announce('Actualizando posición desde Testnet…');
  try {
    await refreshPosition();
    announce('Posición actualizada desde Testnet.', 'success');
  } catch (error) {
    announce(error.message || 'No se pudo actualizar la posición.', 'error');
  } finally {
    setBusy(false);
  }
});

$('#invest-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!wallet || !config.ready || busy) return announce('Conectá Freighter y verificá los contratos antes de invertir.', 'error');
  let amount;
  try {
    amount = parseAmount($('#amount').value);
  } catch (error) {
    return announce(error.message, 'error');
  }
  setBusy(true);
  try {
    announce('Simulando la operación. Todavía no se envió nada…');
    const txHash = await invest(config.investor, wallet, amount);
    $('#amount').value = '';
    announce(`Inversión confirmada en Testnet. Hash: ${txHash}. Actualizando posición…`, 'success');
    try {
      await refreshPosition();
      announce(`Inversión confirmada en Testnet. Hash: ${txHash}. Posición actualizada.`, 'success');
    } catch (error) {
      announce(`Inversión confirmada en Testnet. Hash: ${txHash}. No se pudo actualizar la posición: ${error.message} Usá “Actualizar posición”.`, 'error');
    }
  } catch (error) {
    announce(error.message || 'No se pudo completar la operación. Revisá su estado antes de intentar otra vez.', 'error');
  } finally {
    setBusy(false);
  }
});

if (config.ready) investButton.disabled = true;
