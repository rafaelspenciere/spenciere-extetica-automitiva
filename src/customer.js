import { supabase, statusLabels, errorMessage } from "../supabase-client.js";

const $ = (selector, root = document) => root.querySelector(selector);
const authArea = $("#authArea");
const authForm = $("#authForm");
const feedback = $("#authFeedback");
const submit = $("#authSubmit");
const dashboard = $("#customerDashboard");
let mode = "login";
let currentUser = null;
let confirmationEmail = "";
let resendTimer = 0;
let resendInterval = null;

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
}[char]));
const authRedirect = new URL("cliente.html", window.location.origin).href;
const dateLabel = (value) => value ? new Date(value).toLocaleDateString("pt-BR") : "—";
const notify = (message) => {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3500);
};

function setMode(next) {
  mode = next;
  document.querySelectorAll("[data-auth-mode]").forEach((button) => button.classList.toggle("active", button.dataset.authMode === mode));
  $("#nameField").classList.toggle("hidden", mode !== "register");
  $("#phoneField").classList.toggle("hidden", mode !== "register");
  $("#nameField input").required = mode === "register";
  submit.innerHTML = mode === "register" ? 'Criar minha conta <span>↗</span>' : 'Entrar na minha conta <span>↗</span>';
  $("#forgotPassword").classList.toggle("hidden", mode !== "login");
  $("#resendConfirmation").classList.add("hidden");
  feedback.textContent = "";
  if (mode === "register" && confirmationEmail && $('input[name="email"]')?.value.trim().toLowerCase() === confirmationEmail) {
    submit.disabled = true;
    submit.textContent = "Confirme seu e-mail";
    $("#resendConfirmation").classList.remove("hidden");
    feedback.textContent = "Já solicitamos a confirmação deste cadastro. Confira sua caixa de entrada e o spam antes de pedir outro link.";
  } else {
    submit.disabled = false;
  }
}
document.querySelectorAll("[data-auth-mode]").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.authMode)));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(authForm);
  const email = String(form.get("email")).trim().toLowerCase();
  const password = String(form.get("password"));
  submit.disabled = true;
  submit.textContent = "Aguarde…";
  feedback.textContent = "";
  if (mode === "register" && confirmationEmail === email) {
    feedback.textContent = "A confirmação deste cadastro já foi solicitada. Confira sua caixa de entrada e o spam; use o botão de reenvio após o intervalo indicado.";
    submit.disabled = true;
    submit.textContent = "Confirme seu e-mail";
    $("#resendConfirmation").classList.remove("hidden");
    return;
  }
  try {
    if (mode === "register") {
      const name = String(form.get("full_name")).trim();
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: name, phone: String(form.get("phone") || "").trim() }, emailRedirectTo: authRedirect },
      });
      if (error) throw error;
      if (data.session) await showDashboard(data.user);
      else if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
        setMode("login");
        feedback.textContent = "Não foi possível iniciar um novo cadastro. Tente entrar pela aba Entrar ou recupere sua senha. Se ainda estiver aguardando confirmação, use o link mais recente após o intervalo de envio.";
      }
      else {
        confirmationEmail = email;
        submit.disabled = true;
        submit.textContent = "Confirme seu e-mail";
        feedback.textContent = "Solicitação enviada. Abra o link mais recente enviado ao seu e-mail e confira também o spam. Não tente criar a conta novamente.";
        $("#resendConfirmation").classList.remove("hidden");
        startResendCooldown(60);
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await showDashboard(data.user);
    }
  } catch (error) {
    feedback.textContent = errorMessage(error);
    if (mode === "register" && (error?.code === "over_email_send_rate_limit" || /rate limit|too many requests/i.test(error?.message || ""))) {
      confirmationEmail = email;
      submit.disabled = true;
      submit.textContent = "Aguarde para confirmar";
      $("#resendConfirmation").classList.remove("hidden");
      feedback.textContent = "O envio de confirmação atingiu o limite temporário. Confira a mensagem mais recente e o spam. Aguarde alguns minutos antes de reenviar; não crie outra conta.";
      startResendCooldown(180);
    }
  } finally {
    if (!(mode === "register" && confirmationEmail === email)) {
      submit.disabled = false;
      submit.innerHTML = mode === "register" ? 'Criar minha conta <span>↗</span>' : 'Entrar na minha conta <span>↗</span>';
    }
  }
});

