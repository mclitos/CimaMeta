export function refugioMarkup(plantUrl) {
  return `
    <div class="page">
      <div class="grain" aria-hidden="true"></div>
      <svg class="breeze" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="air-trail"><stop stop-color="currentColor" stop-opacity="0"/><stop offset=".5" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
        </defs>
        <g fill="none" stroke="url(#air-trail)">
          <path d="M-50 521 C100 552 222 475 395 506 S620 544 755 500"/>
          <path opacity=".6" d="M100 539 Q244 490 391 519 T620 531"/>
          <path d="M364 675 C527 631 667 708 911 645"/>
          <path d="M889 294 Q1090 325 1230 286 T1520 277"/>
        </g>
        <g class="far" fill="currentColor">
          <path fill="none" stroke="url(#air-trail)" d="M370 174 C566 217 672 125 970 175"/>
          <circle cx="616" cy="170" r="2"/><circle cx="679" cy="159" r="1.4"/>
          <circle cx="177" cy="513" r="2.3"/><circle cx="215" cy="524" r="1.6"/>
          <circle cx="560" cy="513" r="2"/><circle cx="635" cy="650" r="2.4"/>
          <circle cx="1170" cy="298" r="2"/><circle cx="1300" cy="275" r="1.6"/>
        </g>
      </svg>
      <header class="topbar">
        <a class="brand" href="#inicio" aria-label="Cima Meta, inicio">
          <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 25 16 6l11 19M10 20h12M13 15h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="16" cy="6" r="1.5" fill="currentColor"/></svg>
          <span class="brand-name">CIMA META</span>
        </a>
        <nav class="nav" aria-label="Navegación principal">
          <a href="#inicio" aria-current="page">Mi meta</a>
          <a href="#como-funciona">Cómo funciona</a>
        </nav>
        <div class="wallet-actions">
          <span class="network"><i></i> Stellar Testnet</span>
          <button id="connect-button" class="button wallet-button" type="button">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8M21 12h-5a2 2 0 0 0 0 4h5z"/></svg>
            Conectar Freighter
          </button>
        </div>
      </header>
      <main id="inicio">
        <section class="intro" aria-labelledby="page-title">
          <p class="eyebrow">UN PASO MÁS CERCA</p>
          <h1 id="page-title">Tu viaje.<br><em>A tu ritmo.</em></h1>
          <p class="lead">Cada aporte acerca ese viaje que venís imaginando. Mirá cómo va creciendo tu meta, con claridad en cada paso.</p>
        </section>
        <section class="dashboard" aria-label="Tu meta y posición">
          <article class="growth-panel">
            <div class="growth-art"><img src="${plantUrl}" alt="Planta de hojas verdes en crecimiento con un brote nuevo" /></div>
            <p class="growth-label">Paciencia · propósito · progreso</p>
            <div class="progress-orbit" role="progressbar" aria-label="Avance hacia tu meta" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
              <span class="orbit-ring" aria-hidden="true"></span>
              <div class="progress-value"><strong id="goal-percent">Sin datos</strong><span id="goal-percent-label">de tu meta</span></div>
            </div>
            <span class="growth-caption">01 / CRECIMIENTO</span>
          </article>
          <article class="position-card">
            <div class="section-head">
              <div><h2 id="goal-caption">Tu viaje por descubrir</h2><p class="goal-note">Tu objetivo, una contribución a la vez.</p></div>
            </div>
            <button id="goal-edit-button" class="button button-quiet goal-edit-button" type="button" aria-expanded="false" aria-controls="goal-form">Editar mi meta</button>
            <form id="goal-form" class="goal-form" hidden>
                <label for="goal-name">Nombre de tu meta</label>
                <div class="goal-row">
                  <input id="goal-name" maxlength="48" placeholder="Ej. Mi primer viaje" autocomplete="off">
                  <label class="target-field" for="goal-target">Meta en XLM<input id="goal-target" type="text" inputmode="decimal" placeholder="100" autocomplete="off"></label>
                  <button class="button button-quiet" type="submit">Guardar meta</button>
                </div>
                <p class="helper">Nombre y monto se guardan solo en este navegador y para tu cuenta.</p>
            </form>
            <div class="metrics">
              <div class="amount-row"><span>Acumulado</span><strong><span id="position-value">—</span> <small>XLM</small></strong></div>
              <div class="amount-row"><span>Objetivo</span><strong><span id="goal-target-value">—</span> <small>XLM</small></strong></div>
              <div class="progress-track" role="progressbar" aria-label="Avance hacia tu meta" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="progress-fill"></span></div>
              <p id="goal-detail" class="helper">La meta es personal; no compartimos este dato en la cadena.</p>
              <div class="amount-row"><span>Participaciones</span><strong id="shares-value">—</strong></div>
              <div class="amount-row"><span>Por participación</span><strong><span id="price-value">—</span> <small>XLM</small></strong></div>
              <div class="amount-row"><span>APY hipotético</span><strong>5% <small>anual</small></strong></div>
            </div>
            <p class="disclaimer">El 5% supone rendimiento compuesto hipotético durante un año. No es rendimiento observado, pronóstico ni garantía. En Testnet los XLM no tienen valor real.</p>
            <form id="preview-form" class="preview-form">
              <p class="form-kicker">IMAGINÁ TU PRÓXIMO PASO</p>
              <label for="preview-amount">Aporte simulado en XLM</label>
              <div class="invest-row">
                <input id="preview-amount" type="text" inputmode="decimal" placeholder="10,00" autocomplete="off">
                <button id="preview-button" class="button" type="submit">Ver cuánto me acerca</button>
              </div>
              <p id="preview-result" class="preview-result" aria-live="polite">Conectá Freighter para consultar tu posición.</p>
            </form>
            <form id="invest-form" class="invest-form">
              <label for="amount">Invertir XLM</label>
              <div class="invest-row">
                <input id="amount" type="text" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-describedby="amount-note">
                <button id="invest-button" class="button button-quiet" type="submit">Invertir en Testnet <span aria-hidden="true">↗</span></button>
              </div>
              <p id="amount-note" class="helper">Vas a revisar y firmar esta operación en Freighter. Nada se envía sin tu firma.</p>
            </form>
          </article>
        </section>
        <section class="connect-bar">
          <div><p class="eyebrow">TU CUENTA · TESTNET</p><p id="wallet-label">Conectá Freighter para consultar tu posición.</p></div>
          <div class="connect-actions"><button id="refresh-button" class="button button-quiet" type="button" title="Usá esta acción después de accrue para consultar los datos nuevos." disabled>Actualizar posición</button></div>
        </section>
        <section id="como-funciona" class="how" aria-labelledby="how-title">
          <p class="eyebrow">CÓMO FUNCIONA</p>
          <h2 id="how-title" class="how-title">Cuatro pasos para ver crecer tu meta</h2>
          <ol class="how-steps">
            <li>
              <span class="how-number">01</span>
              <div><h3>Definí tu meta</h3><p>Abrí “Editar mi meta”, escribí un nombre y el monto en XLM. Se guarda en este navegador, asociado a tu cuenta; no se publica en la cadena. Si recargás la página, la recuperás al volver a conectar.</p></div>
            </li>
            <li>
              <span class="how-number">02</span>
              <div><h3>Conectá Freighter en Testnet</h3><p>Pulsá “Conectar Freighter”. La app comprueba que la red sea Testnet y que el contrato inversor apunte al Vault configurado. Después lee tu posición: participaciones, precio por participación y valor.</p></div>
            </li>
            <li>
              <span class="how-number">03</span>
              <div><h3>Invertí XLM de prueba</h3><p>Escribí un monto y pulsá “Invertir en Testnet”. La app simula la operación y te pide la firma en Freighter; nada se envía sin tu aprobación. Recibís participaciones y ves el precio actual.</p></div>
            </li>
            <li>
              <span class="how-number">04</span>
              <div><h3>Leé el rendimiento simulado</h3><p>El administrador del Vault aporta XLM con <code>accrue</code>. Tus participaciones siguen iguales, pero cada una vale más. Pulsá “Actualizar posición” para verlo. El 5% de APY es un supuesto hipotético, no una ganancia garantizada.</p></div>
            </li>
          </ol>
          <p class="how-note">Esta demo funciona solo en Stellar Testnet, sin dinero real. El retiro todavía se hace llamando a <code>withdraw</code> del contrato Vault desde la CLI; la interfaz no incluye ese botón. Los pasos completos están en el README del proyecto.</p>
        </section>
        <div id="notice" class="notice" role="status" aria-live="polite"></div>
        <aside id="setup" class="setup" hidden>
          <strong>Vault todavía sin configurar</strong><p id="setup-message"></p>
          <p>Creá <code>.env</code> en <code>CimaMeta/</code> con <code>VITE_INVESTOR_ID=...</code> y <code>VITE_VAULT_ID=...</code>, usando los IDs desplegados en Testnet.</p>
        </aside>
      </main>
      <footer><span>CIMA META</span><span>Un plan que crece con vos</span><span>Posición consultada · Stellar Testnet</span></footer>
    </div>`;
}
