# EventHub by McOwino — corrected no-Worker release

**Architecture:** GitHub Pages + Google Apps Script + Google Sheets + IntaSend. This package does not use Vercel or Cloudflare Workers.

This release carries forward the sign-in iframe response fix and the published-events fix, and adds safer booking inventory rollback, event end-of-day handling, payment-status verification by IntaSend `checkout_id`, a customer payment-status refresh flow, and a backend health check.

> **Important:** the source has been syntax-checked and its ZIP contents verified. It cannot be honestly described as live-tested against your Google account, spreadsheet, Apps Script deployment or IntaSend merchant account from this environment. You must connect your own keys and run the sandbox/live checks below. No source package can make real payments without those account-side settings.

## Package contents

- `index.html`, `app.js`, `styles.css` — public events, booking and ticket lookup.
- `admin.html`, `admin.js` — administrator console and event/ticket-type creation.
- `scanner.html`, `scanner.js` — QR gate scanner and manual token entry.
- `api.js`, `config.js` — hidden-iframe Apps Script transport and deployment URL.
- `apps-script/Code.gs` — database, authentication, events, reservations, IntaSend checkout/webhook/status verification, tickets and check-in.
- `apps-script/appsscript.json` — Apps Script V8 manifest, Africa/Nairobi timezone.

## 1. Create the Google Sheet and Apps Script backend

1. Create a Google spreadsheet named **EventHub Database**.
2. Copy its spreadsheet ID from the URL.
3. Open **Extensions → Apps Script**.
4. Replace the contents of `Code.gs` with `apps-script/Code.gs` from this ZIP.
5. In **Project Settings → Script Properties**, add these properties:

| Property | Value |
|---|---|
| `SPREADSHEET_ID` | Your spreadsheet ID |
| `INTASEND_PUBLIC_KEY` | Your IntaSend publishable key (`ISPubKey_test_...` for sandbox or live key for production) |
| `INTASEND_SECRET_KEY` | Your matching IntaSend secret key (`ISSecretKey_test_...` or live key) |
| `INTASEND_WEBHOOK_CHALLENGE` | A long random string; use the exact same value in IntaSend webhook settings |
| `PUBLIC_BASE_URL` | Plain HTTPS website origin only, with no trailing slash, path, query string or fragment. Example: `https://your-project.vercel.app` or `https://your-custom-domain.com` |
| `INITIAL_ADMIN_EMAIL` | Email address for the first administrator |
| `INITIAL_ADMIN_PASSWORD` | Temporary password of at least 12 characters |

Do not put the IntaSend secret key, webhook challenge, admin password or spreadsheet ID in the public GitHub repository.

6. Save the Apps Script project.
7. Select and run **`setupEventHub`** once. Authorize the requested spreadsheet access. It creates missing tabs and checks the required header names. If it reports a header mismatch, back up the sheet and correct the header row; do not delete existing booking/payment records.
8. Select and run **`createInitialAdmin`** once. The temporary password Script Property is deleted after the account is created. Keep the password somewhere secure before running this function.
9. (Optional) To create gate staff, set `INITIAL_GATE_EMAIL` and `INITIAL_GATE_PASSWORD` in Script Properties, run **`createGateUser`**, then remove the temporary email property. The password property is deleted by the function.
10. Run **`installCleanupTrigger`** once. This installs a five-minute trigger to release inventory for abandoned unpaid bookings after their 15-minute reservation hold.

## 2. Deploy the Apps Script web app

1. Click **Deploy → New deployment → Web app**.
2. Set **Execute as: Me**.
3. Set **Who has access: Anyone** so the public website and IntaSend webhook can reach the endpoint. The admin and gate operations still require authenticated server-side roles.
4. Deploy and copy the URL ending in `/exec`.
5. Open that `/exec` URL in a browser. The response should be JSON with `service: "EventHub API"`, `status: "ONLINE"`, `database: "CONNECTED"`, and `missingSheets: []`. If it reports an error or missing sheets, fix that before connecting the frontend.

After any `Code.gs` change, go to **Deploy → Manage deployments → Edit → New version → Deploy**. The `/exec` URL normally remains the same when updating the existing deployment.

## 3. Connect and publish the GitHub Pages frontend

1. Open `config.js` and replace the placeholder with your current Apps Script `/exec` URL:

   `window.EVENTHUB_API_URL = "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec";`

2. Upload the **contents** of this ZIP folder to the root of your GitHub repository (not the ZIP file and not an extra nested folder).
3. In GitHub, open **Settings → Pages**. Select **Deploy from a branch**, choose `main` and `/(root)`, then save.
4. Wait for GitHub Pages to publish and open the website over HTTPS.
5. Hard-refresh the website (`Ctrl+Shift+R`). The public event list refreshes on page load, when the tab regains focus, and automatically about once per minute.

## 4. Configure IntaSend payments and webhook

Use sandbox credentials first.

1. Confirm `INTASEND_PUBLIC_KEY` and `INTASEND_SECRET_KEY` belong to the same IntaSend environment (both sandbox or both live).
2. In IntaSend, enable the KES checkout methods you want to accept. The hosted checkout displays the methods enabled for your account, such as M-Pesa and cards where enabled.
3. In IntaSend **Settings → Webhooks**, create a webhook:
   - Endpoint: the deployed Apps Script `/exec` URL.
   - Event: `collection_event`.
   - Challenge: exactly the value in `INTASEND_WEBHOOK_CHALLENGE`.
