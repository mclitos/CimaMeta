# Cima Meta

Demo de ahorro para una meta personal sobre Stellar Testnet. Vault guarda XLM, emite shares y calcula su valor; Investor permite invertir y consultar la posición. `accrue` simula rendimiento con una transferencia del administrador: no genera intereses reales.

> Las direcciones de Vault e Investor y el video están pendientes. No uses Mainnet ni fondos reales.

## Inicio rápido

Desde `CimaMeta/`:

```sh
npm ci
npm test
npm run dev
```

Para compilar el frontend: `npm run build`. Vite imprime la URL local en la terminal.

| Herramienta / paquete | Versión comprobada |
|---|---|
| Node.js | 24.14.0 (recomendado; Vite 8 usa `node:module` `registerHooks`) |
| Vite | 8.4.2 |
| `@stellar/stellar-sdk` | 17.5.0 |
| `@stellar/freighter-api` | 6.0.1 |
| Rust observado al compilar | `rustc 1.100.0` |
| `soroban-sdk` | 28.0.0 |

La versión 1.84 del workspace es un `rust-version` declarado, no una afirmación de que baste para compilar Soroban SDK 28. Stellar CLI y Freighter no tienen versión fijada en los manifiestos.

## Contratos y unidades

- **Vault** recibe un admin y un SAC; ofrece `deposit`, `withdraw`, `shares`, `price_per_share` y `accrue`.
- **Investor** enlaza el Vault con `#[contractclient]`; ofrece `invest`, `position` y `vault_id`, y maneja fallos de llamadas con `try_`.
- XLM, shares y precio son enteros `i128` en stroops, con 7 decimales: `1 XLM = 10_000_000` stroops. El precio por share también se escala por `10_000_000`.
- `accrue(amount)` requiere autorización del admin y un vault no vacío. `amount` es una cantidad absoluta de XLM transferida por el admin, no un porcentaje.
- En un vault nuevo, invertir 100 XLM produce 100 shares a precio 1,00. Aportar 5 XLM con accrue lleva el precio a 1,05 y la posición a 105 XLM. Es un ejemplo esperado, no un resultado de Testnet.
- `position(user)` informa `(shares, precio_escalado, valor)`; los cálculos redondean hacia abajo.

## Testnet: configuración y direcciones

El XLM nativo ya tiene un Stellar Asset Contract integrado: **no despliegues un SAC para XLM**. Su ID se deriva localmente con Stellar CLI (sintaxis confirmada por `stellar contract id asset --help`):

```sh
stellar contract id asset --asset native --network testnet
```

