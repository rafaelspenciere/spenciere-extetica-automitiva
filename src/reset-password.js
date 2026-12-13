import { supabase, errorMessage } from "../supabase-client.js";
const feedback = document.querySelector("#resetFeedback");
document.querySelector("#year").textContent = String(new Date().getFullYear());
let recoverySession = false;
supabase.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY" && session) recoverySession = true;
});
const { data: { session } } = await supabase.auth.getSession();
recoverySession ||= Boolean(session);
document.querySelector("#resetForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!recoverySession) { feedback.textContent = "Abra a página pelo link de recuperação enviado ao seu e-mail."; return; }
  const form = new FormData(event.currentTarget);
  const password = String(form.get("password"));
  if (password !== String(form.get("confirm"))) { feedback.textContent = "As senhas estão diferentes."; return; }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) { feedback.textContent = errorMessage(error); return; }
  feedback.textContent = "Senha atualizada. Você já pode entrar na sua área.";
  window.setTimeout(() => { window.location.href = "cliente.html"; }, 1600);
});
