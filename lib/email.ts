import "server-only";

type Message = { to: string | string[]; subject: string; text: string; replyTo?: string };

/** Sends with Resend when RESEND_API_KEY is set; otherwise prints to the server console (development). */
export async function sendEmail(message: Message) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "Meeting Database <noreply@aasanjose.org>";
  if (!key) {
    console.log(`\n--- email (RESEND_API_KEY not set) ---\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n---\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: message.to, subject: message.subject, text: message.text, reply_to: message.replyTo }),
  });
  if (!res.ok) console.error("Resend error", res.status, await res.text());
}

export function appUrl(path = "") {
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}${path}`;
}
