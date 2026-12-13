import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const siteOrigin = "https://estetica.restaurantedorildo.com.br";
const headers = {
  "Access-Control-Allow-Origin": siteOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: Record<string, unknown>, status = 200, origin = siteOrigin) => new Response(JSON.stringify(body), {
  status,
  headers: { ...headers, "Access-Control-Allow-Origin": origin, "Content-Type": "application/json" },
});
const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
}[char]));

function emailHtml({ title, intro, sender, body, action, actionUrl }: {
  title: string; intro: string; sender: string; body: string; action: string; actionUrl: string;
}) {
  const initial = escapeHtml(sender.trim().charAt(0).toUpperCase() || "S");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
  <body style="margin:0;background:#0b0c0e;font-family:Arial,Helvetica,sans-serif;color:#f5f2ec">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#0b0c0e;padding:32px 12px"><tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#151719;border:1px solid #34302a;border-radius:16px;overflow:hidden">
        <tr><td style="padding:25px 30px;border-bottom:1px solid #34302a"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
          <td width="48" height="48" align="center" valign="middle" bgcolor="#c9a96a" style="border-radius:50%;font-size:24px;font-weight:bold;color:#101010"><img src="${siteOrigin}/favicon.svg" width="48" height="48" alt="${initial}. Spenciere" style="display:block;width:48px;height:48px;border:0;border-radius:50%"></td>
          <td style="padding-left:13px"><strong style="font-size:15px;letter-spacing:2px;color:#fff">SPENCIERE</strong><br><span style="font-size:10px;letter-spacing:1.5px;color:#aaa49a">ESTÉTICA AUTOMOTIVA</span></td>
        </tr></table></td></tr>
        <tr><td style="padding:32px 30px 28px"><p style="font-size:10px;letter-spacing:2px;font-weight:bold;color:#c9a96a;margin:0 0 12px">MENSAGEM DA ÁREA DO CLIENTE</p>
          <h1 style="font-size:25px;line-height:1.25;color:#fff;margin:0 0 12px">${escapeHtml(title)}</h1>
          <p style="font-size:14px;line-height:1.7;color:#c5c1b9;margin:0 0 22px">${escapeHtml(intro)}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#101112;border:1px solid #34302a;border-radius:10px"><tr><td style="padding:18px">
            <p style="font-size:12px;color:#c9a96a;font-weight:bold;margin:0 0 8px">${escapeHtml(sender)}</p>
            <p style="font-size:14px;line-height:1.7;color:#f5f2ec;white-space:pre-wrap;margin:0">${escapeHtml(body)}</p>
          </td></tr></table>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px"><tr><td bgcolor="#c9a96a" style="border-radius:7px"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:14px 20px;color:#141414;text-decoration:none;font-size:13px;font-weight:bold">${escapeHtml(action)} &nbsp;→</a></td></tr></table>
          <p style="font-size:12px;line-height:1.6;color:#8e8b85;margin:22px 0 0">Esta mensagem está vinculada à sua conversa privada na área Spenciere.</p>
        </td></tr>
        <tr><td style="padding:18px 30px 22px;border-top:1px solid #34302a;font-size:10px;letter-spacing:1.5px;color:#c9a96a">PRECISÃO. CUIDADO. PRESENÇA.</td></tr>
      </table><p style="font-size:11px;color:#686762;margin:16px 0 0">© Spenciere Estética Automotiva</p>
    </td></tr></table>
  </body></html>`;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const localDevOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (origin !== siteOrigin && !localDevOrigin) return json({ error: "Origem não permitida." }, 403, "null");
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...headers, "Access-Control-Allow-Origin": origin } });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405, origin);

  const authorization = req.headers.get("authorization") ?? "";
  const apiUrl = Deno.env.get("SUPABASE_URL");
  const apiKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!authorization.startsWith("Bearer ") || !apiUrl || !apiKey) return json({ error: "Sessão inválida." }, 401, origin);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ error: "Dados inválidos." }, 400, origin); }
  const messageId = typeof input.messageId === "string" ? input.messageId : "";
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) return json({ error: "Mensagem inválida." }, 400, origin);

  const supabase = createClient(apiUrl, apiKey, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return json({ error: "Sessão inválida." }, 401, origin);
  const { data: message, error: messageError } = await supabase.from("customer_messages")
    .select("id,customer_id,sender_id,sender_role,body,created_at")
    .eq("id", messageId).maybeSingle();
  if (messageError || !message) return json({ error: "Mensagem não encontrada." }, 404, origin);
  if (message.sender_id !== user.id) return json({ error: "Acesso não autorizado." }, 403, origin);

  const isStaff = message.sender_role === "staff";
  if (isStaff) {
    const { data: roles, error: roleError } = await supabase.from("staff_roles").select("role").eq("user_id", user.id).limit(1);
    if (roleError || !roles?.length) return json({ error: "Acesso não autorizado." }, 403, origin);
  } else if (message.sender_role !== "customer" || message.customer_id !== user.id) {
    return json({ error: "Acesso não autorizado." }, 403, origin);
  }

  const senderId = isStaff ? message.customer_id : user.id;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("full_name,email").eq("id", senderId).maybeSingle();
  if (profileError || !profile) return json({ error: "Perfil não encontrado." }, 404, origin);
  const senderName = isStaff ? "Equipe Spenciere" : (profile.full_name || user.email || "Cliente Spenciere");
  const recipient = isStaff ? profile.email : (Deno.env.get("BUSINESS_NOTIFICATION_TO") ?? Deno.env.get("LEAD_NOTIFICATION_TO"));
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!recipient || !resendKey) return json({ sent: false, reason: "email_not_configured" }, 200, origin);

  const title = isStaff ? "A Spenciere respondeu à sua mensagem." : `Nova mensagem de ${senderName}`;
  const intro = isStaff
    ? "A equipe enviou uma resposta na conversa privada da sua área do cliente."
    : "Um cliente enviou uma mensagem pela área privada da Spenciere.";
  const actionUrl = isStaff ? `${siteOrigin}/cliente.html` : `${siteOrigin}/admin.html#support`;
  const subject = isStaff ? "A Spenciere respondeu à sua mensagem" : `Nova mensagem de cliente — ${senderName}`;
  const from = Deno.env.get("EMAIL_FROM") || "Spenciere Estética Automotiva <contato@auth.restaurantedorildo.com.br>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to: [recipient], subject,
      reply_to: isStaff ? "contato@auth.restaurantedorildo.com.br" : (user.email || undefined),
      html: emailHtml({ title, intro, sender: senderName, body: message.body, action: isStaff ? "ABRIR MINHA CONVERSA" : "ABRIR PAINEL DA EQUIPE", actionUrl }),
      text: `${title}\n\n${intro}\n\n${senderName}:\n${message.body}\n\nAcesse ${actionUrl}`,
    }),
  });
  if (!response.ok) {
    console.error("Resend message notification failed:", await response.text());
    return json({ sent: false, reason: "email_delivery_failed" }, 502, origin);
  }
  return json({ sent: true }, 200, origin);
});