function startResendCooldown(seconds) {
  clearInterval(resendInterval);
  resendTimer = seconds;
  const button = $("#resendConfirmation");
  button.disabled = true;
  const update = () => {
    button.textContent = resendTimer > 0 ? `Aguarde ${resendTimer}s para reenviar` : "Reenviar confirmação de e-mail";
    if (resendTimer <= 0) {
      button.disabled = false;
      clearInterval(resendInterval);
      resendInterval = null;
    }
    resendTimer -= 1;
  };
  update();
  resendInterval = window.setInterval(update, 1000);
}

$('input[name="email"]')?.addEventListener("input", (event) => {
  if (confirmationEmail && event.currentTarget.value.trim().toLowerCase() !== confirmationEmail) {
    confirmationEmail = "";
    submit.disabled = false;
    submit.innerHTML = mode === "register" ? 'Criar minha conta <span>↗</span>' : 'Entrar na minha conta <span>↗</span>';
    $("#resendConfirmation").classList.add("hidden");
    feedback.textContent = "";
  }
});

$("#resendConfirmation").addEventListener("click", async () => {
  if (resendTimer > 0) return;
  const email = String(new FormData(authForm).get("email") || "").trim().toLowerCase();
  if (!email) { feedback.textContent = "Digite seu e-mail para receber um novo link."; return; }
  const button = $("#resendConfirmation");
  button.disabled = true;
  feedback.textContent = "Solicitando um novo link…";
  try {
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: authRedirect } });
    if (error) throw error;
    confirmationEmail = email;
    feedback.textContent = "Se o cadastro estiver pendente, enviaremos um novo link. Confira a caixa de entrada e o spam.";
    startResendCooldown(60);
  } catch (error) {
    feedback.textContent = error?.code === "over_email_send_rate_limit" || /rate limit|too many requests/i.test(error?.message || "")
      ? "O envio ainda está temporariamente limitado. Confira seu e-mail e aguarde alguns minutos antes de tentar de novo."
      : errorMessage(error);
    startResendCooldown(180);
  }
});

$("#forgotPassword").addEventListener("click", async () => {
  const email = String(new FormData(authForm).get("email") || "").trim().toLowerCase();
  if (!email) { feedback.textContent = "Digite seu e-mail para receber a recuperação de senha."; return; }
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: new URL("reset-password.html", window.location.origin).href });
  feedback.textContent = error ? errorMessage(error) : "Se o e-mail estiver cadastrado, enviaremos um link para criar outra senha.";
});

async function loadAssessments() {
  const { data, error } = await supabase.from("vehicle_assessments").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  const target = $("#assessmentList");
  target.innerHTML = data.length ? data.map((item) => `
    <article class="assessment-item"><div class="assessment-item-top"><span class="assessment-status">${esc(statusLabels[item.status] || item.status)}</span><small>${dateLabel(item.created_at)}</small></div>
      <h4>${esc(item.make)} ${esc(item.model)}${item.model_year ? ` · ${esc(item.model_year)}` : ""}</h4>
      <p>${esc(item.desired_service)} · Pintura: ${esc(conditionLabels[item.paint_condition] || item.paint_condition)} · Interior: ${esc(conditionLabels[item.interior_condition] || item.interior_condition)}</p>
      ${item.observations ? `<p>${esc(item.observations)}</p>` : ""}${item.response ? `<p class="assessment-response"><b>Retorno da equipe:</b> ${esc(item.response)}</p>` : ""}
    </article>`).join("") : '<div class="portal-empty">Suas avaliações aparecerão aqui assim que você enviar o primeiro pedido.</div>';
}

const conditionLabels = { excellent: "Ótimo", good: "Bom", fair: "Regular", poor: "Precisa de cuidado", unknown: "Não sei" };
async function loadOrders() {
  const { data, error } = await supabase.from("service_orders").select("*, vehicles(make,model,model_year,color,plate)").order("created_at", { ascending: false });
  if (error) throw error;
  $("#orderList").innerHTML = data.length ? data.map((order) => `
    <article class="order-item"><div class="order-item-top"><span class="assessment-status">${esc(statusLabels[order.status] || order.status)}</span><small>${dateLabel(order.updated_at)}</small></div>
      <h4>${esc(order.vehicles?.make || "Veículo")} ${esc(order.vehicles?.model || "")} · ${esc(order.service_name)}</h4>
      <p>${esc(order.description || "A equipe atualizará as etapas do seu atendimento por aqui.")}</p>
      ${order.scheduled_at ? `<p>Previsão: ${dateLabel(order.scheduled_at)}</p>` : ""}
    </article>`).join("") : '<div class="portal-empty">Quando a equipe iniciar um serviço para você, o acompanhamento aparecerá aqui.</div>';
}

