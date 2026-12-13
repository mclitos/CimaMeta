import {
  Address,
  Contract,
  Networks,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from '@stellar/stellar-sdk';
import { getNetworkDetails, requestAccess, signTransaction } from '@stellar/freighter-api';

const PASS = Networks.TESTNET;
const RPC_URL = 'https://soroban-testnet.stellar.org';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function configuredContracts(env = import.meta.env) {
  const investor = env.VITE_INVESTOR_ID?.trim();
  const vault = env.VITE_VAULT_ID?.trim();
  if (!investor || !vault) return { ready: false, reason: 'Faltan VITE_INVESTOR_ID o VITE_VAULT_ID en el archivo .env.' };
  if (!StrKey.isValidContract(investor) || !StrKey.isValidContract(vault)) {
    return { ready: false, reason: 'Las direcciones configuradas no son IDs de contrato Stellar válidos.' };
  }
  return { ready: true, investor, vault };
}

export async function connectTestnet() {
  const details = await getNetworkDetails();
  if (details.error) throw new Error(details.error.message || 'No se pudo consultar la red de Freighter.');
  if (details.network !== 'TESTNET' || details.networkPassphrase !== PASS) {
    throw new Error('Cambiá Freighter a Testnet para continuar. No se firmó ni envió nada.');
  }
  const access = await requestAccess();
  if (access.error) throw new Error(access.error.message || 'Freighter rechazó el acceso.');
  if (!access.address) throw new Error('Freighter no devolvió una cuenta.');
  return access.address;
}

function server() {
  return new rpc.Server(RPC_URL, { allowHttp: false });
}

function accountAddress(address) {
  return Address.fromString(address).toScVal();
}

async function assertFreighterTestnet() {
  const details = await getNetworkDetails();
  if (details.error) throw new Error(details.error.message || 'No se pudo consultar la red de Freighter.');
  if (details.network !== 'TESTNET' || details.networkPassphrase !== PASS) {
    throw new Error('Cambiá Freighter a Testnet para continuar. No se firmó ni envió nada.');
  }
}

export async function validateInvestorVault(investorId, expectedVaultId, wallet) {
  const rpcServer = server();
  const account = await rpcServer.getAccount(wallet);
  const tx = new TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASS })
    .addOperation(new Contract(investorId).call('vault_id'))
    .setTimeout(30)
    .build();
  const simulation = await rpcServer.simulateTransaction(tx);
  if (simulation.error || !simulation.result) {
    throw new Error(`No se pudo verificar el vault configurado: ${simulation.error || 'sin resultado'}.`);
  }
  const actualVaultId = Address.fromScVal(simulation.result.retval).toString();
  if (actualVaultId !== expectedVaultId) {
    throw new Error('El vault del contrato Investor no coincide con VITE_VAULT_ID. No se habilitó la cuenta.');
  }
  return actualVaultId;
}

async function simulateAndSubmit(wallet, operation) {
  const rpcServer = server();
  const account = await rpcServer.getAccount(wallet);
  const raw = new TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASS })
    .addOperation(operation)
    .setTimeout(30)
    .build();

  const simulation = await rpcServer.simulateTransaction(raw);
  if (simulation.error || !simulation.result) {
    throw new Error(`La simulación falló: ${simulation.error || 'el RPC no devolvió resultado'}. No se envió nada.`);
  }
  const prepared = rpc.assembleTransaction(raw, simulation).build();
  const txHash = [...prepared.hash()].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  await assertFreighterTestnet();
  const signed = await signTransaction(prepared.toXDR(), { networkPassphrase: PASS, address: wallet });
  if (signed.error) throw new Error(signed.error.message || 'Freighter no pudo firmar. No se envió nada.');
  if (!signed.signedTxXdr || signed.signerAddress !== wallet) {
    throw new Error('La firma no corresponde a la cuenta conectada. No se envió nada.');
  }

  let sent;
  try {
    sent = await rpcServer.sendTransaction(TransactionBuilder.fromXDR(signed.signedTxXdr, PASS));
  } catch (error) {
    throw new Error(`No se pudo confirmar el envío al RPC; el resultado es incierto. Revisá la red antes de intentar otra vez. Hash: ${txHash}. ${error.message}`);
  }
  if (sent.status === 'ERROR' || sent.status === 'TRY_AGAIN_LATER' || !sent.hash) {
    throw new Error(`El RPC no aceptó la transacción (${sent.status}). No se reintentó automáticamente.`);
  }

  for (let attempt = 0; attempt < 24; attempt += 1) {
    await wait(2500);
    try {
      const result = await rpcServer.getTransaction(sent.hash);
      if (result.status === rpc.Api.GetTransactionStatus.SUCCESS) return sent.hash;
      if (result.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new Error(`La transacción fue rechazada por la red. Hash: ${sent.hash}`);
      }
    } catch (error) {
      if (error.message.includes('fue rechazada')) throw error;
      // Keep checking this same hash; never submit the action again automatically.
    }
  }
  throw new Error(`Todavía no hay confirmación. Resultado desconocido; hash ${sent.hash}. No se reintentó.`);
}

export async function loadPosition(investorId, wallet) {
  const rpcServer = server();
  const contract = new Contract(investorId);
  const account = await rpcServer.getAccount(wallet);
  const tx = new TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASS })
    .addOperation(contract.call('position', accountAddress(wallet)))
    .setTimeout(30)
    .build();
  const simulation = await rpcServer.simulateTransaction(tx);
  if (simulation.error || !simulation.result) throw new Error(`No se pudo leer tu posición: ${simulation.error || 'sin resultado'}.`);
  const result = scValToNative(simulation.result.retval);
  if (!Array.isArray(result) || result.length !== 3) throw new Error('El contrato devolvió una posición con formato inesperado.');
  return { shares: BigInt(result[0]), price: BigInt(result[1]), value: BigInt(result[2]) };
}

export async function invest(investorId, wallet, amount) {
  const operation = new Contract(investorId).call(
    'invest',
    accountAddress(wallet),
    nativeToScVal(amount, { type: 'i128' }),
  );
  return simulateAndSubmit(wallet, operation);
}
