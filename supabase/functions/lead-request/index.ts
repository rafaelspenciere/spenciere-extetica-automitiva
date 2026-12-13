import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://estetica.restaurantedorildo.com.br";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200, origin = allowedOrigin) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const localDevOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (origin !== allowedOrigin && !localDevOrigin) return json({ error: "Origem não permitida." }, 403, "null");
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin } });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405, origin);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ error: "Dados inválidos." }, 400, origin); }
  // Honeypot: silently accept automated submissions without storing them.
  if (typeof input.company_website === "string" && input.company_website.trim()) return json({ ok: true }, 200, origin);

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const vehicle = typeof input.vehicle === "string" ? input.vehicle.trim() : "";
  const service = typeof input.service === "string" ? input.service.trim() : "";
  const message = typeof input.message === "string" ? input.message.trim() : "";
  const digits = phone.replace(/\D/g, "");
  if (name.length < 2 || name.length > 120 || digits.length < 10 || digits.length > 15 || vehicle.length < 2 || vehicle.length > 120 || service.length < 2 || service.length > 120 || message.length > 2000) {
    return json({ error: "Confira os campos e tente novamente." }, 400, origin);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await supabase.from("lead_requests").insert({ name, phone, vehicle, service, message }).select("id").single();
  if (error) {
    console.error("Lead insert failed:", error.message);
    return json({ error: "Não foi possível registrar sua solicitação agora." }, 500, origin);
  }

  let emailSent = false;
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const recipient = Deno.env.get("LEAD_NOTIFICATION_TO");
  const sender = Deno.env.get("LEAD_NOTIFICATION_FROM");
  if (resendKey && recipient && sender) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: sender,
          to: [recipient],
          subject: `Novo pedido de avaliação — ${name}`,
          text: `Nome: ${name}\nWhatsApp: ${phone}\nVeículo: ${vehicle}\nServiço: ${service}\n\nDetalhes:\n${message || "Não informado"}\n\nSolicitação: ${data.id}`,
        }),
      });
      emailSent = response.ok;
      if (!response.ok) console.error("Resend notification failed:", await response.text());
    } catch (cause) { console.error("Resend notification error:", cause); }
  }

  return json({ ok: true, id: data.id, emailSent }, 201, origin);
});
