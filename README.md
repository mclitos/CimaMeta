# Cima Meta

Demo de ahorro para una meta personal sobre Stellar Testnet. Vault guarda XLM, emite shares y calcula su valor; Investor permite invertir y consultar la posición. `accrue` simula rendimiento con una transferencia del administrador: no genera intereses reales.

> Demo en Stellar Testnet. No uses Mainnet ni fondos reales.

[![Vista previa de la demo: cinco escenas con la inversión de 100 XLM y el aporte simulado](./CimaMeta-demo.gif)](./cima-meta-testnet.mp4)

▶ **[Ver el video completo (MP4, 60 s)](./cima-meta-testnet.mp4)** · GitHub muestra el MP4 como archivo: usá **Download raw file** para reproducirlo, o abrí [el archivo directo](https://raw.githubusercontent.com/mclitos/CimaMeta/main/cima-meta-testnet.mp4). La imagen de arriba es un resumen animado de las cinco escenas.

La [inversión de 100 XLM](https://stellar.expert/explorer/testnet/tx/0bb31b07db4332115b05134c44832f8e7d976a66c81cc281141f4540b105422d) emitió 100 shares. Tras el [aporte del administrador de 5 XLM](https://stellar.expert/explorer/testnet/tx/5f706cf18c3ea9310f53fa6c540b1411be31c2f914fccc55f15fc2272ea11c94), `position` devolvió `["1000000000","10500000","1050000000"]`: 100 shares × 1,05 = **105 XLM**. Se firmó con Stellar CLI. Otra cuenta de Freighter verá su propia posición, no la de esta demo.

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
| Node.js | 24.14.0 (recomendado; las pruebas usan `node:module` `registerHooks`) |
| Vite | 8.4.2 |
| `@stellar/stellar-sdk` | 17.5.0 |
| `@stellar/freighter-api` | 6.0.1 |
| Rust observado al compilar | `rustc 1.100.0` |
| `soroban-sdk` | 28.0.0 |

El workspace declara Rust 1.91 como mínimo para Soroban SDK 28. Stellar CLI y Freighter no tienen versión fijada en los manifiestos.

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
| Vault | Testnet | `CAJNLP23XDMUF3TXFHU2SX6O432PSTRBPMNAAXF464OWPIDRBFZVWLQ6` |
| Investor | Testnet | `CAZIZ3ALES7JJMSB6BVJZYHTNIS5DI5X72MVEIABEK3YMOGRVFN7WUVW` |

Usá solo un alias de cuenta público ya existente y con fondos de Testnet; no generes identidades ni compartas claves o frases semilla. Para desplegar Vault, el admin del constructor debe ser la cuenta que autoriza `accrue` y aporta el rendimiento simulado.

Para usar el despliegue de la demo, copiá la plantilla `env.example` como `.env`, reiniciá Vite y dejá estos IDs públicos:

```dotenv
VITE_INVESTOR_ID=CAZIZ3ALES7JJMSB6BVJZYHTNIS5DI5X72MVEIABEK3YMOGRVFN7WUVW
VITE_VAULT_ID=CAJNLP23XDMUF3TXFHU2SX6O432PSTRBPMNAAXF464OWPIDRBFZVWLQ6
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

## Cómo se usa la app

La interfaz es la pantalla **Refugio**: fondo de bosque oscuro, una planta ilustrada que se mece con el avance y una brisa de fondo.

1. **Definí tu meta.** Pulsá **Editar mi meta**, escribí el nombre y el monto objetivo en XLM. Se guarda en tu navegador por cuenta y se recupera al recargar.
2. **Conectá Freighter en Testnet.** La app verifica la red y que `Investor.vault_id()` coincida con `VITE_VAULT_ID` antes de habilitar la inversión.
3. **Invertí XLM de prueba.** La app simula, te pide firma y solo envía con tu aprobación.
4. **Simulá un aporte.** **Ver cuánto me acerca** compara un monto contra tu posición y tu meta. No conecta Freighter, no firma y no mueve fondos.
5. **Leé el avance.** El anillo muestra el porcentaje sobre fondo oscuro; después de `accrue`, pulsá **Actualizar posición**.

La misma explicación está dentro de la app, en la sección [Cómo funciona](#como-funciona).

## Interfaz, APY y riesgos

Conectá Freighter en Testnet para ver shares, precio y valor. La pantalla Refugio muestra la meta, su avance y una planta ilustrada; nombre y monto de la meta se guardan localmente por cuenta. **Ver cuánto me acerca** simula un aporte contra la última posición consultada y la meta guardada: no conecta Freighter, no firma ni modifica la posición. Invertir es una acción separada que muestra la solicitud de firma; luego de confirmarse, la posición se vuelve a consultar. El administrador ejecuta `accrue` por CLI y el usuario pulsa **Actualizar posición**. La interfaz no incluye botones para accrue ni retiro.

El APY de **5%** es un supuesto hipotético compuesto anual, no rendimiento observado, pronóstico ni garantía. `accrue` transfiere una cantidad decidida por el admin y no calcula APY. Testnet no tiene valor real, pero consume saldo de prueba y fees. Una configuración de contratos incorrecta, saldo insuficiente, autorización ausente o redondeo de enteros puede hacer fallar una operación o cambiar el resultado.

## Video de 60 segundos

[Ver la demo de Cima Meta](./cima-meta-testnet.mp4) · MP4 sin audio. Reproduce los comandos abreviados, hashes públicos y resultados de la ejecución en Testnet. No es una captura en vivo de Freighter.

GitHub no reproduce MP4 dentro del archivo: pulsá **Download raw file**, o abrí el [archivo directo](https://raw.githubusercontent.com/mclitos/CimaMeta/main/cima-meta-testnet.mp4). El GIF [CimaMeta-demo.gif](./CimaMeta-demo.gif) muestra una escena de cada tramo.

- 0–24 s: contratos e inversión de 100 XLM.
- 24–48 s: posición inicial y aporte simulado con `accrue`.
- 48–60 s: las mismas 100 shares valen 105 XLM.

### Regenerar el video

`tools/render-demo.py` dibuja el MP4 a partir de cinco archivos de texto con los comandos, hashes y resultados reales. Necesita Python 3 con Pillow y `ffmpeg`:

```sh
python3 tools/render-demo.py <directorio-con-evidencia> cima-meta-testnet.mp4
```

El directorio de evidencia debe contener `deploy.txt`, `invest.txt`, `position-before.txt`, `accrue.txt` y `position-after.txt`; el guion solo dibuja ese texto y nunca ejecuta transacciones ni accede a la red.
