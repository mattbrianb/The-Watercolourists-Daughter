# Going live: Matt's setup guide

The site is connected to the `TWD Shop` Google Sheet. Wording, prices, stock and settings saved in the admin show on the live site for everyone. Nobody can pay yet: that needs the PayFast account (job 3).

There are four jobs, in this order. Total time is about an hour, plus waiting for PayFast to approve Georgie's account.

| # | Job | Who | Time |
|---|-----|-----|------|
| 1 | Connect the Google Sheet | Matt | 15 min |
| 2 | Put the site online (GitHub Pages) | Matt | 15 min |
| 3 | PayFast account | **Georgie signs up**, Matt connects it | 20 min + approval |
| 4 | Test one order end to end | Matt | 10 min |

---

## 1. Connect the Google Sheet

Done on 16 December 2026, except `ADMIN_PASSWORD` in step 6, which Matt types in himself. The steps are kept in case it has to be rebuilt.

The sheet is the shop's database: products, wording, settings, orders, waiting list and Georgie's to-do list. Georgie never has to open it; the admin portal edits it for her.

1. In your Google Drive, create a new **Google Sheet** called `TWD Shop`. Share it with Georgie (Editor) so she can see orders there too if she likes.
2. In the sheet: **Extensions → Apps Script**.
3. Delete what's in `Code.gs` and paste in the whole of [`apps-script/Code.gs`](apps-script/Code.gs).
4. Click **+ → Script**, name it `Seed`, and paste in the whole of [`apps-script/Seed.gs`](apps-script/Seed.gs).
5. Save. At the top, choose the function **`setup`** and press **Run**. Google asks for permission (it's your own script): allow it. The sheet now has six tabs filled with the starting content.
6. **Project Settings (gear icon) → Script properties → Add**:
   - `ADMIN_PASSWORD`: a setup password, used only for the very first admin sign-in (see "Admin accounts" below)
   - `PAYFAST_SANDBOX`: `yes` (leave the PayFast keys empty for now)
7. **Deploy → New deployment → type: Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, then copy the **Web app URL** (ends in `/exec`).
8. Add one more script property: `WEB_APP_URL` = that URL.
9. Open [`site/js/config.js`](site/js/config.js) and paste the URL between the quotes for `api`.

From now on the website reads the sheet, and Georgie signs into the admin with her own username and password.

> If you change `Code.gs` later: **Deploy → Manage deployments → edit → Version: New version**. Otherwise the old code keeps running.

## Admin accounts

Everyone who manages the shop has their own username and password. Passwords are never stored: only a scrambled (salted and hashed) copy, kept in the script property `ADMIN_USERS`, which people with the sheet open can't see. A sign-in lasts 6 hours from the last thing done in the admin. Five wrong passwords lock that username for 15 minutes.

**The first time (Matt):**
1. Open the admin and sign in with a username of your choice (e.g. `matt`) and the `ADMIN_PASSWORD` setup password. This creates your account; that password then stops working for sign-in.
2. Choose your own password when asked.
3. Under **Your account → Add someone**, add Georgie (e.g. username `georgia`) with a starting password. Tell her it in person or by phone. She chooses her own the first time she signs in.

**Day to day:** anyone signed in can change their own password, add someone, give someone a new starting password if they've forgotten theirs, or remove someone (not themselves), all under **Your account**.

**If everyone is locked out:** in Apps Script, **Project Settings → Script properties**, delete `ADMIN_USERS`. The next sign-in with `ADMIN_PASSWORD` starts the accounts again. Orders and content are not affected.

## 2. Put the site online

Done. The repository `mattbrianb/The-Watercolourists-Daughter` publishes the `site` folder to GitHub Pages on every push to `main` (see `.github/workflows/pages.yml`):

- Site: https://thewatercolouristsdaughter.co.za/ (the old github.io address forwards here)
- Admin: https://thewatercolouristsdaughter.co.za/admin/ (bookmark it on Georgie's phone)

Search engines are allowed (`DRAFT = false` in `build.mjs`). The admin and the thank-you page stay hidden from them.

The domain is registered at Domains.co.za (Matt's account) and its DNS is in Matt's Cloudflare account. Two records, both CNAME to `mattbrianb.github.io` and **DNS only** (grey cloud): the root and `www`. The domain is set under the repo's **Settings → Pages → Custom domain**, and GitHub supplies the HTTPS certificate. Leave the records on DNS only, or GitHub may not be able to renew it.

When you change wording **defaults**, photos or layout in `build.mjs`, run `node build.mjs`, commit and push. Georgie's own edits live in the sheet and are never overwritten by a rebuild.

## 3. PayFast

**Georgie must do the sign-up herself**: it needs her ID, bank details and proof of address, and the money goes to her account. Go to payfast.io → Sign up → individual/sole proprietor.

Once approved, you (with her login, or her sitting with you):

1. PayFast dashboard → **Settings → Developer settings**: copy the **Merchant ID** and **Merchant Key**, then press **Generate passphrase**. PayFast creates it and shows it **only once**, so copy it straight into the script property below. (Generating it also switches on subscriptions and accepts PayFast's terms for them; the shop doesn't use subscriptions.) If it's lost, generate a new one and update the property. Leave *ITN Status* off: checkout sends its own notify address with every payment.
2. Add script properties: `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE`.
3. Keep `PAYFAST_SANDBOX` = `yes` until step 4 passes, then change it to `no`.

The checkout already sends buyers to PayFast with the right total and signature (checked against PayFast's own test system), and PayFast tells the sheet when a payment goes through: the order turns to **Paid**, stock goes down, and Georgie and the buyer both get an email.

## 4. Test one order

With `PAYFAST_SANDBOX` = `yes`, buy a tablecloth on the live site. PayFast's sandbox lets you "pay" with test funds. Then check:

- The order appears in the admin under **Orders** as **Paid** (refresh after a minute).
- Stock went down (if a count was set).
- The order email arrived at the address in **Delivery and settings**.

If the order stays on **Awaiting payment**, PayFast's notice didn't reach the script: open Apps Script → **Executions** to see why, and make sure `WEB_APP_URL` is the `/exec` URL.

Then set `PAYFAST_SANDBOX` to `no`, and do one real purchase of the cheapest item and refund it from the PayFast dashboard.

---

## Things to decide (Matt, not Georgie)

- **Courier fee.** I set R150 as a starting point. Check against your actual courier (The Courier Guy, PUDO lockers, Aramex). Georgie can change it herself in the admin.
- **Where order emails go.** Georgie fills this in under Delivery and settings (it's on her to-do list).
- **Privacy and returns pages.** Selling online in South Africa needs a returns/refunds policy and a privacy notice (POPIA). Once Georgie has the wording, I can add them as pages.

## For later (ask Claude)

- New products or new photos (these need a page and pictures, so they're done in `build.mjs`).
- Live courier quotes by address (The Courier Guy, PUDO lockers).

## Testing locally

`node dev/server.mjs` runs the site at http://localhost:8767 with the real `Code.gs` against a pretend sheet (`dev/data.json`), using PayFast's public sandbox test merchant. First admin sign-in: any username with the password `test` (accounts reset when the server restarts). `node dev/test-flow.mjs` runs checks on checkout, stock, payments, the admin and the waiting list.
