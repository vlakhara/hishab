# Shop Hisaab

Employee salary, leave (રજા) and upad (ઉપાડ) book for the shop. Expo (React Native, TypeScript) + Supabase.
Business rules: see [REQUIREMENTS.md](REQUIREMENTS.md).

## Supabase setup (done 18/12/2026)

- Project **My Shop** (`wthlfbxephindtjzqccw`). SQL from `supabase/migrations/0001_init.sql`, `0002_claim_shop.sql`, `0003_settle.sql` and `0004_year.sql` have been run.
- Sign-in: **Google only** for owning the shop. Google Cloud project **Shop Hisaab** has a Web OAuth client whose redirect URI is
  `https://wthlfbxephindtjzqccw.supabase.co/auth/v1/callback`; its Client ID + secret are in Supabase → Authentication → Providers → Google.
- Google consent screen is in **Testing** mode: only Gmail addresses listed under Google Auth Platform → Audience → Test users can sign in.
- Supabase → Authentication → URL Configuration → Redirect URLs: `shophisaab://**` (installed app) and `exp://**` (Expo Go).
- `.env` holds the project URL and the **publishable** key (never the secret key).

### How the one-time sign-in works
First launch shows "Continue with Google". The first Google account that signs in becomes the owner (`claim_shop()` puts it in
`app_users`); every other account is refused and sees nothing. After that the app opens straight to Home.
To link another phone later, sign in there with the **same** Google account.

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
3. Actions → **Android APK** → Run workflow (~15–20 min). Download `shop-hisaab-apk-N` from the run's Artifacts
   (a zip containing `shop-hisaab.apk`).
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

- Only the publishable key is in the app. All data is protected by Row Level Security: only users listed in `app_users` (the first Google account) can read or write.
- No DELETE is granted on any table. Leaves/upad/adjustments are voided, not deleted. Settled salary records and closed years are locked by triggers.
- Salary records and year closings are written only by database functions (stage 3/4).
