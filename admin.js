import {
  account, appwriteReady, teams, appwriteConfig,
  getStaffMembership, getAppwriteAdminData,
  createAppwriteVehicleAndOrder, updateAppwriteOrderStatus,
  saveAppwriteQueue, uploadAppwriteVehiclePhoto, createAppwritePhotoHistory
} from "./appwrite-client.js";
import { Query } from "https://sdk.appwrite.io/web/30.1.0/index.js";

const $ = (selector) => document.querySelector(selector);
const notice = $("#adminNotice");
const workspace = $("#adminWorkspace");
const form = $("#vehicleForm");
const statuses = {
  scheduled: "Agendado",
  received: "Veículo recebido",
  washing: "Lavagem externa",
  interior: "Higienização interna",
  polishing: "Polimento",
  finishing: "Finalização",
  ready: "Pronto para retirada",
  delivered: "Entregue",
  cancelled: "Cancelado"
};
let currentUser = null;
let membership = null;
let staffRoles = [];
let customers = [];
let vehicles = [];
let orders = [];
let queue = null;

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[c]);
}

function showNotice(message, denied = false) {
  notice.className = denied ? "admin-denied" : "admin-notice";
  notice.textContent = message;
  notice.classList.remove("hidden");
  workspace.classList.add("hidden");
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
}

function canManage() {
  return staffRoles.some((role) => ["owner", "admin", "manager"].includes(role));
}

function renderLogin() {
  notice.className = "admin-notice";
  notice.innerHTML =
    '<strong>Entre com sua conta da Spenciere.</strong>' +
    '<form id="adminLoginForm" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">' +
    '<input name="email" type="email" required autocomplete="username" placeholder="E-mail" style="padding:11px;background:#1d2024;border:1px solid #444;color:#fff">' +
    '<input name="password" type="password" required autocomplete="current-password" placeholder="Senha" style="padding:11px;background:#1d2024;border:1px solid #444;color:#fff">' +
    '<button class="admin-button" type="submit">Entrar</button></form>' +
    '<p id="loginFeedback" class="admin-feedback"></p><a href="index.html" style="display:inline-block;margin-top:10px;color:#c9a96a;font-size:11px">Voltar ao site ↗</a>';
  $("#adminLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const feedback = $("#loginFeedback");
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    feedback.textContent = "Validando acesso...";
    try {
      await account.createEmailPasswordSession({
        email: String(data.get("email")).trim().toLowerCase(),
        password: String(data.get("password"))
      });
      await verifyAndLoad(await account.get());
    } catch (error) {
      feedback.textContent = error.message || "Não foi possível entrar. Confira os dados.";
    } finally {
      button.disabled = false;
    }
  });
}

async function loadData() {
  const data = await getAppwriteAdminData();
  customers = data.customers;
  vehicles = data.vehicles;
  orders = data.orders;
  queue = data.queue;
  renderMetrics();
  renderCustomers();
  renderOwnerOptions();
  renderVehicles();
  if (queue) {
    const input = $('#queueForm input[name="waitingCount"]');
    if (input) input.value = queue.waitingCount ?? 0;
  }
}

function renderMetrics() {
  $("#metricTotal").textContent = vehicles.length;
  $("#metricActive").textContent = orders.filter((order) => !["ready", "delivered", "cancelled"].includes(order.status)).length;
  $("#metricReady").textContent = orders.filter((order) => order.status === "ready").length;
  $("#metricCustomers").textContent = customers.length;
}

function renderCustomers() {
  const rows = $("#customerRows");
  if (!customers.length) {
    rows.innerHTML = '<tr><td colspan="4">Nenhum cliente cadastrado.</td></tr>';
    return;
  }
  rows.innerHTML = customers.map((customer) => {
    const count = vehicles.filter((vehicle) => vehicle.customerId === customer.authUid).length;
    return '<tr><td><strong>' + escapeHTML(customer.name || "Cliente") + '</strong></td>' +
      '<td>' + escapeHTML(customer.email || "—") + '</td><td>' + formatDate(customer.createdAt) +
      '</td><td>' + count + '</td></tr>';
  }).join("");
}

