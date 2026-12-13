import { createClient } from "https://esm.sh/@supabase/supabase-js@2.90.1";
import { supabaseConfig } from "./supabase-config.js";

export const supabase = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});


function authErrorMessage(error, fallback) {
  const code = String(error?.code || error?.status || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();
  if (code === "email_exists" || code === "user_already_exists" || message.includes("already registered") || message.includes("already exists")) {
    return "Este e-mail já possui uma conta. Entre na sua conta ou use a recuperação de senha.";
  }
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Confira os dados ou recupere sua senha.";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return "A senha precisa ter pelo menos 8 caracteres e atender aos requisitos de segurança.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar. Verifique também a caixa de spam.";
  }
  if (code === "over_email_send_rate_limit" || message.includes("rate limit")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
  }
  return error?.message || fallback;
}

const normalizeUser = (user) => user ? ({
  ...user,
  $id: user.id,
  name: user.user_metadata?.name || user.user_metadata?.full_name || user.email?.split("@")[0] || ""
}) : null;

export const account = {
  async get() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return normalizeUser(data.user);
  },
  async create({ email, password, name }) {
    const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name } } });
    if (error) throw new Error(authErrorMessage(error, "Não foi possível criar sua conta."));
    return normalizeUser(data.user);
  },
  async createEmailPasswordSession({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw new Error(authErrorMessage(error, "Não foi possível entrar na sua conta."));
    return normalizeUser(data.user);
  },
  async deleteSession() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
  async createRecovery({ email, url }) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: url });
    if (error) throw error;
  }
};

export const appwriteReady = Boolean(supabaseConfig.url && supabaseConfig.publishableKey);
export const appwriteConfig = { tables: { customers: "profiles", vehicles: "vehicles", orders: "service_orders", history: "service_history", queue: "queue_settings", messages: "customer_messages" }, storage: { vehiclePhotos: "vehicle_photos" } };

const unwrap = ({ data, error }) => { if (error) throw error; return data; };
const withLegacyId = (row) => row ? ({ ...row, $id: row.id, $createdAt: row.createdAt || row.created_at, $updatedAt: row.updatedAt || row.updated_at }) : null;

