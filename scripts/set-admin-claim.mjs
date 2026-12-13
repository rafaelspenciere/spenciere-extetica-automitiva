import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const email = process.env.ADMIN_EMAIL;
if (!email) {
  console.error("Defina ADMIN_EMAIL com o e-mail da conta que será administradora.");
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId: "spenciere-estetica-automotiva"
});

const auth = getAuth();
const user = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(user.uid, {
  ...(user.customClaims || {}),
  admin: true
});

console.log("Permissão administrativa aplicada para:", user.email);
console.log("Saia e entre novamente no site para atualizar o token.");
