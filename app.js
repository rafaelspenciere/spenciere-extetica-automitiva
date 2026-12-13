import {
  account, appwriteReady, registerAppwriteCustomer, loginAppwriteCustomer,
  logoutAppwriteCustomer, ensureAppwriteCustomerProfile,
  getAppwriteCustomerVehicles, getAppwriteServiceOrders, getAppwriteQueue, getAppwriteFileView,
  getAppwriteServiceHistory, statusLabel
} from "./appwrite-client.js";

const $ = (selector) => document.querySelector(selector);
const authDialog = $("#authDialog");
const authForm = $("#authForm");
const authFeedback = $("#authFeedback");
const authTitle = $("#authTitle");
const authDescription = $("#authDescription");
const authSubmit = $("#authSubmit");
const nameField = $("#nameField");
const forgotPassword = $("#forgotPassword");
const toast = $("#toast");
let authMode = "login";
let currentUser = null;

function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3600);
}

function openAuth(mode) {
  setAuthMode(mode || "login");
  authFeedback.textContent = "";
  if (typeof authDialog.showModal === "function") authDialog.showModal();
  else authDialog.setAttribute("open", "");
  document.body.classList.add("dialog-open");
  if (!appwriteReady) {
    authFeedback.textContent = "O portal está sendo conectado ao novo banco de dados. Tente novamente em instantes.";
  }
}

function closeAuth() {
  authDialog.close();
  document.body.classList.remove("dialog-open");
}

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.authMode === mode);
  });
  nameField.classList.toggle("hidden", mode !== "register");
  nameField.querySelector("input").required = mode === "register";
  authTitle.textContent = mode === "register" ? "Crie sua conta." : "Acesse sua área.";
  authDescription.textContent = mode === "register"
    ? "Cadastre-se para acompanhar seus serviços."
    : "Entre para acompanhar o andamento do seu veículo.";
  authSubmit.innerHTML = mode === "register"
    ? 'Criar minha conta <span>↗</span>'
    : 'Entrar na minha conta <span>↗</span>';
  forgotPassword.classList.toggle("hidden", mode !== "login");
  authFeedback.textContent = "";
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function stageProgress(status) {
  const stages = ["received", "washing", "interior", "polishing", "finishing", "ready", "delivered"];
  const index = Math.max(0, stages.indexOf(status));
  return Math.round(((index + 1) / stages.length) * 100);
}

