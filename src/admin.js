import { adminSupabase as supabase, statusLabels, errorMessage } from "../supabase-client.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
const date = (value) => value ? new Date(value).toLocaleDateString("pt-BR") : "—";
const gate = $("#adminGate"), workspace = $("#adminWorkspace"), gateFeedback = $("#gateFeedback");
let user = null, roles = [], currentAssessment = null, currentConversation = null;
let profiles = [], assessments = [], orders = [], messages = [];
const roleLabels = { owner: "Proprietário", admin: "Administrador", manager: "Gerente", employee: "Equipe" };
const assessmentStatuses = ["new", "in_review", "awaiting_info", "quoted", "approved", "closed"];
const orderStatuses = ["scheduled", "received", "washing", "interior", "polishing", "finishing", "ready", "delivered", "cancelled"];

function statusOptions(statuses, current) {
  return statuses.map((status) => `<option value="${status}" ${status === current ? "selected" : ""}>${esc(statusLabels[status])}</option>`).join("");
}

function accessDenied(message) {
  gate.classList.remove("hidden");
  workspace.classList.add("hidden");
  $("#gateTitle").textContent = "Acesso restrito à equipe";
  $("#gateCopy").textContent = message;
  $("#adminLoginForm").classList.add("hidden");
  gateFeedback.innerHTML = '<button class="admin-button subtle" id="deniedSignOut" type="button">Sair desta conta</button>';
  $("#deniedSignOut").addEventListener("click", async () => { await supabase.auth.signOut(); window.location.href = "cliente.html"; });
}

async function connectAdmin(sessionUser) {
  user = sessionUser;
  if (!user) {
    gate.classList.remove("hidden"); workspace.classList.add("hidden");
    $("#gateTitle").textContent = "Entre na sua conta da equipe";
    $("#gateCopy").textContent = "O painel só é liberado para contas autorizadas pela Spenciere.";
    $("#adminLoginForm").classList.remove("hidden");
    $("#adminEmail").textContent = "Acesso protegido";
    return;
  }
  const { data, error } = await supabase.from("staff_roles").select("role").eq("user_id", user.id);
  if (error) { accessDenied("Não foi possível validar a autorização da equipe."); return; }
  roles = data.map((item) => item.role);
  if (!roles.length) { accessDenied("Esta conta não tem permissão administrativa. O proprietário precisa autorizar o acesso."); return; }
  gate.classList.add("hidden"); workspace.classList.remove("hidden");
  $("#adminEmail").textContent = `${user.email || "Equipe"} · ${roles.map((role) => roleLabels[role] || role).join(", ")}`;
  $("#adminSignOut").classList.remove("hidden");
  await loadData();
}

async function loadData() {
  const [profileResult, assessmentResult, orderResult, messageResult, queueResult] = await Promise.all([
    supabase.from("profiles").select("id,full_name,email,phone,created_at").order("created_at", { ascending: false }),
    supabase.from("vehicle_assessments").select("*").order("created_at", { ascending: false }),
    supabase.from("service_orders").select("*,vehicles(make,model,model_year,color,plate)").order("created_at", { ascending: false }),
    supabase.from("customer_messages").select("*").order("created_at", { ascending: true }),
    supabase.from("queue_settings").select("*").eq("id", "current").maybeSingle(),
  ]);
  for (const result of [profileResult, assessmentResult, orderResult, messageResult, queueResult]) if (result.error) throw result.error;
  profiles = profileResult.data || [];
  assessments = assessmentResult.data || [];
  orders = orderResult.data || [];
  messages = messageResult.data || [];
  renderMetrics(); renderCustomers(); renderAssessments(); renderOrders(); renderSupport();
  if (queueResult.data) {
    $("#queueForm").elements.waiting_count.value = queueResult.data.waiting_count;
    $("#queueForm").elements.public_message.value = queueResult.data.public_message || "";
  }
}

