# Email setup — RM Personal Training

Two separate things send mail for this app:

1. **Supabase Auth** sends the signup confirmation and password-reset emails.
   Their look is defined by `supabase/templates/confirmation.html` and
   `supabase/templates/recovery.html` (wired up in `supabase/config.toml`).
2. **The app** sends activity notifications — account approved / not approved,
   session booked, session cancelled, and a new-booking alert to the trainer.
   Those go out through [Brevo](https://www.brevo.com) from
   `src/lib/email.server.ts`.

Both use the same dark RM.Training layout, so clients see one brand.

## 1. Put the branded confirmation email into Supabase

Supabase stores auth email templates in its own configuration, not in this
repo, so pick one of these:

**Dashboard (fastest)**

1. Project → **Authentication** → **Email Templates** → **Confirm signup**.
2. Subject: `Confirm your RM Personal Training account`
3. Paste the entire body of `supabase/templates/confirmation.html`.
4. Repeat for **Reset password** with `supabase/templates/recovery.html`
   (subject: `Reset your RM Personal Training password`).

**CLI (repeatable)**

```bash
npx supabase login
npx supabase config push --project-ref acsjdegavyhuivjtemci
```

`config push` also sets the Site URL and the localhost / Vercel redirect URLs
from `supabase/config.toml`. Those redirect URLs matter: signup sends
`emailRedirectTo: window.location.origin`, so `http://localhost:8080` must be
allowed while developing and the real domain must be allowed in production.
Set them by hand under **Authentication → URL Configuration** (Site URL plus
Redirect URLs) if you skip the CLI.

## 2. Make the mail actually arrive (Brevo, free)

Supabase's built-in mailer is rate limited to a couple of messages an hour and
is meant for testing only. Brevo's free plan gives **300 emails/day, no card**.

1. Create a free account at <https://www.brevo.com>.
2. **Senders, Domains & Deductible** (Senders & IP) → add the address you want
   mail to come from → click the confirmation link Brevo emails you.
3. **SMTP & API → API keys** → create a key.

Then, in the Supabase dashboard under **Authentication → SMTP Settings**
(Enable custom SMTP):

| Field       | Value                                        |
| ----------- | -------------------------------------------- |
| Host        | `smtp-relay.brevo.com`                       |
| Port        | `587`                                        |
| Username    | your Brevo login email                       |
| Password    | the **SMTP key** from Brevo, not the API key |
| Sender      | the address you verified in step 2           |
| Sender name | `RM Personal Training`                       |

## 3. Environment variables for the app's own notifications

| Variable            | Purpose                                                     |
| ------------------- | ----------------------------------------------------------- |
| `BREVO_API_KEY`     | API key from Brevo → SMTP & API → API keys                  |
| `EMAIL_FROM`        | a sender address verified in Brevo                          |
| `EMAIL_FROM_NAME`   | optional, defaults to `RM Personal Training`                |
| `APP_URL`           | public site URL used in the buttons                         |
| `ADMIN_ALERT_EMAIL` | where new-booking alerts go, default `admin@rmtraining.com` |

Local development: put them in `.env.local` (git-ignored) and restart
`bun run dev`. Deployments: add the same names to the Vercel project and to
Lovable Cloud secrets — never commit the values.

Without `BREVO_API_KEY` and `EMAIL_FROM` the code logs
`[email:mock] to=… :: subject` instead of sending. That is intentional: booking
and approval keep working locally with no mail account.

## What gets emailed

| Trigger                     | Recipient        | Sender module                                      |
| --------------------------- | ---------------- | -------------------------------------------------- |
| Signup                      | client           | Supabase Auth (branded template)                   |
| Password reset              | client           | Supabase Auth (branded template)                   |
| Trainer approves an account | client           | `sendApprovalEmail`                                |
| Trainer denies an account   | client           | `sendDenialEmail`                                  |
| Client books a session      | client + trainer | `sendBookingConfirmation`, `sendAdminBookingAlert` |
| Client cancels a session    | client           | `sendBookingCancellation`                          |
