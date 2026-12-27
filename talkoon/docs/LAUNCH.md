# Launching Talkoon

Do the phases in order. Phase 1 is free and enough to get your first users.

**An adult has to own the Google Play, Stripe and AI accounts.** Google Play requires the account owner to be 18 or over. Ask a parent or guardian to create these and add you as a team member.

## Phase 1: put the web app online (free)

1. Make a free account at [Cloudflare](https://dash.cloudflare.com/sign-up).
2. In the dashboard, open **Workers & Pages**, choose **Create**, then **Pages**, then the option to **upload files**.
3. Name the project `talkoon`.
4. Unzip `Talkoon-web.zip` and drag the folder in. Choose **Deploy**.
5. Open the address it gives you on your phone. In the browser menu choose **Install** or **Add to Home screen**.

You should see the raccoon, be able to finish a session, and still be able to open the app in airplane mode.

## Phase 2: collect feedback (free)

1. Make a Google Form with three questions: what do you like, what is confusing, did anything look wrong in your language.
2. In the `talkoon` folder, copy `.env.example` to `.env` and paste the form's link after `VITE_FEEDBACK_URL=`.
3. In the same file, put a contact email after `VITE_CONTACT_EMAIL=`. It appears on the privacy page, which hides that part until you do. Make a new address for this. Don't use your personal one, because it will be public.
4. Run `npm run build` and upload the `dist` folder as in Phase 1.
5. **Before advertising a language, ask a native or fluent speaker to look through it.** The course was written with AI help and nobody has reviewed it yet.

## Phase 3: Windows and Linux

- Share `Talkoon-Setup-1.0.2.exe`. Windows shows a blue "protected your PC" box because the file isn't signed. People choose **More info**, then **Run anyway**.
- To remove that box, publish through the Microsoft Store, which is free for individuals and signs the app for you.
- Linux users run the `.AppImage` file.

## Phase 4: Google Play ($25 once)

1. The adult signs up at [Play Console](https://play.google.com/console/signup) and pays $25 once.
2. Find your signing key. If you already have `Talkoon-signing-key-PRIVATE.zip`, unzip it and use that. If not, make one. **Back it up in two places and never upload it to GitHub.**
   ```
   keytool -genkeypair -v -keystore talkoon.keystore -alias talkoon -keyalg RSA -keysize 4096 -validity 10000
   ```
3. Build the file Google wants. Set `TALKOON_KEYSTORE` to the key's full path and `TALKOON_KEYSTORE_PASSWORD` to its password, then:
   ```
   npm run android
   cd android
   ./gradlew bundleRelease
   ```
   The result is `android/app/build/outputs/bundle/release/app-release.aab`.
4. In Play Console choose **Create app** and use the texts and pictures in `store/`.
5. New personal accounts must first run a **closed test with at least 12 testers for 14 days in a row**. Start collecting testers early.
6. Fill in **Data safety** and **Target audience** using the answers in `store/listing.md`.

The app's permanent ID on Google Play is `app.talkoon`. If you want a different name, change it before the first upload. It can't be changed later.

## Phase 5: paid plans and the AI tutor

Do this only once people like the free version. The full course stays free. The plans sell the AI tutor.

| Plan | Price | Tutor messages a month | Most the AI can cost you |
|---|---|---|---|
| Plus | $5 | 150 | $3 |
| Pro | $10 | 350 | $7 |
| Max | $20 | 800 | $15 |

With normal use expect about 1.3 cents per message, so roughly $2, $4.60 and $10.60. That is an estimate from the prompt sizes, not a measurement. There is also a monthly limit for everyone together (`MONTHLY_LIMIT_USD`, set to $50). When it is reached the tutor pauses, so a surprise bill can't happen.

1. **AI key.** The adult makes an account at [platform.claude.com](https://platform.claude.com), adds a small prepaid amount and creates a key.
2. **Stripe.** The adult makes an account at [stripe.com](https://stripe.com). Under **Product catalog** make three monthly subscriptions ($5, $10, $20) and copy each price ID (`price_…`). Turn on the **Customer portal** so people can cancel.
3. **Server.** In the `server` folder run these one at a time:
   ```
   npm install
   npx wrangler login
   npx wrangler d1 create talkoon
   ```
   Paste the ID it prints into `wrangler.toml`, along with your web address and the three price IDs. Then:
   ```
   npx wrangler d1 execute talkoon --remote --file schema.sql
   npx wrangler secret put ANTHROPIC_API_KEY
   npx wrangler secret put STRIPE_KEY
   npx wrangler secret put PASS_SECRET
   npx wrangler deploy
   ```
   `PASS_SECRET` is any long random text. Never change it later, or every buyer's pass stops working.
4. **Webhook.** In Stripe, under **Developers > Webhooks**, add the server's address followed by `/stripe`, and choose the `customer.subscription.created`, `.updated` and `.deleted` events. Copy the signing secret and run `npx wrangler secret put STRIPE_WEBHOOK_SECRET`.
5. Put the server's address in `.env` after `VITE_API_URL=`, build and upload again.
6. Use Stripe's **test mode** first. Pay with card `4242 4242 4242 4242`, chat, then cancel. Switch to live keys only when all three work.

Before switching the tutor on:

- Update `public/privacy.html`. It explains which sentence to change.
- Check with an adult about taxes and terms of sale.
- **Android:** Google requires its own payment system for this, and a way to report AI replies inside the app. Neither is built, so the Android app hides buying. A free service such as RevenueCat (free up to a monthly income limit, check their current terms) can connect Google's payments later.