async function loadMessages() {
  const { data, error } = await supabase.from("customer_messages").select("*").order("created_at", { ascending: true });
  if (error) throw error;
  $("#messageList").innerHTML = data.length ? data.map((message) => `
    <article class="message-item ${message.sender_role === "customer" ? "mine" : "team"}"><small>${message.sender_role === "staff" ? "Equipe Spenciere" : "Você"} · ${new Date(message.created_at).toLocaleString("pt-BR")}</small>${esc(message.body)}</article>`).join("") : '<p class="support-empty">Ainda não há mensagens. Você pode enviar uma dúvida para a equipe.</p>';
}

function bindDashboard() {
  dashboard.querySelectorAll("[data-dashboard-tab]").forEach((button) => button.addEventListener("click", () => {
    dashboard.querySelectorAll("[data-dashboard-tab]").forEach((item) => item.classList.toggle("active", item === button));
    dashboard.querySelectorAll("[data-dashboard-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.dashboardPanel !== button.dataset.dashboardTab));
  }));

  $("#assessmentForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    const formData = new FormData(form);
    const note = $("#assessmentFeedback");
    button.disabled = true;
    button.textContent = "Enviando avaliação…";
    try {
      const result = await supabase.from("vehicle_assessments").insert({
        customer_id: currentUser.id,
        make: String(formData.get("make")).trim(),
        model: String(formData.get("model")).trim(),
        model_year: formData.get("model_year") ? Number(formData.get("model_year")) : null,
        color: String(formData.get("color") || "").trim(),
        plate: String(formData.get("plate") || "").trim().toUpperCase(),
        mileage: formData.get("mileage") ? Number(formData.get("mileage")) : null,
        paint_condition: formData.get("paint_condition"),
        interior_condition: formData.get("interior_condition"),
        desired_service: formData.get("desired_service"),
        observations: String(formData.get("observations") || "").trim(),
      });
      if (result.error) throw result.error;
      form.reset();
      note.textContent = "Avaliação enviada. A equipe vai analisar os detalhes e responder por aqui.";
      await loadAssessments();
      dashboard.querySelector('[data-dashboard-tab="assessments"]').click();
    } catch (error) { note.textContent = errorMessage(error); }
    finally { button.disabled = false; button.innerHTML = 'Enviar para avaliação <span>↗</span>'; }
  });

  $("#messageForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body") || "").trim();
    if (!body) return;
    const button = form.querySelector("button");
    const note = $("#messageFeedback");
    button.disabled = true;
    try {
      const { data, error } = await supabase.from("customer_messages").insert({ customer_id: currentUser.id, sender_id: currentUser.id, sender_role: "customer", body }).select("id").single();
      if (error) throw error;
      form.reset();
      const notification = await supabase.functions.invoke("notify-customer-message", { body: { messageId: data.id } });
      note.textContent = notification.error
        ? "Mensagem registrada na sua área. Não foi possível enviar o aviso por e-mail agora."
        : !notification.data?.sent
          ? "Mensagem registrada. O aviso por e-mail aguarda a configuração da caixa da empresa e do Resend."
          : "Mensagem enviada. A equipe também foi avisada por e-mail.";
      await loadMessages();
    } catch (error) { note.textContent = errorMessage(error); }
    finally { button.disabled = false; }
  });

  $("#signOut").addEventListener("click", async () => {
    await supabase.auth.signOut();
    currentUser = null;
    dashboard.classList.add("hidden");
    authArea.classList.remove("hidden");
    setMode("login");
  });
}

