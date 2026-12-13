import { configuredContracts, connectTestnet, invest, loadPosition, validateInvestorVault } from './stellar.js';
import { formatStroops, parseAmount, progressPercent } from './logic.js';
import { PositionCache } from './dashboard-state.js';
import './style.css';

const config = configuredContracts();
const app = document.querySelector('#app');
let wallet = '';
let busy = false;
const positionCache = new PositionCache();

app.innerHTML = `
  <header class="topbar"><a class="brand" href="#inicio" aria-label="Cima Meta, inicio"><span class="brand-mark" aria-hidden="true">⌃</span><span>CIMA <b>META</b></span></a><span class="network"><i></i> Stellar Testnet</span></header>
  <main id="inicio">
    <section class="intro" aria-labelledby="page-title">
      <div class="intro-copy"><p class="eyebrow">UN PASO A LA VEZ · TESTNET</p><h1 id="page-title">Tu próxima cima,<br><em>más cerca.</em></h1><p class="lead">Elegí una meta y seguí tu posición en el vault, con cada dato a la vista.</p></div>
      <div class="mountain" aria-hidden="true"><div class="sun"></div><svg viewBox="0 0 480 250" role="img"><path d="M0 225 105 95l42 50 75-112 112 152 53-70 93 110Z" fill="#d8e6bf"/><path d="m222 33 42 57-41-17-27 19Z" fill="#fffdf5"/><path d="M0 225 105 95l42 50 75-67-42 55 35 11-45-5-52 72Z" fill="#aac49b"/><path d="m222 78 112 107-57-54-26 12 20-28Z" fill="#88a98a"/><path d="M0 225h480v25H0Z" fill="#456c57"/></svg></div>
    </section>
    <section class="dashboard" aria-label="Tu meta y posición">
      <article class="goal-card panel">
        <div class="section-head"><div><p class="eyebrow">TU OBJETIVO</p><h2>¿Para qué estás ahorrando?</h2></div><span class="summit-icon" aria-hidden="true">↗</span></div>
        <form id="goal-form" class="goal-form"><label for="goal-name">Nombre de tu meta</label><div class="goal-row"><input id="goal-name" maxlength="48" placeholder="Ej. Mi primer viaje" autocomplete="off"><label class="target-field" for="goal-target">Meta en XLM<input id="goal-target" type="text" inputmode="decimal" placeholder="100" autocomplete="off"></label><button class="button button-quiet" type="submit">Guardar meta</button></div><p class="helper">Nombre y monto se guardan solo en este navegador y para tu cuenta.</p></form>
        <div class="goal-progress"><div class="progress-label"><span id="goal-caption">Tu avance</span><strong id="goal-percent">Conectá tu cuenta</strong></div><div class="progress-track" role="progressbar" aria-label="Avance hacia tu meta" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="progress-fill"></span></div><p id="goal-detail" class="helper">La meta es personal; no compartimos este dato en la cadena.</p></div>
      </article>
      <article class="position-card panel">
        <div class="section-head"><div><p class="eyebrow">TU POSICIÓN · XLM</p><h2>Una mirada al progreso</h2></div><span class="live-dot" aria-label="Datos de Testnet"></span></div>
        <div class="metrics"><div class="metric metric-primary"><span>Valor estimado</span><strong id="position-value">—</strong><small>XLM · según el contrato</small></div><div class="metric"><span>Shares</span><strong id="shares-value">—</strong></div><div class="metric"><span>Precio por share</span><strong id="price-value">—</strong></div><div class="metric apy"><span>APY ilustrativo</span><strong>5%</strong><small>supuesto hipotético anual</small></div></div>
        <p class="disclaimer">El 5% supone rendimiento compuesto hipotético durante un año. No es rendimiento observado, pronóstico ni garantía. En Testnet los XLM no tienen valor real.</p>
        <form id="invest-form" class="invest-form"><label for="amount">Invertir XLM</label><div class="invest-row"><input id="amount" type="text" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-describedby="amount-note"><button id="invest-button" class="button" type="submit">Invertir en Testnet <span aria-hidden="true">↗</span></button></div><p id="amount-note" class="helper">Vas a revisar y firmar esta operación en Freighter. Nada se envía sin tu firma.</p></form>
      </article>
    </section>
    <section class="connect-bar panel"><div><p class="eyebrow">TU CUENTA · TESTNET</p><p id="wallet-label">Conectá Freighter para consultar tu posición.</p></div><div class="connect-actions"><button id="refresh-button" class="button button-quiet" type="button" title="Usá esta acción después de accrue para consultar los datos nuevos." disabled>Actualizar posición</button><button id="connect-button" class="button button-dark" type="button">Conectar Freighter</button></div></section>
    <div id="notice" class="notice" role="status" aria-live="polite"></div>
    <aside id="setup" class="setup panel" hidden><strong>Vault todavía sin configurar</strong><p id="setup-message"></p><p>Creá <code>.env</code> en <code>CimaMeta/</code> con <code>VITE_INVESTOR_ID=...</code> y <code>VITE_VAULT_ID=...</code>, usando los IDs desplegados en Testnet.</p></aside>
  </main>
  <footer><span>CIMA META</span><span>Tu camino, a tu ritmo.</span><a href="https://stellar.org" target="_blank" rel="noreferrer">Sobre Stellar ↗</a></footer>
`;

