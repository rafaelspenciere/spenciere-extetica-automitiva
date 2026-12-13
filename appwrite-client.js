import { Client } from "https://sdk.appwrite.io/web/30.1.0/client.js";
import { Account } from "https://sdk.appwrite.io/web/30.1.0/account.js";
import { TablesDB } from "https://sdk.appwrite.io/web/30.1.0/tables-db.js";
import { Storage } from "https://sdk.appwrite.io/web/30.1.0/storage.js";

import { ID, Permission, Role, Query, Functions } from "https://sdk.appwrite.io/web/30.1.0/index.js";
import { appwriteConfig as config } from "./appwrite-config.js";

const client = new Client().setEndpoint(config.endpoint).setProject(config.projectId);
export const account = new Account(client);
export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);
export const functions = new Functions(client);
export const appwriteReady = Boolean(config.endpoint && config.projectId && config.databaseId);

const table = (key) => config.tables[key];
const ownerRead = (uid) => [Permission.read(Role.user(uid))];
const staffRead = () => Permission.read(Role.team(config.staffTeamId));

async function callSecureApi(path, method = "GET", data = {}) {
  const execution = await functions.createExecution({
    functionId: config.functionId,
    body: JSON.stringify(data),
    path,
    method,
    async: false,
    headers: { "Content-Type": "application/json" }
  });
  let result = {};
  try { result = execution.responseBody ? JSON.parse(execution.responseBody) : {}; }
  catch { throw new Error("A API do Appwrite retornou uma resposta inválida."); }
  if (execution.responseStatusCode >= 400 || result.ok === false) {
    throw new Error(result.message || "A operação não foi autorizada pelo Appwrite.");
  }
  return result;
}
const list = async (tableId, queries = []) => {
  const result = await tablesDB.listRows({
    databaseId: config.databaseId,
    tableId,
    queries: queries.some((item) => String(item).includes("limit")) ? queries : [...queries, Query.limit(100)]
  });
  return result.rows || [];
};

export async function registerAppwriteCustomer({ name, email, password, phone = "" }) {
  if (!appwriteReady) throw new Error("O portal ainda não está conectado ao Appwrite.");
  const normalizedEmail = email.trim().toLowerCase();
  const user = await account.create({
    userId: ID.unique(),
    email: normalizedEmail,
    password,
    name: name.trim()
  });

  await account.createEmailPasswordSession({ email: normalizedEmail, password });
  try {
    await tablesDB.createRow({
      databaseId: config.databaseId,
      tableId: table("customers"),
      rowId: ID.unique(),
      data: {
        authUid: user.$id,
        name: name.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        createdAt: new Date().toISOString()
      },
      permissions: [Permission.read(Role.user(user.$id))]
    });
  } catch (error) {
    // A conta continua válida; o perfil será reparado no próximo login.
    console.error("Perfil inicial pendente:", error);
  }
  return account.get();
}

export async function ensureAppwriteCustomerProfile(user) {
  const result = await callSecureApi("/profile", "POST", { name: user.name || "" });
  return result.profile || null;
}

export async function loginAppwriteCustomer({ email, password }) {
  await account.createEmailPasswordSession({
    email: email.trim().toLowerCase(),
    password
  });
  const user = await account.get();
  await ensureAppwriteCustomerProfile(user);
  return user;
}

export async function logoutAppwriteCustomer() {
  try {
    await account.deleteSession({ sessionId: "current" });
  } catch (error) {
    if (error.code !== 401) throw error;
  }
}

export async function getAppwriteCustomerProfile(uid) {
  const rows = await list(table("customers"), [Query.equal("authUid", uid)]);
  return rows[0] || null;
}

export async function getAppwriteCustomerVehicles(uid) {
  return list(table("vehicles"), [Query.equal("customerId", uid), Query.orderDesc("$createdAt")]);
}

export async function getAppwriteServiceOrders(uid) {
  return list(table("orders"), [Query.equal("customerId", uid), Query.orderDesc("$createdAt")]);
}

export async function getAppwriteServiceHistory(orderId) {
  return list(table("history"), [Query.equal("orderId", orderId), Query.orderDesc("$createdAt")]);
}

export async function getStaffMembership(uid) {
  const result = await callSecureApi("/admin/access", "GET");
  return { userId: uid, roles: result.roles || [], confirm: true };
}

