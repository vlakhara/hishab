# Dukaan

Rate list, stock, reorder list and bills for the shop. Expo (React Native, TypeScript) + Supabase.
(This repo used to hold Shop Hisaab; its code is in git history and `supabase/archive/hisaab/`.)
Business rules: see [REQUIREMENTS.md](REQUIREMENTS.md).

## Supabase setup (done 18/12/2026)

- Project **My Shop** (`wthlfbxephindtjzqccw`). SQL from `supabase/migrations/0101_dukaan_core.sql` has been run (the old Shop Hisaab tables are still there, unused).
- Sign-in: **Google only**. Google Cloud project **Shop Hisaab** has a Web OAuth client whose redirect URI is
  `https://wthlfbxephindtjzqccw.supabase.co/auth/v1/callback`; its Client ID + secret are in Supabase → Authentication → Providers → Google.
- Google consent screen is in **Testing** mode: only Gmail addresses listed under Google Auth Platform → Audience → Test users can sign in.
- Supabase → Authentication → URL Configuration → Redirect URLs: `shophisaab://**` (installed app) and `exp://**` (Expo Go).
- `.env` holds the project URL and the **publishable** key (never the secret key).

### How the one-time sign-in works
First launch shows "Continue with Google". `join_shop()` makes the very first Google account the **owner**. Other accounts get in
only as **helpers**, after the owner adds their Gmail in More → Helpers; anyone else is refused and sees nothing.
Each helper's Gmail must also be a Google **test user** while the consent screen is in Testing mode.
The owner can hand over ownership to a signed-in helper (More → Helpers → Make owner).

## Run

```bash
npm install
npx expo start
```

Open in Expo Go on an Android phone (scan the QR). The first screen has one button, **Continue with Google**. After that the app opens straight to Home.

## Build the APK for Papa's phone (GitHub Actions — no Expo account)

`.github/workflows/android-apk.yml` builds a signed APK on GitHub's machines.

1. Push this project to a **private** GitHub repo (`.env` is git-ignored and never uploaded).
2. Repo → Settings → Secrets and variables → Actions → add three secrets from
   `~/Documents/Personal/shop-hisaab-signing/` (see the README.txt there):
   `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.
3. Actions → **Android APK** → Run workflow (~15–20 min). Download `dukaan-apk-N` from the run's Artifacts
   (a zip containing `dukaan.apk`).
4. On Papa's phone: open the APK, allow "Install unknown apps" once, install. For an update, run the
   workflow again and install over the old app; data and sign-in stay.

The signing key lives **only** in `~/Documents/Personal/shop-hisaab-signing/` and the GitHub secrets. Back it up:
without it, a new APK cannot be installed over the old one.

## Checks

```bash
npm run typecheck
npx expo lint
npm run test:db     # database rules, in an in-memory Postgres
```

## Security model

- Only the publishable key is in the app. Every table has Row Level Security; `anon` gets nothing.
- Roles live in `members` (owner / helper). Helpers can read items, selling rates and their own member row only.
- **Buying rates** are in `item_costs`, readable and writable by the owner only, so a helper's phone can never fetch them.
  Rate history hides buying-rate changes from helpers too.
- Only the owner can add or change items (`save_item`), and members are changed only through owner-only functions.
  No DELETE is granted: items are hidden, not deleted. Every rate change is logged by a trigger.
