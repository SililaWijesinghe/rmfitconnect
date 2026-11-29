// Transactional email for in-app activity notifications.
//
// Provider: Brevo (https://www.brevo.com). The free plan sends 300 emails a day
// with no card, and the API is one HTTPS POST — no SDK, no extra dependency.
//
// Environment variables (local: .env.local; deployments: host dashboard):
//   BREVO_API_KEY      Brevo → SMTP & API → API keys
//   EMAIL_FROM         a sender address verified in Brevo (Senders & IP)
//   EMAIL_FROM_NAME    optional display name, defaults to "RM Personal Training"
//   APP_URL            public site URL used in email buttons
//   ADMIN_ALERT_EMAIL  where new-booking alerts go (default admin@rmtraining.com)
//
// While BREVO_API_KEY / EMAIL_FROM are unset every send is logged as a mock, so
// local dev and previews keep working without an account.

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const DEFAULT_APP_URL = "https://rmfitconnect.lovable.app";
const DEFAULT_ADMIN_EMAIL = "admin@rmtraining.com";

const COLORS = {
  page: "#07070a",
  card: "#0d0d10",
  border: "#24242a",
  heading: "#f5f5f7",
  text: "#c9c9d1",
  muted: "#8b8b96",
  buttonBg: "#f5f5f7",
  buttonText: "#07070a",
};

export type Delivery = "sent" | "mocked" | "failed";

export function appUrl(): string {
  return (process.env.APP_URL || DEFAULT_APP_URL).replace(/\/+$/, "");
}

export function emailConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** "2030-01-02" → "Wed 2 Jan 2030" */
function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "18:30" → "6:30 pm" */
function formatTime(hhmm: string): string {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

function button(label: string, url: string): string {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 4px;">
      <tr>
        <td align="center" bgcolor="${COLORS.buttonBg}" style="border-radius:8px;">
          <a href="${esc(url)}" style="display:inline-block;padding:14px 26px;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${COLORS.buttonText};text-decoration:none;border-radius:8px;">${esc(label)}</a>
        </td>
      </tr>
    </table>`;
}

function detailRows(rows: Array<[string, string]>): string {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;border-top:1px solid ${COLORS.border};">
      ${rows
        .map(
          ([label, value], index) => `
      <tr>
        <td style="padding:12px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:${COLORS.muted};${index > 0 ? `border-top:1px solid ${COLORS.border};` : ""}">${esc(label)}</td>
        <td align="right" style="padding:12px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:${COLORS.heading};${index > 0 ? `border-top:1px solid ${COLORS.border};` : ""}">${esc(value)}</td>
      </tr>`,
        )
        .join("")}
    </table>`;
}

function layout(opts: {
  preview: string;
  heading: string;
  intro: string;
  rows?: Array<[string, string]>;
  cta?: { label: string; url: string };
  note?: string;
}): string {
  const { preview, heading, intro, rows, cta, note } = opts;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${esc(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:${COLORS.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.page}" style="background-color:${COLORS.page};">
  <tr>
    <td align="center" style="padding:36px 16px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <tr>
          <td style="padding-bottom:22px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td bgcolor="${COLORS.buttonBg}" width="34" height="34" align="center" valign="middle" style="border-radius:8px;font-family:Helvetica,Arial,sans-serif;font-size:13px;font-weight:700;color:${COLORS.buttonText};letter-spacing:-0.02em;">RM</td>
                <td style="padding-left:12px;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:${COLORS.heading};">RM.Training</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td bgcolor="${COLORS.card}" style="background-color:${COLORS.card};border:1px solid ${COLORS.border};border-radius:14px;padding:34px 30px;">
            <p style="margin:0 0 10px;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:${COLORS.muted};">Personal Training</p>
            <h1 style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:26px;line-height:1.25;font-weight:700;letter-spacing:0.01em;text-transform:uppercase;color:${COLORS.heading};">${esc(heading)}</h1>
            <p style="margin:16px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${COLORS.text};">${intro}</p>
            ${rows?.length ? detailRows(rows) : ""}
            ${cta ? button(cta.label, cta.url) : ""}
            ${
              note
                ? `<p style="margin:20px 0 0;padding-top:18px;border-top:1px solid ${COLORS.border};font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:${COLORS.muted};">${note}</p>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td style="padding:24px 6px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.7;color:${COLORS.muted};">
            <strong style="color:${COLORS.text};letter-spacing:0.14em;text-transform:uppercase;">RM Personal Training</strong><br>
            Train harder. Look sharper.<br>
            You are receiving this because you have an RM Personal Training account.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<Delivery> {
  if (!input.to) return "failed";

  if (!emailConfigured()) {
    console.log(`[email:mock] to=${input.to} :: ${input.subject}`);
    return "mocked";
  }

  try {
    const res = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY as string,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          email: process.env.EMAIL_FROM,
          name: process.env.EMAIL_FROM_NAME || "RM Personal Training",
        },
        to: [{ email: input.to }],
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.text,
      }),
    });

    if (!res.ok) {
      console.warn(
        "[email] Brevo rejected the message:",
        res.status,
        (await res.text()).slice(0, 300),
      );
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.warn("[email] send failed:", (error as Error).message);
    return "failed";
  }
}

export async function sendApprovalEmail(input: { to: string; name: string }): Promise<Delivery> {
  const first = input.name.split(" ")[0] || "there";
  return sendEmail({
    to: input.to,
    subject: "You're in — RM Personal Training account activated",
    html: layout({
      preview: "Your account is active. Book your first session.",
      heading: "Your account is live",
      intro: `Welcome to the team, ${esc(first)}. RM has approved your account, so the client hub is open: book 1-hour sessions, keep your health profile current, and check your sessions any time.`,
      rows: [
        ["Status", "Active"],
        ["Sessions", "Morning 06:30–09:30 · Evening 15:30–21:30"],
      ],
      cta: { label: "Book a session", url: `${appUrl()}/book` },
      note: "Slots start on the half hour and fill fast — morning caps at 2 clients, evening at 4.",
    }),
    text: `Welcome to RM Personal Training, ${input.name}! Your account is active.

Book sessions here: ${appUrl()}/book
Morning slots 06:30-09:30 (2 clients), evening slots 15:30-21:30 (4 clients).
Slots start on the half hour.

Train harder. Look sharper.`,
  });
}

export async function sendDenialEmail(input: { to: string; name: string }): Promise<Delivery> {
  const first = input.name.split(" ")[0] || "there";
  return sendEmail({
    to: input.to,
    subject: "Your RM Personal Training application",
    html: layout({
      preview: "An update about your application.",
      heading: "Application not approved",
      intro: `Hi ${esc(first)}, we reviewed your application and can't offer you a place in the training programme right now. That is not a judgement on your goals — it usually comes down to capacity.`,
      cta: { label: "Get in touch", url: `${appUrl()}/` },
      note: "If you think this is a mistake, reply to this email and RM will take another look.",
    }),
    text: `Hi ${input.name}, we reviewed your application and can't offer you a place in the training programme right now. If you think this is a mistake, reply to this email and RM will take another look.

RM Personal Training — ${appUrl()}`,
  });
}

