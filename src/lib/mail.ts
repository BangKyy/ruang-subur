import "server-only";

type Attachment = { filename: string; content: string }; // content: base64

/**
 * Kirim email transaksional lewat Resend. Tanpa RESEND_API_KEY email hanya dicatat
 * ke log server (mode pengembangan). Kegagalan tidak boleh menggagalkan aksi utama.
 */
export async function sendMail(opts: {
  to: string;
  subject: string;
  lines: string[];
  action?: { url: string; label: string };
  attachments?: Attachment[];
}) {
  const html = `<!doctype html><html lang="id"><body style="font-family:Arial,sans-serif;background:#f6efe3;color:#2a2118;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;padding:24px;border-radius:6px">
<h2 style="color:#a63d2a;margin-top:0">${esc(opts.subject)}</h2>
${opts.lines.map((l) => `<p>${esc(l)}</p>`).join("")}
${opts.action ? `<p><a href="${esc(opts.action.url)}" style="background:#a63d2a;color:#fff;padding:10px 16px;text-decoration:none;border-radius:4px">${esc(opts.action.label)}</a></p>` : ""}
<p style="color:#6b6258;font-size:13px">Ruang Subur — read subur, think lebur.</p></div></body></html>`;

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[mail:dev] ke=${opts.to} subjek="${opts.subject}"\n${opts.lines.join("\n")}${opts.action ? `\n${opts.action.url}` : ""}`);
    return;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: opts.to,
        subject: `${opts.subject} — Ruang Subur`,
        html,
        attachments: opts.attachments,
      }),
    });
    if (!res.ok) console.error("[mail] Resend gagal:", res.status, await res.text());
  } catch (e) {
    console.error("[mail] gagal kirim:", e);
  }
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
