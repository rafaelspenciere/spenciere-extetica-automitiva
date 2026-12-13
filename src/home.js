import { supabase } from "../supabase-client.js";

const year = document.querySelector("#year");
if (year) year.textContent = String(new Date().getFullYear());

const menuButton = document.querySelector("#menuToggle");
const menu = document.querySelector("#mainNav");
menuButton?.addEventListener("click", () => {
  const open = menu.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(open));
});
menu?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  menu.classList.remove("open");
  menuButton?.setAttribute("aria-expanded", "false");
}));

document.querySelectorAll("[data-open-auth]").forEach((button) => button.addEventListener("click", () => {
  window.location.href = "cliente.html";
}));

const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (entry.isIntersecting) {
    entry.target.classList.add("visible");
    observer.unobserve(entry.target);
  }
}), { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach((element) => observer.observe(element));

const queue = document.querySelector("#publicQueueStatus");
if (queue) {
  const { data, error } = await supabase.from("queue_settings").select("waiting_count,public_message").eq("id", "current").maybeSingle();
  if (!error && data) {
    queue.textContent = data.public_message || `Fila de atendimento: ${data.waiting_count} ${data.waiting_count === 1 ? "veículo" : "veículos"} à frente.`;
  }
}