async function showDashboard(user) {
  if (!user) return;
  if (currentUser?.id === user.id && !dashboard.classList.contains("hidden")) return;
  currentUser = user;
  authArea.classList.add("hidden");
  dashboard.classList.remove("hidden");
  const firstName = esc((user.user_metadata?.full_name || user.email || "Cliente").split(/[ @]/)[0]);
  dashboard.innerHTML = `
    <div class="dashboard-welcome"><span class="dashboard-label">MINHA ÁREA</span><h2>Olá, ${firstName}.</h2><p>Acompanhe seus pedidos e envie os dados do seu veículo para a avaliação da equipe.</p></div>
    <nav class="portal-tabs" aria-label="Seções da área do cliente">
      <button class="portal-tab active" data-dashboard-tab="assessment">Avaliar meu carro</button><button class="portal-tab" data-dashboard-tab="assessments">Minhas avaliações</button><button class="portal-tab" data-dashboard-tab="orders">Serviços</button><button class="portal-tab" data-dashboard-tab="messages">Mensagens</button>
    </nav>
    <section class="portal-pane" data-dashboard-panel="assessment"><h3>Conte para nós sobre o seu carro.</h3><p>Essas informações ajudam a equipe a entender o estado do veículo e preparar uma avaliação mais precisa.</p>
      <form id="assessmentForm" class="assessment-form">
        <label>Marca<input name="make" required maxlength="80" placeholder="Ex.: Toyota"></label><label>Modelo<input name="model" required maxlength="100" placeholder="Ex.: Corolla"></label>
        <label>Ano<input name="model_year" type="number" min="1950" max="2100" placeholder="2022"></label><label>Cor<input name="color" maxlength="60" placeholder="Preto"></label>
        <label>Placa <span class="optional">OPCIONAL</span><input name="plate" maxlength="12" placeholder="ABC1D23"></label><label>Quilometragem <span class="optional">OPCIONAL</span><input name="mileage" type="number" min="0" max="2000000" placeholder="45000"></label>
        <label>Estado da pintura<select name="paint_condition" required><option value="" disabled selected>Selecione</option><option value="excellent">Ótimo</option><option value="good">Bom</option><option value="fair">Regular</option><option value="poor">Precisa de atenção</option><option value="unknown">Não sei avaliar</option></select></label>
        <label>Estado do interior<select name="interior_condition" required><option value="" disabled selected>Selecione</option><option value="excellent">Ótimo</option><option value="good">Bom</option><option value="fair">Regular</option><option value="poor">Precisa de atenção</option><option value="unknown">Não sei avaliar</option></select></label>
        <label class="wide">Qual cuidado você procura?<select name="desired_service" required><option value="" disabled selected>Escolha um serviço</option><option>Polimento e proteção</option><option>Higienização interna</option><option>Lavagem detalhada</option><option>Cuidados especiais</option><option>Quero uma recomendação</option></select></label>
        <label class="wide">O que gostaria que a equipe observasse?<textarea name="observations" maxlength="2500" placeholder="Conte sobre marcas, manchas, riscos ou o resultado que você espera."></textarea></label>
        <div class="submit-row"><button class="button button-gold" type="submit">Enviar para avaliação <span>↗</span></button><p class="portal-feedback" id="assessmentFeedback" role="status"></p></div>
      </form>
    </section>
    <section class="portal-pane hidden" data-dashboard-panel="assessments"><h3>Minhas avaliações</h3><p>Acompanhe a análise e o retorno da equipe.</p><div class="assessment-list" id="assessmentList"><p class="dashboard-loading">Carregando…</p></div></section>
    <section class="portal-pane hidden" data-dashboard-panel="orders"><h3>Serviços em andamento</h3><p>As etapas aparecem aqui quando a equipe iniciar um atendimento.</p><div class="order-list" id="orderList"><p class="dashboard-loading">Carregando…</p></div></section>
    <section class="portal-pane hidden" data-dashboard-panel="messages"><h3>Converse com a equipe</h3><p>As mensagens desta área são privadas e vinculadas à sua conta.</p><div class="message-list" id="messageList"></div><form id="messageForm" class="portal-message-form"><textarea name="body" required maxlength="4000" placeholder="Escreva sua mensagem…"></textarea><button class="button button-gold" type="submit">Enviar mensagem <span>↗</span></button><p id="messageFeedback" class="portal-feedback" role="status"></p></form></section>
    <button id="signOut" class="signout-button">Sair da conta</button>`;
  bindDashboard();
  try { await Promise.all([loadAssessments(), loadOrders(), loadMessages()]); }
  catch (error) { notify(errorMessage(error)); }
}

supabase.auth.onAuthStateChange((event, session) => {
  if (["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED", "PASSWORD_RECOVERY"].includes(event) && session?.user) {
    window.setTimeout(() => showDashboard(session.user), 0);
  }
});
const { data: { user } } = await supabase.auth.getUser();
if (user) await showDashboard(user);
$("#year").textContent = String(new Date().getFullYear());