export async function getAppwriteAdminData() {
  const result = await callSecureApi("/admin/data", "GET");
  return {
    customers: result.customers || [],
    vehicles: result.vehicles || [],
    orders: result.orders || [],
    queue: result.queue || null
  };
}

export async function createAppwriteVehicleAndOrder({ customer, vehicle, order }) {
  return callSecureApi("/admin/vehicles", "POST", {
    customerId: customer.authUid,
    vehicle,
    order
  });
}

export async function updateAppwriteOrderStatus(order, status) {
  const result = await callSecureApi("/admin/orders/status", "PATCH", {
    orderId: order.$id,
    status
  });
  return result.order;
}

export async function saveAppwriteQueue({ waitingCount, estimatedMinutes = 0, publicMessage = "" }) {
  return callSecureApi("/admin/queue", "POST", { waitingCount, estimatedMinutes, publicMessage });
}

export async function createAppwritePhotoHistory(order, staffUid, fileIds) {
  return tablesDB.createRow({
    databaseId: config.databaseId,
    tableId: table("history"),
    rowId: ID.unique(),
    data: {
      orderId: order.$id,
      vehicleId: order.vehicleId,
      status: order.status,
      title: "Fotos adicionadas ao atendimento",
      details: "A equipe adicionou fotos para acompanhamento do serviço.",
      photoFileIds: fileIds,
      createdBy: staffUid,
      createdAt: new Date().toISOString()
    },
    permissions: [Permission.read(Role.user(order.customerId)), staffRead()]
  });
}

export async function getAppwriteQueue() {
  try {
    return await tablesDB.getRow({
      databaseId: config.databaseId,
      tableId: table("queue"),
      rowId: "current"
    });
  } catch (error) {
    if (error.code === 404) return null;
    throw error;
  }
}

export async function saveAppwriteQueue({ waitingCount, estimatedMinutes = 0, publicMessage = "", staffUid }) {
  const data = {
    waitingCount: Math.max(0, Math.min(500, Number(waitingCount) || 0)),
    estimatedMinutes: Math.max(0, Number(estimatedMinutes) || 0),
    publicMessage: String(publicMessage || "").slice(0, 300),
    updatedAt: new Date().toISOString(),
    updatedBy: staffUid
  };
  try {
    return await tablesDB.updateRow({
      databaseId: config.databaseId,
      tableId: table("queue"),
      rowId: "current",
      data
    });
  } catch (error) {
    if (error.code !== 404) throw error;
    return tablesDB.createRow({
      databaseId: config.databaseId,
      tableId: table("queue"),
      rowId: "current",
      data,
      permissions: [
        Permission.read(Role.any()),
        Permission.update(Role.team(config.staffTeamId, ["owner"])),
        Permission.update(Role.team(config.staffTeamId, ["admin"])),
        Permission.update(Role.team(config.staffTeamId, ["manager"]))
      ]
    });
  }
}

export async function uploadAppwriteVehiclePhoto(file, customerUid) {
  if (!(file instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Selecione uma imagem JPG, PNG ou WebP.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Cada imagem deve ter no máximo 10 MB.");
  }
  return storage.createFile({
    bucketId: config.storage.vehiclePhotos,
    fileId: ID.unique(),
    file,
    permissions: [
      Permission.read(Role.user(customerUid)),
      Permission.read(Role.team(config.staffTeamId)),
      Permission.delete(Role.team(config.staffTeamId, ["owner"])),
      Permission.delete(Role.team(config.staffTeamId, ["admin"])),
      Permission.delete(Role.team(config.staffTeamId, ["manager"]))
    ]
  });
}

export function getAppwriteFileView(fileId) {
  return storage.getFileView({ bucketId: config.storage.vehiclePhotos, fileId });
}

export function statusLabel(status) {
  return ({
    scheduled: "Agendado",
    received: "Veículo recebido",
    washing: "Lavagem em andamento",
    interior: "Higienização interna",
    polishing: "Polimento",
    finishing: "Finalização",
    ready: "Pronto para retirada",
    delivered: "Entregue",
    cancelled: "Cancelado"
  })[status] || "Em acompanhamento";
}

export { config as appwriteConfig, client };