const $ = (selector) => document.querySelector(selector);
const notice = $('#notice');
const setup = $('#setup');
const connectButton = $('#connect-button');
const investButton = $('#invest-button');
const refreshButton = $('#refresh-button');
const goalInput = $('#goal-name');
const targetInput = $('#goal-target');
const announce = (message, kind = '') => {
  notice.textContent = message;
  notice.className = `notice ${kind}`;
};
const safeGoalKey = () => `cima-meta-goal:${wallet}`;
const savedGoal = () => {
  try { return JSON.parse(localStorage.getItem(safeGoalKey()) || 'null'); }
  catch { return null; }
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

$('#goal-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!wallet) return announce('Conectá Freighter para guardar tu meta en este navegador.', 'error');
  const name = goalInput.value.trim();
  if (!name) return announce('Escribí un nombre para tu meta antes de guardar.', 'error');
  let target;
  try { target = parseAmount(targetInput.value); }
  catch (error) { return announce(`Indicá una meta en XLM: ${error.message}`, 'error'); }
  localStorage.setItem(safeGoalKey(), JSON.stringify({ name, target: target.toString() }));
  $('#goal-caption').textContent = name;
  renderGoalProgress();
  announce('Meta guardada en este navegador.', 'success');
});

function renderGoalProgress() {
  const position = positionCache.position;
  const goal = savedGoal();
  const progress = position && goal?.target ? progressPercent(position.value, goal.target) : 0;
  $('#progress-fill').style.width = `${progress}%`;
  $('.progress-track').setAttribute('aria-valuenow', String(progress));
  $('#goal-percent').textContent = !position ? 'Actualizá tu posición' : goal?.target ? `${progress}%` : 'Definí tu meta';
  $('#goal-detail').textContent = position && goal?.target
    ? `${formatStroops(position.value)} de ${formatStroops(BigInt(goal.target))} XLM · la posición refleja el valor reportado por el contrato.`
    : goal?.target ? 'La posición no está actualizada; usá “Actualizar posición”.' : 'Agregá un monto objetivo para ver tu progreso.';
}

function clearPositionDisplay() {
  positionCache.clearPosition();
  $('#position-value').textContent = '—';
  $('#shares-value').textContent = '—';
  $('#price-value').textContent = '—';
  $('#goal-percent').textContent = 'Sin datos actualizados';
  $('#progress-fill').style.width = '0%';
  $('.progress-track').setAttribute('aria-valuenow', '0');
  $('#goal-detail').textContent = 'Conectá o actualizá tu cuenta para consultar el avance.';
}

function renderPosition(position) {
  positionCache.setPosition(position);
  $('#position-value').textContent = formatStroops(position.value);
  $('#shares-value').textContent = formatStroops(position.shares);
  $('#price-value').textContent = formatStroops(position.price);
  const goal = savedGoal();
  goalInput.value = goal?.name || '';
  targetInput.value = goal?.target ? formatStroops(BigInt(goal.target)) : '';
  $('#goal-caption').textContent = goal?.name || 'Tu avance';
  renderGoalProgress();
}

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
    $('#wallet-label').textContent = `Conectada · ${wallet.slice(0, 6)}…${wallet.slice(-5)}`;
    $('#goal-caption').textContent = savedGoal()?.name || 'Tu avance';
    await refreshPosition();
    announce('Cuenta conectada. Posición actualizada desde Testnet.', 'success');
  } catch (error) {
    wallet = '';
    positionCache.selectAccount('');
    clearPositionDisplay();
    $('#wallet-label').textContent = 'Conectá Freighter para consultar tu posición.';
    goalInput.value = '';
    targetInput.value = '';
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
