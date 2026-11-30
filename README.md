# The Watercolourist's Daughter

Shop site for limited-edition tablecloths printed from the paintings of Lindy Acton.

- `site/` is the website (plain HTML, CSS and JS). GitHub Pages publishes it on every push to `main`.
- `build.mjs` generates the pages in `site/` and the starting content for the Google Sheet. Run `node build.mjs` after editing it.
- `site/admin/` is the shop admin. Until the Google Sheet is connected it runs in preview mode, with edits kept in the visitor's own browser.
- `apps-script/` is the Google Apps Script back end (content, orders, stock, PayFast payment notices).
- `dev/` has a local test server that runs the real Apps Script against a pretend sheet, plus an end-to-end test.
- `SETUP.md` covers connecting the sheet, PayFast and a custom domain.

No keys, passwords or customer data live in this repository: they belong in the Apps Script's script properties and the Google Sheet. The PayFast values in `dev/server.mjs` are PayFast's public sandbox test merchant.