function renderMetrics() {
  $("#metricNew").textContent = assessments.filter((item) => item.status === "new").length;
  $("#metricActive").textContent = orders.filter((item) => !["delivered", "cancelled"].includes(item.status)).length;
  $("#metricReady").textContent = orders.filter((item) => item.status === "ready").length;
  $("#metricCustomers").textContent = profiles.length;
}

function renderCustomers() {
  $("#customerRows").innerHTML = profiles.length ? profiles.map((profile) => `
    <tr><td><strong>${esc(profile.full_name || "Cliente")}</strong></td><td>${esc(profile.email)}</td><td>${esc(profile.phone || "—")}</td><td>${date(profile.created_at)}</td></tr>`).join("") : '<tr><td colspan="4">Ainda não há clientes cadastrados.</td></tr>';
}

function renderAssessments() {
  const target = $("#assessmentRows");
  target.innerHTML = assessments.length ? assessments.map((assessment) => {
    const profile = profiles.find((item) => item.id === assessment.customer_id);
    return `<tr class="clickable-row" data-assessment-row="${assessment.id}" aria-label="Abrir avaliação de ${esc(profile?.full_name || "cliente")}">
      <td><strong>${esc(profile?.full_name || "Cliente")}</strong><small>${esc(assessment.make)} ${esc(assessment.model)}${assessment.model_year ? ` · ${assessment.model_year}` : ""}</small></td>
      <td>${esc(assessment.desired_service)}</td><td><span class="assessment-status">${esc(statusLabels[assessment.status] || assessment.status)}</span></td><td>${date(assessment.created_at)}</td></tr>`;
  }).join("") : '<tr><td colspan="4">Nenhuma avaliação recebida ainda.</td></tr>';
  target.querySelectorAll("[data-assessment-row]").forEach((row) => row.addEventListener("click", () => openAssessment(row.dataset.assessmentRow)));
}

function openAssessment(id) {
  currentAssessment = assessments.find((item) => item.id === id);
  if (!currentAssessment) return;
  const item = currentAssessment, profile = profiles.find((p) => p.id === item.customer_id);
  const existingOrder = orders.find((order) => order.assessment_id === item.id);
  const canStart = roles.some((role) => ["owner", "admin", "manager"].includes(role));
  $("#assessmentDetail").innerHTML = `
    <div class="admin-overline">${esc(profile?.full_name || "Cliente")}</div><h3>${esc(item.make)} ${esc(item.model)}</h3>
    <p>${esc(profile?.email || "")} · ${esc(profile?.phone || "Sem WhatsApp")}</p>
    <dl><div><dt>ANO / COR</dt><dd>${esc(item.model_year || "—")} · ${esc(item.color || "—")}</dd></div><div><dt>PLACA / KM</dt><dd>${esc(item.plate || "—")} · ${item.mileage == null ? "—" : esc(item.mileage.toLocaleString("pt-BR"))}</dd></div><div><dt>PINTURA</dt><dd>${esc(conditionLabel(item.paint_condition))}</dd></div><div><dt>INTERIOR</dt><dd>${esc(conditionLabel(item.interior_condition))}</dd></div></dl>
    <p><b>Interesse:</b> ${esc(item.desired_service)}</p><p><b>Observações:</b> ${esc(item.observations || "Nenhuma observação informada.")}</p>
    <form id="assessmentResponseForm"><label>Status<select name="status">${statusOptions(assessmentStatuses, item.status)}</select></label><label>Resposta visível ao cliente<textarea name="response" maxlength="2500" placeholder="Escreva o retorno que aparecerá na área do cliente.">${esc(item.response || "")}</textarea></label><button class="admin-button" type="submit">Salvar retorno</button><p id="assessmentResponseFeedback" class="admin-feedback"></p></form>
    ${existingOrder ? `<p class="admin-access-note">Serviço vinculado: ${esc(existingOrder.service_name)} · ${esc(statusLabels[existingOrder.status])}</p>` : `<form id="startServiceForm" class="admin-form"><div class="form-heading"><b>Iniciar atendimento</b><small>Cria um veículo e uma ordem para o cliente.</small></div><label>Serviço<input name="service_name" required maxlength="160" value="${esc(item.desired_service)}"></label><label>Previsão<input name="scheduled_at" type="date"></label><label>Observação inicial<textarea name="description" maxlength="1500" placeholder="Orientação para o atendimento"></textarea></label><button class="admin-button" type="submit" ${canStart ? "" : "disabled"}>${canStart ? "Aprovar e iniciar serviço" : "Apenas admin ou gerente"}</button><p id="startServiceFeedback" class="admin-feedback"></p></form>`}`;
  $("#assessmentResponseForm").addEventListener("submit", saveAssessmentResponse);
  $("#startServiceForm")?.addEventListener("submit", startService);
}