function renderOwnerOptions() {
  const select = $("#ownerSelect");
  select.innerHTML = '<option value="">Selecione o cliente</option>' + customers.map((customer) =>
    '<option value="' + escapeHTML(customer.authUid) + '">' +
    escapeHTML(customer.name || customer.email || "Cliente") + ' — ' + escapeHTML(customer.email || "") +
    '</option>'
  ).join("");
}

function renderVehicles() {
  const rows = $("#vehicleRows");
  if (!vehicles.length) {
    rows.innerHTML = '<tr><td colspan="6">Nenhum veículo cadastrado ainda.</td></tr>';
    return;
  }
  rows.innerHTML = vehicles.map((vehicle) => {
    const owner = customers.find((customer) => customer.authUid === vehicle.customerId);
    const order = orders.filter((item) => item.vehicleId === vehicle.$id)
      .sort((a, b) => new Date(b.createdAt || b.$createdAt) - new Date(a.createdAt || a.$createdAt))[0];
    const title = [vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Veículo";
    const options = Object.keys(statuses).map((key) =>
      '<option value="' + key + '"' + (order?.status === key ? " selected" : "") + '>' + statuses[key] + '</option>'
    ).join("");
    return '<tr><td><strong>' + escapeHTML(title) + '</strong><small>' + escapeHTML(vehicle.plate || "") + ' · ' + escapeHTML(vehicle.color || "") + '</small></td>' +
      '<td>' + escapeHTML(owner?.name || "Cliente") + '<small>' + escapeHTML(owner?.email || "") + '</small></td>' +
      '<td>' + escapeHTML(order?.serviceName || "—") + '</td>' +
      '<td>' + (order ? '<select class="status-select" data-order-status="' + escapeHTML(order.$id) + '">' + options + '</select>' : "Sem ordem") + '</td>' +
      '<td>' + formatDate(order?.updatedAt || vehicle.updatedAt) + '</td>' +
      '<td>' + (order ? '<button class="row-action" data-save-order="' + escapeHTML(order.$id) + '">Atualizar</button>' : "—") + '</td></tr>';
  }).join("");
}

async function verifyAndLoad(user) {
  currentUser = user;
  if (!user) {
    $("#adminEmail").textContent = "Não conectado";
    workspace.classList.add("hidden");
    renderLogin();
    return;
  }
  $("#adminEmail").textContent = user.email || "Conta conectada";
  try {
    membership = await getStaffMembership(user.$id);
    if (!membership) {
      showNotice("Esta conta ainda não faz parte da equipe autorizada da Spenciere. O administrador precisa liberar seu acesso.", true);
      return;
    }
    staffRoles = membership.roles || [];
    if (!staffRoles.length) {
      showNotice("Sua conta está na equipe, mas não possui um cargo válido. Solicite a revisão do acesso.", true);
      return;
    }
    notice.classList.add("hidden");
    workspace.classList.remove("hidden");
    $("#toggleVehicleForm").disabled = !canManage();
    $("#toggleVehicleForm").title = canManage() ? "" : "Somente administradores e gerentes podem cadastrar veículos.";
    $("#queueForm button[type='submit']").disabled = !canManage();
    await loadData();
  } catch (error) {
    console.error("Falha ao validar equipe Appwrite:", error);
    showNotice("Não foi possível validar sua permissão na equipe. Confira a conexão do Appwrite e sua participação na equipe.", true);
  }
}

if (!appwriteReady) {
  showNotice("O Appwrite ainda não está configurado para este site.");
} else {
  account.get().then(verifyAndLoad).catch(() => {
    $("#adminEmail").textContent = "Não conectado";
    renderLogin();
  });
}

$("#adminSignOut").addEventListener("click", async () => {
  try { await account.deleteSession({ sessionId: "current" }); } catch {}
  window.location.href = "index.html";
});

$("#refreshData").addEventListener("click", async () => {
  try { await loadData(); } catch (error) { showNotice("Falha ao atualizar os dados. Verifique as permissões Appwrite.", true); }
});

$("#toggleVehicleForm").addEventListener("click", () => {
  if (!canManage()) return;
  form.classList.toggle("hidden");
  form.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

$("#cancelVehicleForm").addEventListener("click", () => {
  form.reset();
  form.classList.add("hidden");
  $("#vehicleFeedback").textContent = "";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const feedback = $("#vehicleFeedback");
  const submit = form.querySelector('button[type="submit"]');
  if (!currentUser || !canManage()) {
    feedback.textContent = "Sua conta não possui permissão para cadastrar veículos.";
    return;
  }
  const data = new FormData(form);
  const customerUid = String(data.get("ownerUid") || "");
  const customer = customers.find((item) => item.authUid === customerUid);
  if (!customer) { feedback.textContent = "Selecione um cliente válido."; return; }

  submit.disabled = true;
  submit.textContent = "Salvando...";
  feedback.textContent = "";
  try {
    const status = String(data.get("status") || "received");
    const result = await createAppwriteVehicleAndOrder({
      customer,
      staffUid: currentUser.$id,
      vehicle: {
        make: String(data.get("make") || "").trim(),
        model: String(data.get("model") || "").trim(),
        year: data.get("year") ? Number(data.get("year")) : null,
        plate: String(data.get("plate") || "").trim().toUpperCase(),
        color: String(data.get("color") || "").trim(),
        notes: String(data.get("notes") || "").trim()
      },
      order: {
        serviceName: String(data.get("serviceName") || "").trim(),
        status,
        description: String(data.get("notes") || "").trim(),
        queuePosition: Math.max(0, Number(data.get("queueAhead") || 0))
      }
    });

    const photos = data.getAll("photos").filter((file) => file instanceof File && file.size > 0);
    let warning = "";
    if (photos.length) {
      try {
        const fileIds = [];
        for (const file of photos) {
          const uploaded = await uploadAppwriteVehiclePhoto(file, customer.authUid);
          fileIds.push(uploaded.$id);
        }
        await createAppwritePhotoHistory(result.order, currentUser.$id, fileIds);
      } catch (photoError) {
        console.error("Upload de fotos falhou:", photoError);
        warning = " O veículo foi salvo, mas uma ou mais fotos não foram enviadas.";
      }
    }

    feedback.textContent = "Veículo e ordem de serviço cadastrados com sucesso." + warning;
    form.reset();
    form.classList.add("hidden");
    await loadData();
  } catch (error) {
    console.error("Falha ao cadastrar veículo:", error);
    feedback.textContent = error.message || "Não foi possível salvar. Verifique as permissões da equipe no Appwrite.";
  } finally {
    submit.disabled = false;
    submit.textContent = "Salvar veículo";
  }
});

$("#vehicleRows").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-save-order]");
  if (!button || !currentUser) return;
  const order = orders.find((item) => item.$id === button.dataset.saveOrder);
  const select = document.querySelector('[data-order-status="' + CSS.escape(button.dataset.saveOrder) + '"]');
  if (!order || !select) return;
  button.disabled = true;
  button.textContent = "Salvando...";
  try {
    await updateAppwriteOrderStatus(order, select.value, currentUser.$id);
    await loadData();
  } catch (error) {
    console.error(error);
    button.textContent = "Falha ao salvar";
    button.disabled = false;
  }
});

$("#queueForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const feedback = $("#queueFeedback");
  if (!currentUser || !canManage()) {
    feedback.textContent = "Somente administradores e gerentes podem atualizar a fila.";
    return;
  }
  const count = Number(new FormData(event.currentTarget).get("waitingCount"));
  if (!Number.isInteger(count) || count < 0 || count > 500) {
    feedback.textContent = "Informe uma quantidade inteira entre 0 e 500.";
    return;
  }
  try {
    await saveAppwriteQueue({ waitingCount: count, staffUid: currentUser.$id });
    feedback.textContent = "Quantidade pública da fila atualizada.";
    await loadData();
  } catch (error) {
    console.error(error);
    feedback.textContent = error.message || "Não foi possível publicar a fila.";
  }
});
