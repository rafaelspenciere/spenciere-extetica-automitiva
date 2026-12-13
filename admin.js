import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import {
  getFirestore, collection, getDocs, addDoc, doc, updateDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-storage.js";

const $ = (selector) => document.querySelector(selector);
const notice = $("#adminNotice");
const workspace = $("#adminWorkspace");
const form = $("#vehicleForm");
const statuses = {
  received: "Veículo recebido",
  washing: "Lavagem externa",
  interior: "Higienização interna",
  polishing: "Polimento",
  finishing: "Finalização",
  ready: "Pronto para retirada",
  delivered: "Entregue"
};
let auth;
let db;
let storage;
let users = [];
let vehicles = [];

function configured() {
  const values = Object.values(firebaseConfig || {});
  return values.length >= 6 && values.every((value) =>
    typeof value === "string" && value.trim() && !/COLOQUE_|SEU_|YOUR_|REPLACE_/i.test(value)
  );
}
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
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
}
function stepFor(status) {
  return statuses[status] || "Em acompanhamento";
}
function renderLogin() {
  notice.className = "admin-notice";
  notice.innerHTML =
    '<strong>Entre com sua conta administrativa.</strong>' +
    '<form id="adminLoginForm" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">' +
    '<input name="email" type="email" required placeholder="E-mail" style="padding:11px;background:#1d2024;border:1px solid #444;color:#fff">' +
    '<input name="password" type="password" required placeholder="Senha" style="padding:11px;background:#1d2024;border:1px solid #444;color:#fff">' +
    '<button class="admin-button" type="submit">Entrar</button></form>' +
    '<p id="loginFeedback" class="admin-feedback"></p><a href="index.html" style="display:inline-block;margin-top:10px;color:#c9a96a;font-size:11px">Voltar ao site ↗</a>';
  $("#adminLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const feedback = $("#loginFeedback");
    feedback.textContent = "Validando...";
    try {
      await signInWithEmailAndPassword(auth, String(data.get("email")).trim(), String(data.get("password")));
      feedback.textContent = "Login realizado. Conferindo permissões...";
    } catch (error) {
      feedback.textContent = error.code === "auth/invalid-credential"
        ? "E-mail ou senha incorretos."
        : "Não foi possível entrar. Verifique os dados e tente novamente.";
    }
  });
}
async function loadData() {
  const [userSnapshot, vehicleSnapshot] = await Promise.all([
    getDocs(collection(db, "users")),
    getDocs(collection(db, "vehicles"))
  ]);
  users = userSnapshot.docs.map((item) => ({ uid: item.id, ...item.data() }));
  vehicles = vehicleSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  renderMetrics();
  renderCustomers();
  renderOwnerOptions();
  renderVehicles();
}
function renderMetrics() {
  $("#metricTotal").textContent = vehicles.length;
  $("#metricActive").textContent = vehicles.filter((v) => !["ready", "delivered"].includes(v.status)).length;
  $("#metricReady").textContent = vehicles.filter((v) => v.status === "ready").length;
  $("#metricCustomers").textContent = users.length;
}
function renderCustomers() {
  const rows = $("#customerRows");
  if (!users.length) {
    rows.innerHTML = '<tr><td colspan="4">Nenhum cliente cadastrado.</td></tr>';
    return;
  }
  rows.innerHTML = users.map((user) => {
    const count = vehicles.filter((vehicle) => vehicle.ownerUid === user.uid).length;
    return '<tr><td><strong>' + escapeHTML(user.displayName || "Cliente") + '</strong></td>' +
      '<td>' + escapeHTML(user.email || "—") + '</td><td>' + formatDate(user.createdAt) +
      '</td><td>' + count + '</td></tr>';
  }).join("");
}
function renderOwnerOptions() {
  const select = $("#ownerSelect");
  const customers = users.filter((user) => user.role !== "admin");
  select.innerHTML = '<option value="">Selecione o cliente</option>' + customers.map((user) =>
    '<option value="' + escapeHTML(user.uid) + '">' +
    escapeHTML(user.displayName || user.email || "Cliente") + ' — ' + escapeHTML(user.email || "") +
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
    const owner = users.find((user) => user.uid === vehicle.ownerUid);
    const title = [vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Veículo";
    const options = Object.keys(statuses).map((key) =>
      '<option value="' + key + '"' + (vehicle.status === key ? " selected" : "") + '>' + statuses[key] + '</option>'
    ).join("");
    const photoLink = Array.isArray(vehicle.photos) && vehicle.photos.length
      ? '<small><a class="row-action" href="' + escapeHTML(vehicle.photos[0]) + '" target="_blank" rel="noopener">Ver fotos (' + vehicle.photos.length + ')</a></small>'
      : "";
    return '<tr><td><strong>' + escapeHTML(title) + '</strong><small>' + escapeHTML(vehicle.plate || "") + ' · ' + escapeHTML(vehicle.color || "") + '</small>' + photoLink + '</td>' +
      '<td>' + escapeHTML(owner?.displayName || vehicle.ownerName || "Cliente") + '<small>' + escapeHTML(owner?.email || vehicle.ownerEmail || "") + '</small></td>' +
      '<td>' + escapeHTML(vehicle.serviceName || "—") + '</td>' +
      '<td><select class="status-select" data-vehicle-status="' + escapeHTML(vehicle.id) + '">' + options + '</select></td>' +
      '<td>' + formatDate(vehicle.updatedAt) + '</td><td><button class="row-action" data-refresh-vehicle="' + escapeHTML(vehicle.id) + '">Atualizar</button></td></tr>';
  }).join("");
}
async function verifyAndLoad(user) {
  if (!user) {
    $("#adminEmail").textContent = "Não conectado";
    workspace.classList.add("hidden");
    renderLogin();
    return;
  }
  $("#adminEmail").textContent = user.email || "Conta conectada";
  const token = await user.getIdTokenResult(true);
  if (token.claims.admin !== true) {
    showNotice("Esta conta não possui permissão administrativa. Solicite ao responsável pelo sistema que habilite a permissão de administrador.", true);
    return;
  }
  notice.classList.add("hidden");
  workspace.classList.remove("hidden");
  try {
    await loadData();
  } catch (error) {
    console.error(error);
    showNotice("Não foi possível ler os dados. Confira as regras do Firestore e a conexão do projeto.", true);
  }
}
if (!configured()) {
  showNotice("O Firebase ainda não está configurado. Preencha firebase-config.js, habilite Authentication, Firestore e Storage no Console Firebase e publique as regras.");
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
  onAuthStateChanged(auth, (user) => verifyAndLoad(user));
}