export async function registerAppwriteCustomer({ name, email, password, phone = "" }) {
  const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name, phone } } });
  if (error) throw new Error(authErrorMessage(error, "Não foi possível criar sua conta."));
  if (!data.user) throw new Error("O Supabase não confirmou a criação da conta. Tente novamente.");
  if (!data.session) throw new Error("Conta criada! Enviamos um link de confirmação para seu e-mail. Confirme o endereço e depois entre no portal.");
  await ensureAppwriteCustomerProfile(normalizeUser(data.user), { name, phone });
  return normalizeUser(data.user);
}
export async function ensureAppwriteCustomerProfile(user, extra = {}) {
  const uid = user?.id || user?.$id;
  if (!uid) throw new Error("Sessão inválida. Entre novamente.");
  const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Perfil ainda não foi criado. Saia e entre novamente.");
  if (extra.name || extra.phone) {
    const updates = {};
    if (extra.name) updates.name = extra.name.trim();
    if (extra.phone) updates.phone = extra.phone.trim();
    const { error: updateError } = await supabase.from("profiles").update(updates).eq("id", uid);
    if (updateError) throw updateError;
  }
  return data;
}
export async function loginAppwriteCustomer({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw new Error(authErrorMessage(error, "Não foi possível entrar na sua conta."));
  await ensureAppwriteCustomerProfile(normalizeUser(data.user));
  return normalizeUser(data.user);
}
export async function logoutAppwriteCustomer() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
export async function getAppwriteCustomerProfile(uid) {
  return unwrap(await supabase.from("profiles").select("*").eq("id", uid).maybeSingle());
}
export async function getAppwriteCustomerVehicles(uid) {
  return (unwrap(await supabase.from("vehicles").select("*").eq("customerId", uid).order("createdAt", { ascending: false })) || []).map(withLegacyId);
}
export async function getAppwriteServiceOrders(uid) {
  return (unwrap(await supabase.from("service_orders").select("*").eq("customerId", uid).order("createdAt", { ascending: false })) || []).map(withLegacyId);
}
export async function getAppwriteServiceHistory(orderId) {
  return (unwrap(await supabase.from("service_history").select("*").eq("orderId", orderId).order("createdAt", { ascending: false })) || []).map(withLegacyId);
}
export async function getStaffMembership(uid) {
  const rows = unwrap(await supabase.from("staff_roles").select("role").eq("user_id", uid));
  return rows?.length ? { userId: uid, roles: rows.map(row => row.role), confirm: true } : null;
}
export async function getAppwriteAdminData() {
  const [customers, vehicles, orders, queue] = await Promise.all([
    supabase.from("profiles").select("*").order("createdAt", { ascending: false }).limit(500),
    supabase.from("vehicles").select("*").order("createdAt", { ascending: false }).limit(500),
    supabase.from("service_orders").select("*").order("createdAt", { ascending: false }).limit(500),
    supabase.from("queue_settings").select("*").eq("id", "current").maybeSingle()
  ]);
  const results = [customers, vehicles, orders, queue];
  for (const result of results) if (result.error) throw result.error;
  return { customers: (customers.data || []).map(row => ({ ...row, authUid: row.id })), vehicles: (vehicles.data || []).map(withLegacyId), orders: (orders.data || []).map(withLegacyId), queue: queue.data };
}
export async function createAppwriteVehicleAndOrder({ customer, vehicle, order }) {
  const customerId = customer.authUid || customer.id;
  const insertedVehicle = unwrap(await supabase.from("vehicles").insert({ ...vehicle, customerId }).select().single());
  try {
    const insertedOrder = unwrap(await supabase.from("service_orders").insert({ ...order, scheduledAt: order.scheduledAt || null, customerId, vehicleId: insertedVehicle.id }).select().single());
    await supabase.from("service_history").insert({ orderId: insertedOrder.id, vehicleId: insertedVehicle.id, customerId, status: order.status, title: "Veículo recebido", details: order.description || "Ordem de serviço criada.", createdBy: (await account.get()).id });
    return { vehicle: withLegacyId(insertedVehicle), order: withLegacyId(insertedOrder) };
  } catch (error) {
    await supabase.from("vehicles").delete().eq("id", insertedVehicle.id);
    throw error;
  }
}
export async function updateAppwriteOrderStatus(order, status) {
  const updates = { status, updatedAt: new Date().toISOString() };
  if (status === "received" || status === "washing") updates.startedAt = new Date().toISOString();
  if (status === "ready" || status === "delivered") updates.completedAt = new Date().toISOString();
  const updated = unwrap(await supabase.from("service_orders").update(updates).eq("id", order.$id || order.id).select().single());
  await supabase.from("service_history").insert({ orderId: updated.id, vehicleId: updated.vehicleId, customerId: updated.customerId, status, title: "Status atualizado", details: "Etapa atualizada para " + status, createdBy: (await account.get()).id });
  return withLegacyId(updated);
}
export async function saveAppwriteQueue({ waitingCount, estimatedMinutes = 0, publicMessage = "" }) {
  const user = await account.get();
  return unwrap(await supabase.from("queue_settings").upsert({ id: "current", waitingCount, estimatedMinutes, publicMessage, updatedAt: new Date().toISOString(), updatedBy: user?.id }).select().single());
}
export async function uploadAppwriteVehiclePhoto(file, customerUid) {
  if (!(file instanceof File) || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Selecione uma imagem JPG, PNG ou WebP.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Cada imagem deve ter no máximo 10 MB.");
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = customerUid + "/" + crypto.randomUUID() + "." + ext;
  const { data, error } = await supabase.storage.from("vehicle_photos").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return { $id: data.path, path: data.path };
}
export async function createAppwritePhotoHistory(order, staffUid, fileIds) {
  const { error } = await supabase.from("service_history").insert({ orderId: order.$id || order.id, vehicleId: order.vehicleId, customerId: order.customerId, status: order.status, title: "Fotos adicionadas ao atendimento", details: "A equipe adicionou fotos para acompanhamento do serviço.", photoFileIds: fileIds, createdBy: staffUid });
  if (error) throw error;
}
export async function getAppwriteFileView(fileId) {
  const { data, error } = await supabase.storage.from("vehicle_photos").createSignedUrl(fileId, 3600);
  if (error) throw error;
  return data.signedUrl;
}
export async function getAppwriteQueue() {
  return unwrap(await supabase.from("queue_settings").select("*").eq("id", "current").maybeSingle());
}
export function statusLabel(status) {
  return ({ scheduled:"Agendado", received:"Veículo recebido", washing:"Lavagem em andamento", interior:"Higienização interna", polishing:"Polimento", finishing:"Finalização", ready:"Pronto para retirada", delivered:"Entregue", cancelled:"Cancelado" })[status] || "Em acompanhamento";
}
export async function getCustomerSupportMessages() {
  return unwrap(await supabase.from("customer_messages").select("*").order("createdAt", { ascending: true })).map(withLegacyId);
}
export async function sendCustomerSupportMessage(message) {
  const user = await account.get();
  const profile = await getAppwriteCustomerProfile(user.id);
  const row = unwrap(await supabase.from("customer_messages").insert({ conversationId: user.id, customerUid: user.id, customerName: profile.name, customerEmail: profile.email, senderRole: "customer", senderUid: user.id, message }).select().single());
  return withLegacyId(row);
}
export async function getAdminSupportMessages() {
  return (unwrap(await supabase.from("customer_messages").select("*").order("createdAt", { ascending: false }).limit(1000)) || []).map(withLegacyId);
}
export async function sendAdminSupportMessage(conversationId, message) {
  const user = await account.get();
  const { data: customer, error } = await supabase.from("profiles").select("name,email").eq("id", conversationId).single();
  if (error) throw error;
  const row = unwrap(await supabase.from("customer_messages").insert({ conversationId, customerUid: conversationId, customerName: customer.name, customerEmail: customer.email, senderRole: "staff", senderUid: user.id, message, readByStaff: true, readByCustomer: false }).select().single());
  return withLegacyId(row);
}
