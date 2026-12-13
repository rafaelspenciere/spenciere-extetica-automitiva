import { Client } from "https://sdk.appwrite.io/web/30.1.0/client.js";
import { Account } from "https://sdk.appwrite.io/web/30.1.0/account.js";
import { TablesDB } from "https://sdk.appwrite.io/web/30.1.0/tables-db.js";
import { Storage } from "https://sdk.appwrite.io/web/30.1.0/storage.js";
import { ID, Permission, Role, Query } from "https://sdk.appwrite.io/web/30.1.0/index.js";
import { appwriteConfig as config } from "./appwrite-config.js";

const client = new Client().setEndpoint(config.endpoint).setProject(config.projectId);
export const account = new Account(client);
export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);
export const appwriteReady = Boolean(config.endpoint && config.projectId && config.databaseId);

const ownerPermissions = (uid) => [
  Permission.read(Role.user(uid)),
  Permission.update(Role.user(uid)),
  Permission.delete(Role.user(uid))
];

export async function registerAppwriteCustomer({ name, email, password, phone = "" }) {
  if (!appwriteReady) throw new Error("Appwrite não está configurado.");
  const normalizedEmail = email.trim().toLowerCase();
  const user = await account.create({ userId: ID.unique(), email: normalizedEmail, password, name: name.trim() });
  try {
    await account.createEmailPasswordSession({ email: normalizedEmail, password });
    await tablesDB.createRow({
      databaseId: config.databaseId,
      tableId: config.tables.customers,
      rowId: ID.unique(),
      data: { authUid: user.$id, name: name.trim(), email: normalizedEmail, phone: phone.trim(), createdAt: new Date().toISOString() },
      permissions: ownerPermissions(user.$id)
    });
    return await account.get();
  } catch (error) {
    throw new Error("Conta criada, mas não foi possível concluir o perfil. Tente entrar novamente. " + (error.message || ""));
  }
}

export async function loginAppwriteCustomer({ email, password }) {
  await account.createEmailPasswordSession({ email: email.trim().toLowerCase(), password });
  return account.get();
}

export async function logoutAppwriteCustomer() {
  try { await account.deleteSession({ sessionId: "current" }); }
  catch (error) { if (error.code !== 401) throw error; }
}

export async function getAppwriteCustomerProfile(uid) {
  const result = await tablesDB.listRows({
    databaseId: config.databaseId, tableId: config.tables.customers,
    queries: [Query.equal("authUid", [uid]), Query.limit(1)]
  });
  return result.rows[0] || null;
}

export async function getAppwriteCustomerVehicles(uid) {
  const result = await tablesDB.listRows({
    databaseId: config.databaseId, tableId: config.tables.vehicles,
    queries: [Query.equal("customerId", [uid]), Query.limit(100)]
  });
  return result.rows;
}

export async function getAppwriteServiceOrders(uid) {
  const result = await tablesDB.listRows({
    databaseId: config.databaseId, tableId: config.tables.orders,
    queries: [Query.equal("customerId", [uid]), Query.orderDesc("$createdAt"), Query.limit(100)]
  });
  return result.rows;
}

export async function uploadAppwriteVehiclePhoto(file, uid) {
  if (!(file instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Selecione uma imagem JPG, PNG ou WebP.");
  }
  if (file.size > 10 * 1024 * 1024) throw new Error("Cada imagem deve ter no máximo 10 MB.");
  return storage.createFile({
    bucketId: config.storage.vehiclePhotos, fileId: ID.unique(), file,
    permissions: [Permission.read(Role.user(uid)), Permission.delete(Role.user(uid))]
  });
}

export { config as appwriteConfig };
