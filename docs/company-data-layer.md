# Company-data layer

Free samples, on the demo host only:

| Feature | Route | Source | Attribution |
| --- | --- | --- | --- |
| Business-name search | `GET /au-business/business-names?name=` | Australian Business Register | `ABR_ATTRIBUTION` |
| Deregistered-company status | `GET /au-company/acn/{acn}/status` | ASIC Company Dataset | `ASIC_ATTRIBUTION` |
| Company change history | `GET /au-company/acn/{acn}/history` | ASIC Company Dataset | `ASIC_ATTRIBUTION` |

The credits are in `src/lib/attribution.ts` and on `/terms`. Existing ABN, ACN, and company lookup responses carry the same credits.

## Paid access is off

`COMPANY_DATA_LAYER_PAID` is unset. On any host whose name starts with `api.`, these three routes return HTTP 404 `coming soon` and do not start a payment challenge. They are not in the x402 catalogue.

Do not set `COMPANY_DATA_LAYER_PAID=true` until both of the following are confirmed on the deployed site, not only in this branch:

1. Responses from these routes include the ASIC or Australian Business Register attribution.
2. The terms page at `/terms` shows the same credits.

After that, setting the variable to `true` charges the intended prices, which are AUD inclusive of GST:

- business-name search `0.004`
- deregistered status `0.002`
- change history `0.004`

The open dataset's history is current and former names plus registration and deregistration dates. Officer and share changes are not in that dataset.