ID nativo Testnet: `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.

| Contrato | Red | Dirección |
|---|---|---|
| SAC de XLM nativo | Testnet | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| Vault | Testnet | **Pendiente de despliegue** |
| Investor | Testnet | **Pendiente de despliegue** |

Usá solo un alias de cuenta público ya existente y con fondos de Testnet; no generes identidades ni compartas claves o frases semilla. Para desplegar Vault, el admin del constructor debe ser la cuenta que autoriza `accrue` y aporta el rendimiento simulado.

En `CimaMeta/.env`, configurá ambos IDs una vez desplegados:

```dotenv
VITE_INVESTOR_ID=<ID_DE_INVESTOR_TESTNET>
VITE_VAULT_ID=<ID_DE_VAULT_TESTNET>
```

La app requiere los dos IDs y valida su formato. Investor debe apuntar al mismo Vault que `VITE_VAULT_ID`; comprobalo con `Investor.vault_id()`. En Freighter seleccioná Testnet. La app simula las operaciones antes de solicitar firma; invertir solo se envía tras la aprobación. Después de `accrue`, actualizá la posición manualmente.

## Build y despliegue de contratos

Desde `CimaMeta/`, el build local exitoso de Vault e Investor fue:

```sh
stellar contract build --manifest-path contracts/Cargo.toml --locked --optimize=false
```

WASM generados:

- `contracts/target/wasm32v1-none/release/cima_meta_vault.wasm`
- `contracts/target/wasm32v1-none/release/cima_meta_investor.wasm`

Los siguientes comandos despliegan contratos en Testnet; sustitui los marcadores y usá solo alias existentes y financiados. No despliegues un SAC nativo.

```sh
stellar contract deploy --wasm contracts/target/wasm32v1-none/release/cima_meta_vault.wasm --source-account <ALIAS_ADMIN_EXISTENTE> --network testnet -- --admin <CLAVE_PUBLICA_ADMIN> --token CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
stellar contract deploy --wasm contracts/target/wasm32v1-none/release/cima_meta_investor.wasm --source-account <ALIAS_EXISTENTE> --network testnet -- --vault <ID_VAULT>
```

Guardá los IDs que devuelve el despliegue en el `.env` local. La sintaxis de build y deploy se contrastó con la ayuda local de Stellar CLI.

## Demo CLI: invertir 100, accrue 5, consultar 105 y retirar

Plantilla para un vault recién desplegado y vacío. Las invocaciones envían transacciones y requieren autorizaciones y saldo Testnet. `--user` debe ser la cuenta inversora; `--source` debe poder autorizar esa llamada. El admin de accrue debe coincidir con el admin de Vault.

Invertí 100 XLM (`1_000_000_000` stroops):

```sh
stellar contract invoke --id <ID_INVESTOR> --source <ALIAS_INVERSOR_EXISTENTE> --network testnet -- invest --user <CLAVE_PUBLICA_INVERSOR> --amount 1000000000
```

El admin aporta 5 XLM al Vault (`50_000_000` stroops):

```sh
stellar contract invoke --id <ID_VAULT> --source <ALIAS_ADMIN_EXISTENTE> --network testnet -- accrue --amount 50000000
```

Consultá la posición; en este escenario se esperan 100 shares, precio escalado `10500000` y valor `1050000000` stroops:

```sh
stellar contract invoke --id <ID_INVESTOR> --source <ALIAS_INVERSOR_EXISTENTE> --network testnet -- position --user <CLAVE_PUBLICA_INVERSOR>
```

Retirá las 100 shares desde Vault (redime 105 XLM en el escenario descrito):

```sh
stellar contract invoke --id <ID_VAULT> --source <ALIAS_INVERSOR_EXISTENTE> --network testnet -- withdraw --user <CLAVE_PUBLICA_INVERSOR> --shares 1000000000
```

## Interfaz, APY y riesgos

Conectá Freighter en Testnet para ver shares, precio y valor. Invertir muestra la solicitud de firma; luego de confirmarse, la posición se vuelve a consultar. El administrador ejecuta `accrue` por CLI y el usuario pulsa **Actualizar posición**. La interfaz no incluye botones para accrue ni retiro. Nombre y monto de la meta se guardan localmente por cuenta.

El APY de **5%** es un supuesto hipotético compuesto anual, no rendimiento observado, pronóstico ni garantía. `accrue` transfiere una cantidad decidida por el admin y no calcula APY. Testnet no tiene valor real, pero consume saldo de prueba y fees. Una configuración de contratos incorrecta, saldo insuficiente, autorización ausente o redondeo de enteros puede hacer fallar una operación o cambiar el resultado.

## Video de 60 segundos

Guion sugerido; video pendiente:

| Tiempo | Escena |
|---|---|
| 0–10 s | Presentar la meta y Cima Meta. |
| 10–20 s | Conectar Freighter en Testnet y mostrar posición inicial. |
| 20–32 s | Invertir 100 XLM y aprobar; mostrar 100 shares a precio 1,00. |
| 32–42 s | Admin ejecuta `accrue` por 5 XLM; aclarar que es simulado. |
| 42–52 s | Actualizar: precio 1,05 y valor 105 XLM. |
| 52–60 s | Aclarar APY hipotético y que Testnet no usa fondos reales. |
