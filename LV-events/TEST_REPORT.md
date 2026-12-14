# Local validation report

Validated in the build environment:

- JavaScript syntax: `app.js`, `admin.js`, `api.js`, and `scanner.js` pass `node --check`.
- Apps Script source: `Code.gs` parses under the local JavaScript syntax checker.
- Local logic tests: published-status normalization, Kenyan phone normalization, date-only end-of-day handling, successful payment finalization, late-payment review, and amount-mismatch safeguards passed.
- Archive integrity: ZIP test passed after packaging.

Not tested from this environment:

- Google Apps Script deployment and iframe message round-trip in a live browser.
- Your actual Google Sheet, permissions, Apps Script quotas and email authorization.
- IntaSend sandbox/live credentials, checkout session creation, webhook delivery, payment status response and card/M-Pesa settlement.
- Physical device camera scanning and email delivery.

Complete the sandbox checklist in `README.md` before enabling live payments.
