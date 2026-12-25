# Circle grant demo: narration and transcript

Spoken script for a screen recording under five minutes. Australian English. Say it as written. Do not add usage numbers, revenue, or a claim that Arc is already on https://api.milypay.xyz.

Circle products named: **USDC**, **Arc**, **Circle Facilitator Service**.

## Narration

**0:00** Milypay is a pay-per-call API for Australian data. An agent gets HTTP 402, pays, and gets the response. Today the live API settles USDC on Solana and on Base, through the PayAI facilitator. This recording shows the new option: USDC on Arc testnet, settled by Circle Facilitator Service. It is behind a flag. Production does not turn that flag on.

**0:40** The constants live in `src/lib/arc.ts`. Arc testnet is chain id 5042002, CAIP-2 `eip155:5042002`. The USDC contract is `0x3600000000000000000000000000000000000000`, six decimals. The EIP-712 domain Circle publishes for that token is name `USDC`, version `2`. The rail stays off unless `ARC_X402` is true, `ARC_PAY_TO` is set, and we can sign Circle's seller proof with that address's key. That key is an environment variable. It is not in the repo.

**1:20** `src/lib/x402.ts` builds the 402 challenge. Solana and Base are unchanged. When the Arc flag is on, the same function appends one more accept: scheme `exact`, the Arc network, that USDC contract, and the pay-to address. A client that still picks the first accept keeps paying on Solana.

**1:50** `src/lib/circle-facilitator.ts` is the Circle call. The buyer signature is an EIP-3009 `TransferWithAuthorization`. We POST it to `https://api.circle.com/v1/facilitator/x402/verify`, then to `/settle`. Each call carries `Facilitator-Seller-Proof`, which proves we control the pay-to address. Circle submits the transfer and pays the gas. The receipt link is `explorer.testnet.arc.io`.

**2:30** Here is the running server with the flag on. The script requests the ABN lookup. The 402 lists three exact networks: Solana mainnet, Base (`eip155:8453`), and Arc testnet (`eip155:5042002`). The Arc line is 0.002 USDC to the pay-to address, asset `0x3600…0000`, EIP-712 extra name `USDC` version `2`. The ABN body itself comes from the Business Register, which needs a credential this laptop does not have, so this call stops at the challenge. The plates catalogue is on the same payment gate.

**3:10** The script then requests the plates catalogue and reads the buyer's Arc testnet USDC balance. That balance is zero. The script exits before it signs anything. A person has to open faucet.circle.com, choose Arc Testnet and USDC, paste the buyer address, and complete the captcha. Circle's public faucet has no unattended drip. A separate probe of an unfunded signature came back from Circle Facilitator Service as `insufficient_funds`. That means the seller proof and the EIP-3009 shape were accepted, and no transfer was submitted. There is no transaction hash in this recording.

**3:40** What this is not: it is not Arc mainnet, it is not a customer balance, and it does not replace Solana or Base. Gateway Nanopayments and CCTP are not in this change. To turn the rail on in a deployed worker you set the same env vars. Until you do, the public API does not offer Arc.

## After the faucet (say this only once `balanceOf` is above the price)

Replace the 3:10 paragraph. Do not read it over the unfunded recording, and do not invent the hash.

**3:10** The buyer wallet now holds testnet USDC from the Circle faucet: faucet.circle.com, network Arc Testnet, token USDC. The script signs an EIP-3009 `TransferWithAuthorization` and retries with `PAYMENT-SIGNATURE`. The response is HTTP 200, the catalogue JSON, and the transaction hash. That hash is the USDC transfer Circle settled on Arc testnet. The explorer link is `https://explorer.testnet.arc.io/tx/` plus that hash. Paste the hash from the terminal. Do not reuse an example.

## Transcript

The words above are the transcript. File locations, for the grant form:

| Circle product | Where it appears |
| --- | --- |
| USDC on Arc testnet | `src/lib/arc.ts` (`ARC_USDC`, `ARC_USDC_EXTRA`, `ARC_TESTNET_CAIP2`) |
| USDC in the 402 challenge | `src/lib/x402.ts` (`acceptedAssets`, the Arc block) and `src/lib/settlement-rails.ts` |
| Circle Facilitator Service | `src/lib/circle-facilitator.ts` (`buildSellerProof`, `circleVerify`, `circleSettle`) and `src/lib/x402.ts` (`settleOnArc`) |
| Buyer signing USDC | `scripts/arc-x402-demo.mjs` |

Faucet: https://faucet.circle.com — Arc Testnet, USDC. Facilitator docs: https://developers.circle.com/facilitator-service.
