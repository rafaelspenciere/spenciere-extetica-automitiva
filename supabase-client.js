import { createClient } from "https://esm.sh/@supabase/supabase-js@2.90.1";
import { supabaseConfig } from "./supabase-config.js";

export const supabase = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// Keep the staff portal session separate from the customer session so both
// accounts can stay signed in at the same time in one browser.
export const adminSupabase = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
  auth: {
    storageKey: "spenciere-admin-auth",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const statusLabels = {
  new: "Recebida", in_review: "Em avaliação", awaiting_info: "Aguardando você",
  quoted: "Orçamento pronto", approved: "Serviço aprovado", closed: "Concluída",
  scheduled: "Agendado", received: "Veículo recebido", washing: "Lavagem",
  interior: "Higienização interna", polishing: "Polimento", finishing: "Finalização",
  ready: "Pronto para retirada", delivered: "Entregue", cancelled: "Cancelado",
};

export function errorMessage(error) {
  const code = String(error?.code || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) return "E-mail ou senha não conferem.";
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar. Verifique também o spam.";
  if (code === "weak_password" || message.includes("password should")) return "Use uma senha com pelo menos 8 caracteres.";
  if (code === "over_email_send_rate_limit" || message.includes("rate limit")) return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
  if (message.includes("row-level security")) return "Sua conta não tem permissão para esta ação.";
  return error?.message || "Não foi possível concluir. Tente novamente.";
}

export const customerAssessments = () => supabase.from("vehicle_assessments").select("*").order("created_at", { ascending: false });
export const customerOrders = () => supabase.from("service_orders").select("*, vehicles(make,model,model_year,color,plate)").order("created_at", { ascending: false });
export const customerMessages = () => supabase.from("customer_messages").select("*").order("created_at", { ascending: true });
