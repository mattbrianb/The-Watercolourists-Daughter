# Going live: Matt's setup guide

The site is connected to the `TWD Shop` Google Sheet. Wording, prices, stock and settings saved in the admin show on the live site for everyone. Nobody can pay yet: that needs Georgie's Yoco key (job 3).

There are four jobs, in this order. Total time is about an hour, plus waiting for Yoco to approve the website address.

| # | Job | Who | Time |
|---|-----|-----|------|
| 1 | Connect the Google Sheet | Matt | 15 min |
| 2 | Put the site online (GitHub Pages) | Matt | 15 min |
| 3 | Yoco online payments | **Georgie** (her Yoco account), with Matt | 15 min + approval |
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
7. **Deploy → New deployment → type: Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, then copy the **Web app URL** (ends in `/exec`).
8. **Triggers (clock icon) → Add trigger**: function `checkPayments`, event source *Time-driven*, *Minutes timer*, *Every 5 minutes*. It marks an order paid even if the customer closes the page after paying.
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

## 3. Yoco

Georgie already uses Yoco for in-person sales. The website uses its **Checkout API**, and the money goes to the bank account on her Yoco profile. Keys are like passwords: never put them in this repository, a chat or a screenshot. They go only in Apps Script.

1. Georgie signs in at app.yoco.com and opens the [Checkout API integration](https://app.yoco.com/manage/yoco-connect/integration?name=checkout_api) → **How to connect**.
2. Copy the **test secret key** (`sk_test_...`) and add it as the script property `YOCO_SECRET_KEY`. Test keys work straight away.
3. Under **Verified Domains**, add `https://thewatercolouristsdaughter.co.za`. Yoco reviews it, and the live key stays locked until then.
4. Do job 4 with the test key.
5. Once the domain is approved, replace `YOCO_SECRET_KEY` with the **live secret key** (`sk_live_...`). Checkout opens to everyone within about a minute.

The key itself decides the mode: with a test key, shoppers still see "Online payment is being set up". With no key, checkout is off.

## 4. Test one order

With the test key in place, open https://thewatercolouristsdaughter.co.za/?testpay and buy something in that tab. Use the test card shown in Yoco's *How to connect* page. Then check:

- The thank-you page says the payment has been received.
- The order appears in the admin under **Orders** as **Paid**, with a note saying it was a test.
- Stock went down (if a count was set). Put it back afterwards, and set the test order to Cancelled.
- The confirmation email arrived.

If an order stays on **Awaiting payment**, open Apps Script → **Executions** to see why, and check the `checkPayments` trigger is there. Payment pages expire after 2 hours; orders not paid by then turn to **Payment failed**.

After switching to the live key, do one real purchase of the cheapest item and refund it in the Yoco app.

---

## Things to decide (Matt, not Georgie)

- **Courier fee.** I set R150 as a starting point. Check against your actual courier (The Courier Guy, PUDO lockers, Aramex). Georgie can change it herself in the admin.
- **Where order emails go.** Georgie fills this in under Delivery and settings (it's on her to-do list).
- **Privacy and returns pages.** Selling online in South Africa needs a returns/refunds policy and a privacy notice (POPIA). Once Georgie has the wording, I can add them as pages.

## For later (ask Claude)

- New products or new photos (these need a page and pictures, so they're done in `build.mjs`).
- Live courier quotes by address (The Courier Guy, PUDO lockers).

## Testing locally

`node dev/server.mjs` runs the site at http://localhost:8767 with the real `Code.gs` against a pretend sheet (`dev/data.json`), and a pretend Yoco. First admin sign-in: any username with the password `test` (accounts reset when the server restarts). `node dev/test-flow.mjs` runs checks on checkout, stock, payments, the admin and the waiting list.
