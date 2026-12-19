# KalamCulture — deployment guide

This starter contains:
- `public/`: static storefront
- `worker/index.js`: Cloudflare Worker API and protected PDF delivery
- `wrangler.toml`: Worker and R2 binding configuration

## Important before going live
1. Replace the sample e-book title/description/cover text if your final PDF differs.
2. Upload your own final PDF to the private R2 bucket using this exact object key:
   `ebooks/first-job-without-experience.pdf`
3. Do not make the R2 bucket public.
4. Set up a Razorpay account and complete KYC. Use TEST keys first.
5. This starter charges exactly ₹99 for the one listed product. Change `PRICE_PAISE` and the storefront price together if needed.
6. Add/confirm your actual privacy, terms, refund and contact details before accepting live payments. The policy pages included are templates, not legal advice.
7. The download token expires after 15 minutes. A customer can re-open the payment success link only while the token is valid; build an authenticated order-history/resend flow later if you need persistent access.

## Cloudflare setup (mobile-friendly via dashboard)
A. Create a Cloudflare account and add `kalamculture.in`.
B. In DNS, use the nameservers Cloudflare gives you at GoDaddy. Do not guess nameservers. Keep email-related MX/TXT records if you use domain email.
C. Create a Pages project and upload the contents of `public/` (or connect a Git repository). Add custom domain `kalamculture.in` and optionally `www.kalamculture.in`.
D. Create an R2 bucket named `kalamculture-ebooks` and upload the PDF with the exact object key above. Keep public access disabled.
E. Deploy the Worker using Wrangler (CLI) or the Cloudflare dashboard. The Worker source is `worker/index.js`. Bind the R2 bucket as `EBOOKS`.
F. Add Worker secrets:
   - `RAZORPAY_KEY_ID` = Razorpay key ID
   - `RAZORPAY_KEY_SECRET` = Razorpay key secret
   - `DOWNLOAD_TOKEN_SECRET` = a long random secret (at least 32 random characters)
G. Set Worker variable `SITE_HOST=kalamculture.in`.
H. Route the Worker API paths to the Worker:
   - `kalamculture.in/api/*`
   - `kalamculture.in/download`
   Keep the Pages site serving all other paths.
   If your Cloudflare setup cannot attach these routes alongside Pages, use a Worker with static assets or a separate API subdomain and update `public/app.js` to call that API origin with strict CORS.
I. In `public/app.js`, the checkout script is already loaded. Razorpay key ID is returned by the Worker; the secret stays only in Worker secrets.

## Razorpay
- Create the account and complete the required verification.
- Use Test Mode first. Add test Key ID and Key Secret as Worker secrets.
- Test a complete ₹99 payment and ensure payment is captured and the PDF downloads.
- Only after testing, switch Worker secrets to Live API keys.
- Enable automatic capture in Razorpay if available for your account, because the Worker only releases the PDF after Razorpay reports `captured`.
- Do not share your Key Secret or upload it to the public website/repository.

## Local file structure
- `public/index.html`
- `public/styles.css`
- `public/app.js`
- `public/privacy.html`
- `public/terms.html`
- `public/refund.html`
- `worker/index.js`
- `wrangler.toml`

## Test checklist
- [ ] Website loads on the custom domain over HTTPS.
- [ ] Checkout creates an order for ₹99.
- [ ] Payment signature is verified server-side.
- [ ] Razorpay confirms the payment is captured.
- [ ] PDF downloads from private R2 storage.
- [ ] Invalid/expired download token is rejected.
- [ ] Refund/contact policy is accurate.
