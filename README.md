# Bahi

Bahi (बही, an account book) is a personal expense and investment tracker. It runs in the browser, works offline and can be installed on a phone or computer. There is no server and no account to sign up for: the app is a set of static files, and your data stays on your device and in your own private GitHub repo.

## What it does

- **Reads statements.** Add a Google Pay (India) statement or a bank statement, and the payments are filled in for you. Payments you already recorded are matched, not added twice.
- **Tracks accounts.** Transfers between your own accounts are not counted as spending.
- **Tracks investments.** Mutual funds update from daily prices, gold is tracked by weight, and SIPs add themselves on their day. One entry updates both the bank balance and the investment.
- **Learns your categories.** Sort a name once, and later payments to it are filed the same way.
- **Budgets and loans.** Set a monthly budget, and keep money lent to people apart from spending.
- **Looks how you like.** Themes, layouts, fonts, colours and app icons can all be changed, and your choices sync with your data.

## Set it up

You need two repos: a public one for the app and a private one for your data.

1. Put these files in a **public** repo, for example `bahi`.
2. In that repo, go to **Settings → Pages** and deploy from the `main` branch, folder `/ (root)`. The app opens at `https://YOUR-USERNAME.github.io/bahi/`.
3. Create a **private** repo called `bahi-data`, with a README so that it isn't empty.
4. Create a [fine-grained access token](https://github.com/settings/personal-access-tokens/new) that can reach only `bahi-data`, with **Contents: Read and write**.
5. In Bahi, tap **Not synced**, then enter `YOUR-USERNAME/bahi-data` and the token.
6. Choose a passphrase. Bahi gives you a file called `unlock.json`. Put it next to `index.html` in the public repo. Other devices then ask only for the passphrase.

To install it, open the page in Chrome and choose **Add to Home screen → Install**.

## Everyday use

- Tap **+** to add a payment, money received or a transfer.
- Once a month, open the menu and choose **Add a statement**. Google Pay covers UPI payments. Bank statements add the rest, such as salary, interest, cash withdrawals and automatic payments.
- On Android, you can share a statement file straight to Bahi once it is installed.

### Statement files

| Source | Files |
|---|---|
| Google Pay (India) | PDF |
| Banks | PDF, Excel or CSV with a date, an amount and a running balance on each line |

PDFs with a password work. Excel files with a password do not, so use the PDF instead.

Bahi checks what it reads: Google Pay statements against the totals printed on them, and bank statements against the running balance. If something doesn't agree, it warns you before adding anything. Bank layouts vary, so compare the first import from each bank with the original.

## Privacy and safety

- Statements are read on your device and are not uploaded.
- Your data is stored in the browser and in `data.json` in your private repo. Bahi refuses to connect to a public one.
- Bahi contacts two outside services: GitHub, to sync, and [mfapi.in](https://www.mfapi.in/), for mutual fund prices. The second one sees which funds you look up, but not your units or amounts.
- `unlock.json` holds the token, encrypted with your passphrase (PBKDF2 and AES-GCM). Anyone can download it and try to guess the passphrase, so use a long one.
- If the passphrase or a device is lost, delete the token on GitHub and make a new one.

**Never put these in the public repo:** the access token, bank or Google Pay statements, backups, or any data file from Bahi.

## Backups

**Menu → Backup and files** downloads a full backup or a CSV. GitHub also keeps earlier versions of `data.json` in the history of the private repo.

If your own CSS ever breaks the page, open Bahi with `?plain` at the end of the address to turn it off.

## Updating

Replace the app files in the public repo with the new ones and keep `unlock.json`. Wait a few minutes, then close Bahi and open it again. Your data is not affected.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.css`, `app.js` | The page, its styles and the screens |
| `core.js` | Calculations: reading statements, matching, balances and merging devices |
| `look.js` | Themes and layouts |
| `sw.js` | Offline use and files shared from other apps |
| `manifest*.webmanifest`, `icons/` | Installing the app, one manifest for each icon |
| `fonts/`, `vendor/` | Bundled fonts and libraries |

There is no build step. To run it on your computer, serve the folder and open the address it shows:

```
python3 -m http.server
```

## Credits

- [PDF.js](https://github.com/mozilla/pdf.js) reads PDFs and [SheetJS](https://sheetjs.com/) reads spreadsheets. Both use the Apache 2.0 licence.
- Fonts: Anek, Bricolage Grotesque, Fraunces, Geist, Inter and JetBrains Mono, all under the SIL Open Font License.
- Mutual fund prices come from [mfapi.in](https://www.mfapi.in/).