4. Save the webhook. The backend checks the challenge and independently verifies the invoice status with IntaSend before issuing tickets.
5. Do not treat the redirect back to your website as proof of payment. EventHub uses the IntaSend webhook as the primary real-time signal and can also query payment status using the saved checkout ID when the customer opens **My tickets** and enters the booking reference and email.
6. After successful sandbox testing, replace both API keys with matching live keys, redeploy only if you changed backend code, and ensure the live webhook is configured with the live challenge.

## 5. Event publishing workflow

1. Sign in at `admin.html` using the first admin account.
2. Create an event and select **Publish event**. Draft events are intentionally not shown publicly.
3. Add at least one active ticket category with price and quantity.
4. The event appears on the public site after its next refresh. The public list accepts `PUBLISHED` status even if a sheet cell has different letter casing or surrounding spaces.
5. Set an end date/time. If no end time is supplied, EventHub treats the event as running until the end of its start date, rather than hiding it at midnight.

## 6. Booking and payment lifecycle

- EventHub reserves ticket inventory under a script lock before creating the IntaSend checkout.
- If checkout creation fails, the booking is marked failed and the reserved inventory is released immediately.
- A booking hold lasts 15 minutes. The five-minute cleanup trigger releases abandoned reservations.
- IntaSend webhook events are checked against the secret challenge and then verified against IntaSend's payment-status endpoint. The booking reference, amount and KES currency must match before tickets are issued.
- If a payment arrives after the hold expired or after inventory was released, EventHub marks it `PAID_REVIEW` instead of issuing tickets that may have been sold to someone else.
- After checkout returns to the site, the visitor can open **My tickets**, enter the booking reference and email, and EventHub checks payment status automatically for up to one minute. The visitor can submit again to check later.
- Confirmed tickets are sent to the booking email and can also be retrieved from **My tickets** as QR images. The scanner accepts each valid QR token once.

## 7. Test checklist before going live

- [ ] `/exec` health response shows `ONLINE`, `CONNECTED`, and no missing sheets.
- [ ] Admin can sign in and create a published event.
- [ ] An active ticket category can be added and appears in event details.
- [ ] Public events load; a new event appears within about one minute without a hard refresh.
- [ ] Sandbox checkout opens and shows the methods enabled in your IntaSend sandbox account.
- [ ] Successful test payment changes the booking to `PAID` and creates tickets.
- [ ] `My tickets` retrieves the booking and QR ticket.
- [ ] Failed/cancelled payment releases reserved inventory.
- [ ] Expired booking releases inventory; a later successful payment is marked `PAID_REVIEW` for manual handling.
- [ ] Gate staff can sign in and scan a valid ticket; a second scan is rejected.
- [ ] A normal visitor cannot access admin or gate actions without a valid session and role.

## 8. Troubleshooting

**The `/exec` URL does not show `ONLINE`:** confirm the deployment is a Web App, executes as you, is accessible to Anyone, and has the correct `SPREADSHEET_ID` Script Property. Re-run `setupEventHub` if tabs are missing.

**Sign-in times out:** confirm `config.js` contains the current `/exec` URL (not `/dev` or the editor URL), update the Apps Script deployment to a new version, and hard-refresh GitHub Pages. The iframe bridge uses a unique request ID and posts responses to the top-level site window.

**No events appear:** confirm the event row exists in the `Events` tab, its status is `PUBLISHED`, its start/end values are valid, and the event has not ended. Confirm that the live Apps Script deployment was updated after replacing `Code.gs`.

**Checkout cannot be created:** check that both IntaSend keys are present, match the same environment and belong to an active account. Check the Apps Script execution log for the IntaSend HTTP error. Confirm `PUBLIC_BASE_URL` is set to your plain HTTPS website origin only (for example, `https://your-project.vercel.app`) with no path, query string, fragment, spaces or trailing slash.

**Payment is pending:** verify the `collection_event` webhook URL and exact challenge. The visitor can also use **My tickets** to request a fresh status check. A redirect alone is not proof of payment.

**Tickets are not emailed:** check Apps Script execution logs and the script owner's email quota/authorization. The ticket records and QR retrieval remain available through **My tickets** after payment is confirmed.

## 9. Operational and security limitations

- This is a Google Sheets/Apps Script MVP for low-to-moderate traffic, not a high-demand ticket-drop platform. Google Sheets is not a transactional database; test concurrency with realistic load before launch.
- The public endpoint must be reachable by browsers. Public event listing and booking creation can be targeted by bots. Add a server-verified CAPTCHA/rate-control layer before a large public launch; never put a supposed secret in frontend JavaScript.
- The basic password hash in this MVP is not a substitute for a modern production identity system. Use strong unique passwords, restrict spreadsheet sharing, review Apps Script execution logs, and arrange an independent security review before handling substantial payment volume.
- Live operation depends on your Apps Script authorization, spreadsheet, IntaSend account, webhook delivery and quotas. This package cannot configure or verify those account resources on your behalf.

## IntaSend references

- [Hosted checkout API](https://developers.intasend.com/guides/collections/checkout/)
- [Payment status and checkout ID verification](https://developers.intasend.com/guides/collections/overview/)
- [Webhook payload and challenge verification](https://developers.intasend.com/guides/webhooks/)