function conditionLabel(value) { return ({ excellent: "Ótimo", good: "Bom", fair: "Regular", poor: "Precisa de atenção", unknown: "Não informado" })[value] || value; }

async function saveAssessmentResponse(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget), status = String(form.get("status")), response = String(form.get("response") || "").trim();
  const note = $("#assessmentResponseFeedback");
  const { error } = await supabase.from("vehicle_assessments").update({ status, response }).eq("id", currentAssessment.id);
  if (error) { note.textContent = errorMessage(error); return; }
  note.textContent = "Retorno salvo.";
  await loadData();
  openAssessment(currentAssessment.id);
}

async function startService(event) {
  event.preventDefault();
  if (!roles.some((role) => ["owner", "admin", "manager"].includes(role))) return;
  const form = event.currentTarget, values = new FormData(form), button = form.querySelector("button[type=submit]"), note = $("#startServiceFeedback");
  button.disabled = true;
  const { data, error } = await supabase.rpc("start_service_from_assessment", {
    p_assessment_id: currentAssessment.id,
    p_service_name: String(values.get("service_name")).trim(),
    p_scheduled_at: values.get("scheduled_at") || null,
    p_description: String(values.get("description") || "").trim(),
  });
  if (error) { note.textContent = errorMessage(error); button.disabled = false; return; }
  note.textContent = "Serviço iniciado e vinculado ao cliente.";
  const id = currentAssessment.id;
  await loadData(); openAssessment(id);
}

function renderOrders() {
  $("#orderRows").innerHTML = orders.length ? orders.map((order) => {
    const profile = profiles.find((p) => p.id === order.customer_id);
    const vehicle = order.vehicles || {};
    return `<tr><td><strong>${esc(vehicle.make || "Veículo")} ${esc(vehicle.model || "")}</strong><small>${esc(vehicle.plate || "")}</small></td><td>${esc(profile?.full_name || "Cliente")}</td><td>${esc(order.service_name)}</td>
      <td><select class="status-select" data-order-status="${order.id}" aria-label="Status de ${esc(order.service_name)}">${statusOptions(orderStatuses, order.status)}</select></td><td>${date(order.scheduled_at)}</td></tr>`;
  }).join("") : '<tr><td colspan="5">Ainda não há serviços em andamento.</td></tr>';
  $("#orderRows").querySelectorAll("[data-order-status]").forEach((select) => select.addEventListener("change", updateOrderStatus));
}

async function updateOrderStatus(event) {
  const select = event.currentTarget, oldOrder = orders.find((item) => item.id === select.dataset.orderStatus);
  const { error } = await supabase.from("service_orders").update({ status: select.value }).eq("id", select.dataset.orderStatus);
  if (error) { alert(errorMessage(error)); select.value = oldOrder.status; return; }
  const history = await supabase.from("service_history").insert({ order_id: oldOrder.id, customer_id: oldOrder.customer_id, status: select.value, title: `Etapa: ${statusLabels[select.value]}`, details: "A equipe atualizou o andamento do serviço.", created_by: user.id });
  if (history.error) alert(`O status mudou, mas não foi possível registrar o histórico: ${errorMessage(history.error)}`);
  await loadData();
}