export async function sendBookingConfirmation(input: {
  to: string;
  name: string;
  date: string;
  start: string;
  period: "morning" | "evening" | string;
}): Promise<Delivery> {
  const first = input.name.split(" ")[0] || "there";
  const when = `${formatDate(input.date)} · ${formatTime(input.start)}`;
  return sendEmail({
    to: input.to,
    subject: `Session booked — ${formatDate(input.date)}, ${formatTime(input.start)}`,
    html: layout({
      preview: `Your session is locked in for ${when}.`,
      heading: "Session booked",
      intro: `Locked in, ${esc(first)}. Bring water, a towel and the attitude. Arrive a few minutes early so the hour is all work.`,
      rows: [
        ["Date", formatDate(input.date)],
        ["Time", formatTime(input.start)],
        ["Session", `1 hour · ${input.period === "morning" ? "Morning" : "Evening"}`],
      ],
      cta: { label: "View my sessions", url: `${appUrl()}/my-bookings` },
      note: `Need to change plans? Cancel from My bookings so the slot frees up for someone else.`,
    }),
    text: `Session booked, ${input.name}.

When: ${when} (1-hour session)
Manage it here: ${appUrl()}/my-bookings

Need to change plans? Cancel from My bookings so the slot frees up for someone else.

Train harder. Look sharper.`,
  });
}

export async function sendBookingCancellation(input: {
  to: string;
  name: string;
  date: string;
  start: string;
}): Promise<Delivery> {
  const first = input.name.split(" ")[0] || "there";
  return sendEmail({
    to: input.to,
    subject: `Session cancelled — ${formatDate(input.date)}, ${formatTime(input.start)}`,
    html: layout({
      preview: `Your session on ${formatDate(input.date)} at ${formatTime(input.start)} is cancelled.`,
      heading: "Session cancelled",
      intro: `Done, ${esc(first)}. Your ${formatDate(input.date)} session at ${formatTime(input.start)} is cancelled and the slot is back in the pool.`,
      rows: [
        ["Date", formatDate(input.date)],
        ["Time", formatTime(input.start)],
      ],
      cta: { label: "Rebook", url: `${appUrl()}/book` },
      note: "Consistency is the whole game — put the next session in the calendar now.",
    }),
    text: `Your session on ${formatDate(input.date)} at ${formatTime(input.start)} is cancelled, ${input.name}, and the slot is available again.

Rebook: ${appUrl()}/book`,
  });
}

export async function sendAdminBookingAlert(input: {
  name: string;
  email: string;
  date: string;
  start: string;
  period: "morning" | "evening" | string;
}): Promise<Delivery> {
  const admin = process.env.ADMIN_ALERT_EMAIL || DEFAULT_ADMIN_EMAIL;
  return sendEmail({
    to: admin,
    subject: `New booking — ${input.name}, ${formatDate(input.date)} ${formatTime(input.start)}`,
    html: layout({
      preview: `${input.name} booked ${formatDate(input.date)} at ${formatTime(input.start)}.`,
      heading: "New booking",
      intro: `${esc(input.name)} just booked a session.`,
      rows: [
        ["Client", input.name],
        ["Email", input.email],
        ["Date", formatDate(input.date)],
        ["Time", formatTime(input.start)],
        ["Period", input.period === "morning" ? "Morning" : "Evening"],
      ],
      cta: { label: "Open schedule", url: `${appUrl()}/admin/schedule` },
    }),
    text: `${input.name} (${input.email}) booked ${formatDate(input.date)} at ${formatTime(input.start)} (${input.period}).

Schedule: ${appUrl()}/admin/schedule`,
  });
}
