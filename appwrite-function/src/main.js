const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT || "https://nyc.cloud.appwrite.io/v1";
const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
const databaseId = "spenciere_main";
const staffTeamId = "spenciere_staff";
const tableIds = {
  customers: "customer_profiles",
  vehicles: "vehicles",
  orders: "service_orders",
  history: "service_history",
  queue: "queue_settings",
  messages: "customer_messages"
};

function permission(action, role) { return `${action}("${role}")`; }
function uidPermission(action, uid) { return permission(action, `user:${uid}`); }
function teamPermission(action, role = "") {
  return permission(action, role ? `team:${staffTeamId}/${role}` : `team:${staffTeamId}`);
}
function makeId() { return crypto.randomUUID().replaceAll("-", "").slice(0, 20); }

async function apiRequest(path, method = "GET", body, apiKey) {
  const base = endpoint.endsWith("/") ? endpoint : endpoint + "/";
  const url = new URL(path.replace(/^\/+/, ""), base);
  const response = await fetch(url, {
    method,
    headers: {
      "X-Appwrite-Project": projectId,
      "X-Appwrite-Key": apiKey,
      "Content-Type": "application/json",
      "X-Appwrite-Response-Format": "1.6.0"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!response.ok) {
    const err = new Error(data.message || `Appwrite API retornou ${response.status}`);
    err.status = response.status;
    err.type = data.type;
    throw err;
  }
  return data;
}

function queryUrl(path, queries = []) {
  const base = endpoint.endsWith("/") ? endpoint : endpoint + "/";
  const url = new URL(path.replace(/^\/+/, ""), base);
  for (const query of queries) url.searchParams.append("queries[]", JSON.stringify(query));
  return url.pathname + url.search;
}
async function listRows(api, tableId, queries = []) {
  return api(queryUrl(`/tablesdb/${databaseId}/tables/${tableId}/rows`, queries));
}
async function createRow(api, tableId, data, permissions) {
  return api(`/tablesdb/${databaseId}/tables/${tableId}/rows`, "POST", {
    rowId: makeId(), data, permissions
  });
}
async function getRow(api, tableId, rowId) {
  return api(`/tablesdb/${databaseId}/tables/${tableId}/rows/${encodeURIComponent(rowId)}`);
}
async function updateRow(api, tableId, rowId, data) {
  return api(`/tablesdb/${databaseId}/tables/${tableId}/rows/${encodeURIComponent(rowId)}`, "PATCH", { data });
}
async function getStaff(api, userId) {
  const path = queryUrl(`/teams/${staffTeamId}/memberships`, [
    { method: "equal", attribute: "userId", values: [userId] },
    { method: "limit", values: [10] }
  ]);
  const result = await api(path);
  const membership = (result.memberships || []).find(item => item.userId === userId && item.confirm === true);
  if (!membership) {
    const err = new Error("Conta sem participação ativa na equipe Spenciere.");
    err.status = 403;
    throw err;
  }
  return membership;
}
function requireRole(membership, allowed) {
  if (!membership.roles.some(role => allowed.includes(role))) {
    const err = new Error("Seu cargo não permite esta operação.");
    err.status = 403;
    throw err;
  }
}
function jsonError(res, err) {
  const status = err.status || 500;
  return res.json({
    ok: false,
    error: status === 403 ? "forbidden" : "request_failed",
    message: status === 500 ? "Não foi possível concluir a operação." : err.message
  }, status);
}

export default async ({ req, res, log, error }) => {
  try {
    const apiKey = req.headers["x-appwrite-key"] || process.env.APPWRITE_FUNCTION_API_KEY;
    if (!projectId || !apiKey) {
      const err = new Error("A chave efêmera do Appwrite não foi fornecida à execução.");
      err.status = 401;
      throw err;
    }
    const api = (path, method = "GET", body) => apiRequest(path, method, body, apiKey);
    const userId = req.headers["x-appwrite-user-id"];
    if (!userId) return res.json({ ok: false, message: "Entre na sua conta para continuar." }, 401);
    const method = String(req.method || "GET").toUpperCase();
    const body = req.bodyJson || {};
    // The SDK execution endpoint may deliver every execution at "/"; carry the internal route in JSON.
    const path = String(body.__route || req.path || "/").replace(/\/+$/, "") || "/";
    const now = new Date().toISOString();
    const user = await api(`/users/${encodeURIComponent(userId)}`);

    if (path === "/profile" && method === "POST") {
      const existing = await listRows(api, tableIds.customers, [
        { method: "equal", attribute: "authUid", values: [userId] },
        { method: "limit", values: [1] }
      ]);
      if (existing.rows?.length) return res.json({ ok: true, profile: existing.rows[0], repaired: false });
      const name = String(body.name || user.name || user.email?.split("@")[0] || "Cliente").trim().slice(0, 120);
      const phone = String(body.phone || "").trim().slice(0, 30);
      const profile = await createRow(api, tableIds.customers, {
        authUid: userId, name, email: String(user.email || "").toLowerCase(), phone, createdAt: now
      }, [uidPermission("read", userId)]);
      return res.json({ ok: true, profile, repaired: true });
    }


    if (path === "/support/messages" && method === "GET") {
      const result = await listRows(api, tableIds.messages, [
        { method: "equal", attribute: "customerUid", values: [userId] },
        { method: "orderAsc", attribute: "createdAt" },
        { method: "limit", values: [100] }
      ]);
      return res.json({ ok: true, messages: result.rows || [] });
    }
    if (path === "/support/messages" && method === "POST") {
      const message = String(body.message || "").trim().slice(0, 4000);
      if (!message) return res.json({ ok: false, message: "Digite uma mensagem." }, 400);
      const row = await createRow(api, tableIds.messages, {
        conversationId: userId, customerUid: userId,
        customerName: String(user.name || "Cliente").slice(0, 120),
        customerEmail: String(user.email || "").toLowerCase(),
        senderRole: "customer", senderUid: userId, message,
        createdAt: now, readByStaff: false, readByCustomer: true
      }, [uidPermission("read", userId), uidPermission("update", userId), teamPermission("read"), teamPermission("update", "admin"), teamPermission("update", "owner"), teamPermission("update", "manager"), teamPermission("update", "employee")]);
      return res.json({ ok: true, message: row });
    }

    if (path.startsWith("/admin/")) {
      const membership = await getStaff(api, userId);

      if (path === "/admin/messages" && method === "GET") {
        const result = await listRows(api, tableIds.messages, [{ method: "orderDesc", attribute: "createdAt" }, { method: "limit", values: [500] }]);
        return res.json({ ok: true, messages: result.rows || [] });
      }
      if (path === "/admin/messages" && method === "POST") {
        requireRole(membership, ["owner", "admin", "manager", "employee"]);
        const conversationId = String(body.conversationId || "");
        const message = String(body.message || "").trim().slice(0, 4000);
        if (!conversationId || !message) return res.json({ ok: false, message: "Conversa ou mensagem inválida." }, 400);
        const customerRows = await listRows(api, tableIds.messages, [{ method: "equal", attribute: "conversationId", values: [conversationId] }, { method: "limit", values: [1] }]);
        const customer = customerRows.rows?.[0];
        if (!customer) return res.json({ ok: false, message: "Conversa não encontrada." }, 404);
        const row = await createRow(api, tableIds.messages, { conversationId, customerUid: customer.customerUid, customerName: customer.customerName, customerEmail: customer.customerEmail, senderRole: "staff", senderUid: userId, message, createdAt: now, readByStaff: true, readByCustomer: false }, [uidPermission("read", customer.customerUid), uidPermission("update", customer.customerUid), teamPermission("read"), teamPermission("update", "admin"), teamPermission("update", "owner"), teamPermission("update", "manager"), teamPermission("update", "employee")]);
        return res.json({ ok: true, message: row });
      }

      if (path === "/admin/access" && method === "GET") {
        return res.json({ ok: true, roles: membership.roles, userId });
      }
      if (path === "/admin/data" && method === "GET") {
        const [customerRows, vehicleRows, orderRows, queueRows] = await Promise.all([
          listRows(api, tableIds.customers, [{ method: "orderDesc", attribute: "$createdAt" }, { method: "limit", values: [100] }]),
          listRows(api, tableIds.vehicles, [{ method: "orderDesc", attribute: "$createdAt" }, { method: "limit", values: [100] }]),
          listRows(api, tableIds.orders, [{ method: "orderDesc", attribute: "$createdAt" }, { method: "limit", values: [100] }]),
          listRows(api, tableIds.queue, [{ method: "limit", values: [1] }])
        ]);
        return res.json({
          ok: true, customers: customerRows.rows || [], vehicles: vehicleRows.rows || [],
          orders: orderRows.rows || [], queue: queueRows.rows?.[0] || null,
          staffRoles: membership.roles
        });
      }
      if (path === "/admin/vehicles" && method === "POST") {
        requireRole(membership, ["owner", "admin", "manager"]);
        const customerId = String(body.customerId || "");
        if (!customerId) return res.json({ ok: false, message: "Selecione um cliente." }, 400);
        const customerResult = await listRows(api, tableIds.customers, [
          { method: "equal", attribute: "authUid", values: [customerId] },
          { method: "limit", values: [1] }
        ]);
        if (!customerResult.rows?.[0]) return res.json({ ok: false, message: "Cliente não encontrado." }, 404);
        const vehicleData = body.vehicle || {};
        const orderData = body.order || {};
        const allowedStatuses = ["scheduled", "received", "washing", "interior", "polishing", "finishing", "ready", "delivered", "cancelled"];
        if (!String(vehicleData.make || "").trim() || !String(vehicleData.model || "").trim() || !String(orderData.serviceName || "").trim()) return res.json({ ok: false, message: "Informe marca, modelo e serviço do veículo." }, 400);
        if (orderData.status && !allowedStatuses.includes(String(orderData.status))) return res.json({ ok: false, message: "Etapa inicial inválida." }, 400);
        const vehicle = await createRow(api, tableIds.vehicles, {
          customerId,
          make: String(vehicleData.make || "").trim().slice(0, 80),
          model: String(vehicleData.model || "").trim().slice(0, 100),
          ...(Number.isInteger(Number(vehicleData.year)) && vehicleData.year ? { year: Number(vehicleData.year) } : {}),
          plate: String(vehicleData.plate || "").trim().toUpperCase().slice(0, 12),
          color: String(vehicleData.color || "").trim().slice(0, 50),
          notes: String(vehicleData.notes || "").trim(),
          createdAt: now, updatedAt: now
        }, [
          uidPermission("read", customerId), teamPermission("read"),
          ...["employee", "manager", "admin", "owner"].map(role => teamPermission("update", role)),
          teamPermission("delete", "admin"), teamPermission("delete", "owner")
        ]);
        const order = await createRow(api, tableIds.orders, {
          customerId, vehicleId: vehicle.$id,
          serviceName: String(orderData.serviceName || "Serviço automotivo").trim().slice(0, 120),
          status: String(orderData.status || "received"),
          description: String(orderData.description || "").trim(),
          queuePosition: Math.max(0, Number(orderData.queuePosition || 0)),
          estimatedMinutes: Math.max(0, Number(orderData.estimatedMinutes || 0)),
          ...(orderData.scheduledAt ? { scheduledAt: String(orderData.scheduledAt) } : {}),
          createdAt: now, updatedAt: now
        }, [
          uidPermission("read", customerId), teamPermission("read"),
          ...["employee", "manager", "admin", "owner"].map(role => teamPermission("update", role)),
          teamPermission("delete", "admin"), teamPermission("delete", "owner")
        ]);
        await createRow(api, tableIds.history, {
          orderId: order.$id, vehicleId: vehicle.$id, status: order.status,
          title: "Veículo recebido", details: String(orderData.description || "Atendimento cadastrado pela equipe."),
          photoFileIds: "[]", createdBy: userId, createdAt: now
        }, [uidPermission("read", customerId), teamPermission("read")]);
        return res.json({ ok: true, vehicle, order });
      }
      if (path === "/admin/orders/status" && method === "PATCH") {
        requireRole(membership, ["owner", "admin", "manager", "employee"]);
        const orderId = String(body.orderId || "");
        const status = String(body.status || "");
        const allowed = ["scheduled", "received", "washing", "interior", "polishing", "finishing", "ready", "delivered", "cancelled"];
        if (!orderId || !allowed.includes(status)) return res.json({ ok: false, message: "Ordem ou status inválido." }, 400);
        const order = await getRow(api, tableIds.orders, orderId);
        const update = { status, updatedAt: now };
        if (status === "washing" && !order.startedAt) update.startedAt = now;
        if (status === "ready" || status === "delivered") update.completedAt = now;
        const updated = await updateRow(api, tableIds.orders, orderId, update);
        const titles = {
          scheduled: "Agendado", received: "Veículo recebido", washing: "Lavagem externa",
          interior: "Higienização interna", polishing: "Polimento", finishing: "Finalização",
          ready: "Pronto para retirada", delivered: "Veículo entregue", cancelled: "Atendimento cancelado"
        };
        await createRow(api, tableIds.history, {
          orderId, vehicleId: order.vehicleId, status, title: titles[status],
          details: "Etapa atualizada pela equipe.", photoFileIds: "[]", createdBy: userId, createdAt: now
        }, [uidPermission("read", order.customerId), teamPermission("read")]);
        return res.json({ ok: true, order: updated });
      }
      if (path === "/admin/queue" && method === "POST") {
        requireRole(membership, ["owner", "admin", "manager"]);
        const count = Number(body.waitingCount);
        if (!Number.isInteger(count) || count < 0 || count > 500) return res.json({ ok: false, message: "Quantidade inválida." }, 400);
        const data = {
          waitingCount: count, estimatedMinutes: Math.max(0, Number(body.estimatedMinutes || 0)),
          publicMessage: String(body.publicMessage || "").slice(0, 300), updatedAt: now, updatedBy: userId
        };
        let row;
        try {
          await getRow(api, tableIds.queue, "current");
          row = await updateRow(api, tableIds.queue, "current", data);
        } catch (err) {
          if (err.status !== 404) throw err;
          row = await api(`/tablesdb/${databaseId}/tables/${tableIds.queue}/rows`, "POST", {
            rowId: "current", data,
            permissions: [
              permission("read", "any"), teamPermission("update", "owner"),
              teamPermission("update", "admin"), teamPermission("update", "manager")
            ]
          });
        }
        return res.json({ ok: true, queue: row });
      }
      return res.json({ ok: false, message: "Rota não encontrada." }, 404);
    }
    return res.json({ ok: false, message: "Rota não encontrada." }, 404);
  } catch (err) {
    error(err);
    return jsonError(res, err);
  }
};