async function showCustomerArea(user) {
  currentUser = user;
  await ensureAppwriteCustomerProfile(user);
  authForm.classList.add("hidden");
  authDescription.textContent = "Acompanhe as atualizações do seu atendimento.";
  authTitle.textContent = "Olá, " + (user.name || user.email?.split("@")[0] || "Cliente").split(" ")[0] + ".";
  let dashboard = $("#customerDashboard");
  if (!dashboard) {
    dashboard = document.createElement("section");
    dashboard.id = "customerDashboard";
    dashboard.className = "customer-dashboard";
    authForm.after(dashboard);
  }
  dashboard.classList.remove("hidden");
  dashboard.innerHTML =
    '<div class="dashboard-welcome"><span class="dashboard-label">MINHA ÁREA</span>' +
    '<p>Seus veículos, serviços e atualizações aparecem aqui.</p></div>' +
    '<div id="vehicleList" class="vehicle-list"><p class="dashboard-loading">Carregando seus veículos...</p></div>' +
    '<button type="button" class="signout-button" id="signOutButton">Sair da conta</button>';

  $("#signOutButton").addEventListener("click", async () => {
    try {
      await logoutAppwriteCustomer();
      currentUser = null;
      dashboard.classList.add("hidden");
      authForm.classList.remove("hidden");
      setAuthMode("login");
      notify("Você saiu da sua conta.");
    } catch (error) {
      notify("Não foi possível encerrar a sessão. Tente novamente.");
    }
  });

  try {
    const [vehicles, orders] = await Promise.all([
      getAppwriteCustomerVehicles(user.$id),
      getAppwriteServiceOrders(user.$id)
    ]);
    const vehicleList = $("#vehicleList");
    if (!vehicles.length) {
      vehicleList.innerHTML =
        '<div class="empty-vehicles"><span>◇</span><b>Nenhum veículo vinculado ainda</b>' +
        '<p>Quando a equipe cadastrar seu veículo, o acompanhamento aparecerá automaticamente nesta área.</p></div>';
      return;
    }

    const cards = await Promise.all(vehicles.map(async (vehicle) => {
      const order = orders.filter((item) => item.vehicleId === vehicle.$id)
        .sort((a, b) => new Date(b.createdAt || b.$createdAt) - new Date(a.createdAt || a.$createdAt))[0];
      if (!order) {
        return '<article class="vehicle-card"><div class="vehicle-card-top"><span>VEÍCULO CADASTRADO</span></div>' +
          '<h3>' + safeText([vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Seu veículo") + '</h3>' +
          '<div class="vehicle-private-data">' + safeText(vehicle.plate || "Placa não informada") + '</div>' +
          '<p>A equipe ainda não iniciou uma ordem de serviço para este veículo.</p></article>';
      }
      const history = await getAppwriteServiceHistory(order.$id).catch(() => []);
      const latest = history[0];
      const photoIds = history.flatMap((item) => {
        if (Array.isArray(item.photoFileIds)) return item.photoFileIds;
        try { const parsed = JSON.parse(item.photoFileIds || "[]"); return Array.isArray(parsed) ? parsed : []; }
        catch { return []; }
      });
      const photoLinks = photoIds.length ? '<div class="vehicle-photos">' + photoIds.map((id, index) => '<a href="' + safeText(getAppwriteFileView(id)) + '" target="_blank" rel="noopener">Ver foto ' + (index + 1) + ' ↗</a>').join("") + '</div>' : "";
      const updated = order.updatedAt || order.$updatedAt || order.$createdAt;
      const dateLabel = updated ? new Date(updated).toLocaleDateString("pt-BR") : "Atualização recente";
      const progress = stageProgress(order.status);
      return '<article class="vehicle-card"><div class="vehicle-card-top"><span>VEÍCULO EM SERVIÇO</span><small>' +
        safeText(dateLabel) + '</small></div><h3>' +
        safeText([vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Seu veículo") + '</h3>' +
        '<div class="vehicle-private-data">' + safeText(vehicle.plate || "Placa não informada") + '</div>' +
        '<div class="vehicle-status"><i></i>' + safeText(statusLabel(order.status)) + '</div>' +
        '<div class="vehicle-progress"><span style="width:' + progress + '%"></span></div>' + photoLinks +
        '<div class="vehicle-queue-position">' +
        (Number.isInteger(order.queuePosition) && order.queuePosition > 0
          ? 'Posição estimada: ' + order.queuePosition
          : 'A equipe atualizará a previsão da fila quando necessário') + '</div>' +
        '<p>' + safeText(latest?.details || order.description || "A equipe atualizará esta etapa durante o serviço.") + '</p></article>';
    }));
    vehicleList.innerHTML = cards.join("");
  } catch (error) {
    console.error("Erro ao carregar dados do cliente:", error);
    $("#vehicleList").innerHTML =
      '<p class="dashboard-error">Não foi possível carregar seus veículos. Atualize a página ou tente novamente mais tarde.</p>';
  }
}

document.querySelectorAll("[data-open-auth]").forEach((button) => {
  button.addEventListener("click", async () => {
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
    openAuth("login");
    try {
      const user = await account.get();
      await showCustomerArea(user);
    } catch {
      currentUser = null;
    }
  });
});

$("#closeAuth").addEventListener("click", closeAuth);
authDialog.addEventListener("click", (event) => {
  if (event.target === authDialog) closeAuth();
});
document.querySelectorAll("[data-auth-mode]").forEach((button) => {
  button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!appwriteReady) {
    authFeedback.textContent = "O Appwrite ainda não está disponível. Tente novamente em instantes.";
    return;
  }
  const formData = new FormData(authForm);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const name = String(formData.get("name") || "").trim();
  authSubmit.disabled = true;
  authSubmit.textContent = "Aguarde...";
  authFeedback.textContent = "";
  try {
    let user;
    if (authMode === "register") {
      if (password.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
      if (!name) throw new Error("Informe seu nome completo.");
      user = await registerAppwriteCustomer({ name, email, password });
    } else {
      user = await loginAppwriteCustomer({ email, password });
    }
    authFeedback.textContent = "Acesso realizado com sucesso.";
    await showCustomerArea(user);
  } catch (error) {
    const code = error.code || error.type || "";
    const messages = {
      409: "Este e-mail já possui cadastro. Entre na sua conta.",
      400: "Confira o e-mail e a senha informados.",
      user_already_exists: "Este e-mail já possui cadastro. Entre na sua conta.",
      user_invalid_credentials: "E-mail ou senha incorretos.",
      user_password_mismatch: "As senhas não coincidem."
    };
    authFeedback.textContent = messages[code] || error.message || "Não foi possível concluir. Tente novamente.";
  } finally {
    authSubmit.disabled = false;
    authSubmit.innerHTML = authMode === "register"
      ? 'Criar minha conta <span>↗</span>'
      : 'Entrar na minha conta <span>↗</span>';
  }
});

forgotPassword.addEventListener("click", async () => {
  const email = String(new FormData(authForm).get("email") || "").trim();
  if (!email) {
    authFeedback.textContent = "Digite seu e-mail no campo acima para receber o link de recuperação.";
    return;
  }
  try {
    const recoveryUrl = new URL("reset-password.html", window.location.href).href;
    await account.createRecovery({ email, url: recoveryUrl });
    authFeedback.textContent = "Se o endereço estiver cadastrado, você receberá as instruções de recuperação.";
  } catch (error) {
    console.error("Falha na recuperação de senha:", error);
    authFeedback.textContent = "Não foi possível enviar o e-mail agora. Verifique a configuração de e-mail do Appwrite e tente novamente.";
  }
});

$("#menuToggle").addEventListener("click", () => {
  const nav = $("#mainNav");
  const isOpen = nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(isOpen));
});
document.querySelectorAll("#mainNav a").forEach((link) => {
  link.addEventListener("click", () => {
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
  });
});
$("#year").textContent = new Date().getFullYear();

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach((element) => observer.observe(element));


async function loadPublicQueue() {
  const element = $("#publicQueueStatus");
  if (!element) return;
  try {
    const queue = await getAppwriteQueue();
    if (!queue) {
      element.textContent = "Fila de atendimento: informações serão atualizadas pela equipe.";
      return;
    }
    const count = Number(queue.waitingCount || 0);
    const estimate = Number(queue.estimatedMinutes || 0);
    const message = String(queue.publicMessage || "").trim();
    element.textContent = message || (count === 0
      ? "Fila tranquila no momento."
      : count + (count === 1 ? " veículo aguardando atendimento" : " veículos aguardando atendimento") +
        (estimate > 0 ? " · previsão aproximada de " + estimate + " min" : ""));
  } catch (error) {
    console.info("Fila pública indisponível no momento.", error);
    element.textContent = "Consulte a equipe para informações sobre a fila.";
  }
}
loadPublicQueue();
