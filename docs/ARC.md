# Arc testnet USDC (opt-in)

Circle's Arc testnet is an optional x402 rail. It is **off** unless you set the env below. `wrangler.jsonc` does not set it, so a production deploy of this code keeps today's Solana and Base payments unchanged.

Milypay does not hold customer balances. The buyer signs an EIP-3009 authorisation; [Circle Facilitator Service](https://developers.circle.com/facilitator-service) submits the USDC transfer and pays the gas. PayAI still settles Solana and Base.

## What gets advertised

When the rail is on, every paid `withX402` route (including `GET /au-business/abn/{abn}`) adds one `exact` accept:

| Field | Value |
| --- | --- |
| Network | `eip155:5042002` (Arc testnet, chain id 5042002) |
| Asset | Circle USDC `0x3600000000000000000000000000000000000000` (6 decimals) |
| EIP-712 extra | `{ "name": "USDC", "version": "2" }` |
| Facilitator | `https://api.circle.com/v1/facilitator/x402` |
| Explorer | `https://explorer.testnet.arc.io/tx/…` |

Those values match Circle's `GET /v1/facilitator/x402/supported` `exact` kind for Arc testnet, and `name()` / `decimals()` on the USDC predeploy (checked 15 Dec 2026). RPC: `https://rpc.testnet.arc.io`.

Code: `src/lib/arc.ts` (config and USDC constants), `src/lib/circle-facilitator.ts` (seller proof, `/verify`, `/settle`), `src/lib/x402.ts` (402 accept and the Arc branch). Solana and Base still go to PayAI.

## Server env

Set these in the environment of the process you are running. Do not commit the private key.

```bash
X402_ENABLED=true
ARC_X402=true
ARC_PAY_TO=0xYourReceiveAddress
ARC_SELLER_PRIVATE_KEY=0xYourReceiveAddressKey
```

`ARC_SELLER_PRIVATE_KEY` must be the key for `ARC_PAY_TO`. Circle's keyless trial checks that signature (`Facilitator-Seller-Proof`) on `/verify` and `/settle`. Alternatively set `CIRCLE_API_KEY` from the Circle Developer Console; the seller proof is still sent when the key is present.

Leave `ARC_NETWORK` unset. The default is testnet. Do not point it at Arc mainnet (`eip155:5042`) until you intend to take real USDC.

`ARC_USDC=` (empty) drops the USDC accept.

## Fund a buyer wallet

1. Generate a **new** key and keep it out of git:

   ```bash
   node --input-type=module -e 'import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"; const k = generatePrivateKey(); console.log(privateKeyToAccount(k).address); console.log(k)'
   ```

   Export the key as `MILYPAY_ARC_BUYER_PRIVATE_KEY`. Use a different key from `ARC_SELLER_PRIVATE_KEY`.

2. Open [https://faucet.circle.com](https://faucet.circle.com).
3. Choose **Arc Testnet** and **USDC**.
4. Paste the buyer address from step 1.
5. Complete the captcha and request the drip. Circle's public faucet sends 20 testnet USDC per address every 2 hours. There is no API for that captcha; a person has to click it.
6. Confirm the balance:

   ```bash
   MILYPAY_ARC_BUYER_PRIVATE_KEY=0x… node scripts/arc-x402-demo.mjs --balance
   ```

Testnet USDC has no real-world value. On Arc, gas is also USDC (18-decimal native balance). The x402 payment spends the 6-decimal ERC-20 at the predeploy above. The facilitator pays gas, so the buyer only needs the ERC-20 balance.

## Run the demo

Start Milypay with the server env above (`pnpm dev` is enough). The paid gate only challenges hosts whose `Host` starts with `api.`. The script calls `127.0.0.1` and sets `Host: api.localhost`.

```bash
MILYPAY_ARC_BUYER_PRIVATE_KEY=0x… node scripts/arc-x402-demo.mjs
```

What it does:

1. `GET /api/au-business/abn/55695484756` and prints the Arc line from the 402. It does not pay this call. ABN data needs `ABR_GUID`; without that secret the handler returns 503 and x402 does not settle.
2. Pays `GET /api/au-plates` (the plate catalogue, price `0.001`). That handler needs no upstream secret, so the response is the catalogue plus the Arc transaction hash.

To pay the ABN route itself once `ABR_GUID` is set:

```bash
MILYPAY_DEMO_PATH=/api/au-business/abn/55695484756 \
MILYPAY_DEMO_CHALLENGE_PATH=/api/au-business/abn/55695484756 \
MILYPAY_ARC_BUYER_PRIVATE_KEY=0x… \
node scripts/arc-x402-demo.mjs
```

A zero balance exits with code 2 and the faucet steps. The script does not sign a payment it cannot cover.

On 15 Dec 2026 a local run with an unfunded buyer was sent through anyway, to check the Circle call. Facilitator Service returned HTTP 200 with `isValid: false` and `invalidReason: insufficient_funds`, and echoed the buyer address as `payer`. That is the signature and the seller proof being accepted, and no transfer being submitted. A funded wallet is still required before `/settle` can return a transaction hash.

## Grant video

`docs/arc-grant-demo.md` is the narration and the transcript. It names USDC, Arc, and Circle Facilitator Service, and the files above. It does not claim the production API already lists Arc.