$("#adminSignOut").addEventListener("click", async () => {
  if (auth) await signOut(auth);
  window.location.href = "index.html";
});
$("#refreshData").addEventListener("click", async () => {
  try { await loadData(); } catch (error) { showNotice("Falha ao atualizar os dados.", true); }
});
$("#toggleVehicleForm").addEventListener("click", () => {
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
  if (!auth?.currentUser) return;
  const data = new FormData(form);
  const ownerUid = String(data.get("ownerUid") || "");
  const owner = users.find((user) => user.uid === ownerUid);
  if (!owner) { feedback.textContent = "Selecione um cliente válido."; return; }
  submit.disabled = true;
  submit.textContent = "Salvando...";
  feedback.textContent = "";
  try {
    const status = String(data.get("status") || "received");
    const vehicleRef = await addDoc(collection(db, "vehicles"), {
      ownerUid,
      ownerName: owner.displayName || "",
      ownerEmail: owner.email || "",
      serviceName: String(data.get("serviceName") || "").trim(),
      make: String(data.get("make") || "").trim(),
      model: String(data.get("model") || "").trim(),
      plate: String(data.get("plate") || "").trim().toUpperCase(),
      color: String(data.get("color") || "").trim(),
      status,
      queueAhead: Math.max(0, Number(data.get("queueAhead") || 0)),
      currentStep: stepFor(status),
      entryDate: String(data.get("entryDate") || ""),
      notes: String(data.get("notes") || "").trim(),
      photos: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    const photos = data.getAll("photos").filter((file) => file instanceof File && file.size > 0);
    let photoWarning = "";
    if (photos.length) {
      try {
        const photoUrls = [];
        for (const file of photos) {
          if (!file.type.startsWith("image/")) {
            throw new Error("Um dos arquivos selecionados não é uma imagem.");
          }
          if (file.size > 10 * 1024 * 1024) {
            throw new Error("Cada imagem deve ter no máximo 10 MB.");
          }
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const photoRef = ref(storage, "vehicles/" + ownerUid + "/" + vehicleRef.id + "_" + Date.now() + "_" + safeName);
          await uploadBytes(photoRef, file);
          photoUrls.push(await getDownloadURL(photoRef));
        }
        if (photoUrls.length) {
          await updateDoc(vehicleRef, { photos: photoUrls, updatedAt: serverTimestamp() });
        }
      } catch (photoError) {
        console.warn("Veículo salvo, mas as fotos não puderam ser enviadas:", photoError);
        photoWarning = " O veículo foi salvo, mas as fotos não foram enviadas. O Firebase Storage ainda precisa ser ativado.";
      }
    }
    feedback.textContent = "Veículo cadastrado com sucesso." + photoWarning;
    form.reset();
    form.classList.add("hidden");
    await loadData();
  } catch (error) {
    console.error(error);
    feedback.textContent = "Não foi possível salvar. Confira as regras do Firestore/Storage e tente novamente.";
  } finally {
    submit.disabled = false;
    submit.textContent = "Salvar veículo";
  }
});

$("#vehicleRows").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-refresh-vehicle]");
  if (!button) return;
  const id = button.dataset.refreshVehicle;
  const select = document.querySelector('[data-vehicle-status="' + CSS.escape(id) + '"]');
  if (!select) return;
  button.disabled = true;
  button.textContent = "Salvando...";
  try {
    await updateDoc(doc(db, "vehicles", id), {
      status: select.value,
      currentStep: stepFor(select.value),
      updatedAt: serverTimestamp()
    });
    await loadData();
  } catch (error) {
    console.error(error);
    button.textContent = "Falha ao salvar";
  }
});

$("#queueForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const feedback = $("#queueFeedback");
  const count = Number(new FormData(event.currentTarget).get("waitingCount"));
  if (!Number.isInteger(count) || count < 0) {
    feedback.textContent = "Informe uma quantidade inteira igual ou maior que zero.";
    return;
  }
  try {
    await setDoc(doc(db, "public_queue", "current"), {
      waitingCount: count,
      updatedAt: serverTimestamp(),
      publicMessage: ""
    }, { merge: true });
    feedback.textContent = "Quantidade pública da fila atualizada.";
  } catch (error) {
    console.error(error);
    feedback.textContent = "Não foi possível publicar. Confira as regras do Firestore.";
  }
});