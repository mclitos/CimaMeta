import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {
  Account,
  Address,
  Networks,
  SorobanDataBuilder,
  StrKey,
  scValToNative,
  nativeToScVal,
  rpc,
  TransactionBuilder,
} from '@stellar/stellar-sdk';

const wallet = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1));
const investor = StrKey.encodeContract(Buffer.alloc(32, 2));
const vault = StrKey.encodeContract(Buffer.alloc(32, 3));
const otherVault = StrKey.encodeContract(Buffer.alloc(32, 4));
let mode, signs, sends, polls, op, checks, attemptedTxHash;

const mocked = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@stellar/freighter-api') {
      return mocked('export const { getNetworkDetails, requestAccess, signTransaction } = globalThis.freighter;');
    }
    if (spec === './stellar.js' && ctx.parentURL?.endsWith('/src/main.js')) {
      return mocked('export const { configuredContracts, connectTestnet, invest, loadPosition, validateInvestorVault } = globalThis.ui;');
    }
    if (spec === './style.css') return mocked('');
    return next(spec, ctx);
  },
});

globalThis.freighter = {
  getNetworkDetails: async () => {
    checks++;
    return mode === 'wrong-network'
      ? { network: 'TESTNET', networkPassphrase: Networks.PUBLIC }
      : { network: 'TESTNET', networkPassphrase: Networks.TESTNET };
  },
  requestAccess: async () => ({ address: wallet }),
  signTransaction: async (xdr, options) => {
    signs++;
    assert.deepEqual(options, { networkPassphrase: Networks.TESTNET, address: wallet });
    if (mode === 'denied') return { error: { message: 'User declined' } };
    return { signedTxXdr: xdr, signerAddress: mode === 'wrong-signer' ? 'different' : wallet };
  },
};

const stellar = await import('../src/stellar.js');
function reset(next) {
  mode = next;
  signs = sends = polls = checks = 0;
}

const srv = rpc.Server.prototype;
srv.getAccount = async (address) => new Account(address, '10');
srv.simulateTransaction = async (tx) => {
  op = tx.operations[0];
  const name = op.func.value.functionName.toString();
  const retval = name === 'position'
    ? nativeToScVal([1000000000n, 10500000n, 1050000000n])
    : name === 'vault_id'
      ? new Address(mode === 'wrong-vault' ? otherVault : vault).toScVal()
      : nativeToScVal(1000000000n, { type: 'i128' });
  return {
    _parsed: true,
    latestLedger: 1,
    minResourceFee: '1',
    transactionData: new SorobanDataBuilder(),
    result: { auth: [], retval },
  };
};
srv.sendTransaction = async (tx) => {
  sends++;
  assert.equal(tx.source, wallet);
  if (mode === 'transport') {
    attemptedTxHash = Buffer.from(tx.hash()).toString('hex');
    throw new Error('connection lost');
  }
  return { status: 'PENDING', hash: Buffer.from(tx.hash()).toString('hex') };
};
srv.getTransaction = async () => {
  polls++;
  return { status: mode === 'unknown' ? 'NOT_FOUND' : 'SUCCESS' };
};

test('Testnet guards, actual SDK ABI and single-submit status pipeline', async (t) => {
  t.mock.method(globalThis, 'setTimeout', (fn) => queueMicrotask(fn));
  reset('wrong-network');
  await assert.rejects(stellar.connectTestnet(), {
    message: 'Cambiá Freighter a Testnet para continuar. No se firmó ni envió nada.',
  });
  assert.equal(stellar.configuredContracts({ VITE_INVESTOR_ID: investor }).ready, false);
  assert.equal(stellar.configuredContracts({ VITE_INVESTOR_ID: investor, VITE_VAULT_ID: vault }).ready, true);

  reset('ok');
  assert.equal(await stellar.connectTestnet(), wallet);
  assert.deepEqual(await stellar.loadPosition(investor, wallet), {
    shares: 1000000000n,
    price: 10500000n,
    value: 1050000000n,
  });
  assert.equal(op.func.value.functionName.toString(), 'position');
  assert.equal(scValToNative(op.func.value.args[0]), wallet);
  assert.match(await stellar.invest(investor, wallet, 1000000000n), /^[0-9a-f]{64}$/);
  assert.equal(op.func.value.functionName.toString(), 'invest');
  assert.equal(op.func.value.args[1].type, 'scvI128');
  assert.equal(scValToNative(op.func.value.args[1]), 1000000000n);

  for (const [next, message] of [
    ['denied', 'User declined'],
    ['wrong-signer', 'La firma no corresponde a la cuenta conectada. No se envió nada.'],
  ]) {
    reset(next);
    await assert.rejects(stellar.invest(investor, wallet, 1n), { message });
    assert.equal(sends, 0);
  }

  reset('unknown');
  await assert.rejects(
    stellar.invest(investor, wallet, 1n),
    /^Error: Todavía no hay confirmación\. Resultado desconocido; hash [0-9a-f]{64}\. No se reintentó\.$/,
  );
  assert.equal(sends, 1);
  assert.equal(polls, 24);
});

