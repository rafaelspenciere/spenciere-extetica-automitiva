import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const config = read("../appwrite-config.js");
const client = read("../appwrite-client.js");
const functionCode = read("../appwrite-function/src/main.js");
const customer = read("../cliente.js");
const admin = read("../admin.js");
const adminHtml = read("../admin.html");

test("Appwrite config maps every table used by the API", () => {
  for (const id of ["customer_profiles", "vehicles", "service_orders", "service_history", "queue_settings", "customer_messages"]) {
    assert.ok(config.includes('"'+id+'"'), "Missing table mapping: "+id);
  }
});

test("customer support client methods map to authenticated API routes", () => {
  for (const route of ["/support/messages", "/admin/messages"]) assert.ok(client.includes(route));
  assert.ok(customer.includes("getCustomerSupportMessages"));
  assert.ok(customer.includes("sendCustomerSupportMessage"));
  assert.ok(admin.includes("getAdminSupportMessages"));
  assert.ok(admin.includes("sendAdminSupportMessage"));
});

test("server routes scope customer conversations to the authenticated user", () => {
  assert.match(functionCode, /attribute: "customerUid", values: \[userId\]/);
  assert.match(functionCode, /conversationId: userId, customerUid: userId/);
  assert.match(functionCode, /path === "\/admin\/messages"/);
  assert.match(functionCode, /requireRole\(membership, \["owner", "admin", "manager", "employee"\]\)/);
});

test("admin chat controls exist in the page markup", () => {
  for (const id of ["supportThreads", "supportThreadMessages", "supportReplyForm", "refreshSupport"]) {
    assert.ok(adminHtml.includes('id="'+id+'"'), "Missing admin chat element: "+id);
  }
});
