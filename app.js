import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, collection, query, where, getDocs
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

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
let auth = null;
let db = null;
let firebaseReady = false;
let authMode = "login";

function isConfigured() {
  const values = Object.values(firebaseConfig || {});
  return values.length >= 6 && values.every((value) =>
    typeof value === "string" && value.trim() &&
    !/COLOQUE_|SEU_|YOUR_|REPLACE_/i.test(value)
  );
}

if (isConfigured()) {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    firebaseReady = true;
  } catch (error) {
    console.error("Falha ao inicializar Firebase:", error);
  }
}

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
  if (!firebaseReady) {
    authFeedback.textContent = "Configure o Firebase em firebase-config.js para ativar a área do cliente.";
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
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function statusLabel(status) {
  const labels = {
    received: "Veículo recebido",
    washing: "Lavagem em andamento",
    interior: "Higienização interna",
    polishing: "Polimento",
    finishing: "Finalização",
    ready: "Pronto para retirada",
    delivered: "Entregue"
  };
  return labels[status] || "Em acompanhamento";
}

async function showCustomerArea(user) {
  const name = user.displayName || user.email?.split("@")[0] || "Cliente";
  const token = await user.getIdTokenResult();
  const isAdmin = token.claims.admin === true;
  authForm.classList.add("hidden");
  authDescription.textContent = "Acompanhe as atualizações do seu atendimento.";
  authTitle.textContent = "Olá, " + name.split(" ")[0] + ".";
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
    '<p>Seus veículos e atualizações aparecem aqui quando forem vinculados ao seu cadastro pela equipe Spenciere.</p></div>' +
    '<div id="vehicleList" class="vehicle-list"><p class="dashboard-loading">Carregando seus veículos...</p></div>' +
    (isAdmin ? '<div class="admin-access-note">Acesso administrativo reconhecido. O painel de gestão será disponibilizado na próxima etapa.</div>' : "") +
    '<button type="button" class="signout-button" id="signOutButton">Sair da conta</button>';

  $("#signOutButton").addEventListener("click", async () => {
    await signOut(auth);
    dashboard.classList.add("hidden");
    authForm.classList.remove("hidden");
    setAuthMode("login");
    notify("Você saiu da sua conta.");
  });

  try {
    const vehiclesQuery = query(collection(db, "vehicles"), where("ownerUid", "==", user.uid));
    const snapshot = await getDocs(vehiclesQuery);
    const vehicleList = $("#vehicleList");
    if (snapshot.empty) {
      vehicleList.innerHTML =
        '<div class="empty-vehicles"><span>◇</span><b>Nenhum veículo vinculado ainda</b>' +
        '<p>Quando a equipe cadastrar seu veículo, o acompanhamento aparecerá automaticamente nesta área.</p></div>';
      return;
    }
    vehicleList.innerHTML = snapshot.docs.map((vehicleDoc) => {
      const vehicle = vehicleDoc.data();
      const title = [vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Seu veículo";
      const updated = vehicle.updatedAt && vehicle.updatedAt.toDate
        ? vehicle.updatedAt.toDate().toLocaleDateString("pt-BR")
        : "Atualização recente";
      const stages = ["received", "washing", "interior", "polishing", "finishing", "ready", "delivered"];
      const stageIndex = Math.max(0, stages.indexOf(vehicle.status));
      const progress = Math.round(((stageIndex + 1) / stages.length) * 100);
      const photos = Array.isArray(vehicle.photos) ? vehicle.photos : [];
      const photoLinks = photos.length
        ? '<div class="vehicle-photos">' + photos.map((url, index) => '<a href="' + safeText(url) + '" target="_blank" rel="noopener">Ver foto ' + (index + 1) + ' ↗</a>').join("") + '</div>'
        : "";
      return '<article class="vehicle-card"><div class="vehicle-card-top"><span>VEÍCULO EM SERVIÇO</span><small>' +
        safeText(updated) + '</small></div><h3>' + safeText(title) + '</h3>' +
        '<div class="vehicle-private-data">' + safeText(vehicle.plate || "Placa não informada") + '</div>' +
        '<div class="vehicle-status"><i></i>' + safeText(statusLabel(vehicle.status)) + '</div>' +
        '<div class="vehicle-progress"><span style="width:' + progress + '%"></span></div>' + photoLinks +
        '<div class="vehicle-queue-position">' + (Number.isInteger(vehicle.queueAhead) ? ('Posição estimada: ' + (vehicle.queueAhead + 1) + ' · ' + vehicle.queueAhead + ' veículo(s) à frente') : 'Posição na fila ainda não informada') + '</div>' +
        '<p>' + safeText(vehicle.currentStep || "A equipe atualizará esta etapa durante o serviço.") + '</p></article>';
    }).join("");
  } catch (error) {
    console.error("Erro ao carregar veículos:", error);
    $("#vehicleList").innerHTML =
      '<p class="dashboard-error">Não foi possível carregar os veículos. Verifique as regras do Firestore e tente novamente.</p>';
  }
}

document.querySelectorAll("[data-open-auth]").forEach((button) => {
  button.addEventListener("click", () => {
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
    openAuth("login");
    if (firebaseReady && auth.currentUser) showCustomerArea(auth.currentUser);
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
  if (!firebaseReady) {
    authFeedback.textContent = "Firebase ainda não configurado. Preencha firebase-config.js e ative Authentication e Firestore no console.";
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
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      user = credential.user;
      await updateProfile(user, { displayName: name });
      await setDoc(doc(db, "users", user.uid), {
        displayName: name,
        email: user.email,
        role: "customer",
        createdAt: new Date().toISOString()
      });
    } else {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      user = credential.user;
    }
    authFeedback.textContent = "Acesso realizado com sucesso.";
    await showCustomerArea(user);
  } catch (error) {
    const messages = {
      "auth/email-already-in-use": "Este e-mail já possui cadastro. Entre na sua conta.",
      "auth/invalid-email": "Informe um e-mail válido.",
      "auth/invalid-credential": "E-mail ou senha incorretos.",
      "auth/weak-password": "A senha precisa ter pelo menos 8 caracteres.",
      "auth/network-request-failed": "Falha de conexão. Verifique sua internet."
    };
    authFeedback.textContent = messages[error.code] || error.message || "Não foi possível concluir. Tente novamente.";
  } finally {
    authSubmit.disabled = false;
    authSubmit.innerHTML = authMode === "register"
      ? 'Criar minha conta <span>↗</span>'
      : 'Entrar na minha conta <span>↗</span>';
  }
});

forgotPassword.addEventListener("click", async () => {
  if (!firebaseReady) {
    authFeedback.textContent = "Configure o Firebase para ativar a recuperação de senha.";
    return;
  }
  const email = String(new FormData(authForm).get("email") || "").trim();
  if (!email) {
    authFeedback.textContent = "Digite seu e-mail no campo acima para receber o link de recuperação.";
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    authFeedback.textContent = "Se o endereço estiver cadastrado, você receberá as instruções de recuperação.";
  } catch (error) {
    authFeedback.textContent = error.code === "auth/invalid-email"
      ? "Informe um e-mail válido."
      : "Não foi possível enviar o e-mail agora. Tente novamente.";
  }
});

if (firebaseReady) {
  onAuthStateChanged(auth, (user) => {
    if (user && authDialog.open) showCustomerArea(user);
  });
}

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

if (!firebaseReady) {
  console.info("Spenciere: interface pública ativa; autenticação aguardando configuração do Firebase.");
}