test('lost send response retains a hash for reconciliation', async () => {
  reset('transport');
  await assert.rejects(stellar.invest(investor, wallet, 1n), (error) => {
    assert.ok(attemptedTxHash);
    assert.ok(error.message.includes(attemptedTxHash));
    return true;
  });
});

test('wallet network changed after connect: do not request a signature', async () => {
  reset('ok');
  await stellar.connectTestnet();
  mode = 'wrong-network';
  await assert.rejects(stellar.invest(investor, wallet, 1n), /Cambiá Freighter a Testnet/);
  assert.equal(signs, 0);
  assert.equal(sends, 0);
});

test('Investor.vault_id must match the configured vault', async () => {
  reset('ok');
  assert.equal(await stellar.validateInvestorVault(investor, vault, wallet), vault);
  assert.equal(op.func.value.functionName.toString(), 'vault_id');
  assert.equal(op.func.value.args.length, 0);

  reset('wrong-vault');
  await assert.rejects(
    stellar.validateInvestorVault(investor, vault, wallet),
    /no coincide con VITE_VAULT_ID/,
  );
});

test('goal progress and confirmed investment with failed refresh', async () => {
  const nodes = new Map();
  const store = new Map();
  let reads = 0;
  let investments = 0;
  globalThis.document = {
    querySelector(key) {
      if (!nodes.has(key)) {
        nodes.set(key, {
          value: '',
          style: { setProperty() {} },
          setAttribute() {},
          addEventListener(type, fn) { this[type] = fn; },
        });
      }
      return nodes.get(key);
    },
  };
  globalThis.localStorage = {
    getItem: (key) => store.get(key),
    setItem: (key, value) => store.set(key, value),
  };
  globalThis.ui = {
    configuredContracts: () => ({ ready: true, investor, vault }),
    connectTestnet: async () => wallet,
    validateInvestorVault: async (id, expected, connected) => {
      assert.equal(id, investor);
      assert.equal(expected, vault);
      assert.equal(connected, wallet);
      if (globalThis.ui.rejectVault) throw new Error('vault mismatch');
      return expected;
    },
    invest: async () => { investments++; return 'a'.repeat(64); },
    loadPosition: async () => {
      if (++reads > 1) throw new Error('read unavailable');
      return { shares: 1000000000n, price: 10500000n, value: 1050000000n };
    },
  };

  await import('../src/main.js');
  const $ = document.querySelector;
  const event = { preventDefault() {} };
  await $('#connect-button').click();
  assert.equal($('#price-value').textContent, '1,05');
  $('#goal-name').value = 'Viaje';
  $('#goal-target').value = '200';
  $('#goal-form').submit(event);
  assert.equal($('#goal-percent').textContent, '52,5%');
  const before = JSON.stringify([...store]);
  $('#goal-target').value = '0';
  $('#goal-form').submit(event);
  assert.equal($('#notice').textContent, 'Indicá una meta en XLM: El monto tiene que ser mayor que cero.');
  assert.equal(JSON.stringify([...store]), before);

  $('#amount').value = '100';
  await $('#invest-form').submit(event);
  assert.equal(investments, 1);
  assert.match($('#notice').textContent, /confirmada/i);
  assert.match($('#notice').textContent, /a{64}/);
  assert.equal($('#amount').value, '');

  globalThis.ui.rejectVault = true;
  await $('#connect-button').click();
  assert.equal($('#wallet-label').textContent, 'Conectá Freighter para consultar tu posición.');
  assert.equal($('#invest-button').disabled, true);
});