$("#queueForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(event.currentTarget);
  const { error } = await supabase.from("queue_settings").upsert({ id: "current", waiting_count: Number(values.get("waiting_count")), public_message: String(values.get("public_message") || "").trim(), updated_by: user.id });
  $("#queueFeedback").textContent = error ? errorMessage(error) : "Informação pública atualizada.";
});

function renderSupport() {
  const grouped = new Map();
  for (const item of messages) if (!grouped.has(item.customer_id) || grouped.get(item.customer_id).created_at < item.created_at) grouped.set(item.customer_id, item);
  const threads = [...grouped.entries()].sort((a, b) => b[1].created_at.localeCompare(a[1].created_at));
  $("#supportThreads").innerHTML = threads.length ? threads.map(([id, item]) => {
    const profile = profiles.find((p) => p.id === id);
    return `<button class="support-thread ${id === currentConversation ? "selected" : ""}" data-thread="${id}"><b>${esc(profile?.full_name || "Cliente")}</b><small>${esc(profile?.email || "")}</small><span>${esc(item.body.slice(0, 100))}</span></button>`;
  }).join("") : '<p class="support-empty">Nenhuma mensagem recebida ainda.</p>';
  $("#supportThreads").querySelectorAll("[data-thread]").forEach((button) => button.addEventListener("click", () => { currentConversation = button.dataset.thread; renderSupport(); }));
  if (currentConversation) {
    const profile = profiles.find((p) => p.id === currentConversation);
    $("#supportThreadTitle").textContent = `${profile?.full_name || "Cliente"} · ${profile?.email || ""}`;
    const thread = messages.filter((item) => item.customer_id === currentConversation);
    $("#supportThreadMessages").innerHTML = thread.map((item) => `<article class="support-admin-message ${item.sender_role === "staff" ? "staff" : "customer"}"><small>${item.sender_role === "staff" ? "Equipe" : "Cliente"} · ${new Date(item.created_at).toLocaleString("pt-BR")}</small><p>${esc(item.body)}</p></article>`).join("");
  }
}

$("#supportReplyForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentConversation) { $("#supportReplyFeedback").textContent = "Selecione uma conversa."; return; }
  const form = event.currentTarget, body = String(new FormData(form).get("body") || "").trim();
  const { data, error } = await supabase.from("customer_messages").insert({ customer_id: currentConversation, sender_id: user.id, sender_role: "staff", body }).select("id").single();
  if (error) { $("#supportReplyFeedback").textContent = errorMessage(error); return; }
  form.reset();
  const notification = await supabase.functions.invoke("notify-customer-message", { body: { messageId: data.id } });
  $("#supportReplyFeedback").textContent = notification.error
    ? "Resposta salva na conversa. Não foi possível enviar o aviso por e-mail agora."
    : !notification.data?.sent
      ? "Resposta salva. O aviso por e-mail aguarda a configuração do Resend."
      : "Resposta enviada. O cliente também foi avisado por e-mail.";
  await loadData();
});

$("#adminLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(event.currentTarget), button = event.currentTarget.querySelector("button");
  button.disabled = true; gateFeedback.textContent = "Validando acesso…";
  const { data, error } = await supabase.auth.signInWithPassword({ email: String(values.get("email")).trim().toLowerCase(), password: String(values.get("password")) });
  button.disabled = false;
  if (error) { gateFeedback.textContent = errorMessage(error); return; }
  try { await connectAdmin(data.user); }
  catch (cause) { gateFeedback.textContent = errorMessage(cause); }
});

$("#adminSignOut").addEventListener("click", async () => { await supabase.auth.signOut(); window.location.href = "cliente.html"; });
$("#refreshData").addEventListener("click", async () => { try { await loadData(); } catch (error) { alert(errorMessage(error)); } });
$("#refreshSupport").addEventListener("click", async () => { try { await loadData(); } catch (error) { $("#supportThreads").textContent = errorMessage(error); } });

try {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  await connectAdmin(session?.user ?? null);
} catch (error) { $("#gateCopy").textContent = errorMessage(error); }
