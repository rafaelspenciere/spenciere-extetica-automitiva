import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const config = read("../supabase-config.js");
const client = read("../appwrite-client.js");
const customer = read("../cliente.js");
const admin = read("../admin.js");
const adminHtml = read("../admin.html");
const reset = read("../reset-password.html");

test("Supabase project configuration uses only a publishable browser key", () => {
  assert.match(config, /https:\/\/besqwxyinrhfoyhoxutv\.supabase\.co/);
  assert.match(config, /sb_publishable_/);
  assert.doesNotMatch(config.replace(/^\\s*\\/\\/.*$/gm, ""), /service_role|sb_secret_/i);
});

test("Supabase client provides Auth, customer, vehicle, order, queue and support methods", () => {
  for (const method of ["signUp", "signInWithPassword", "resetPasswordForEmail", "getUser"]) assert.ok(client.includes(method));
  for (const method of ["getAppwriteCustomerVehicles", "getAppwriteServiceOrders", "getAppwriteAdminData", "saveAppwriteQueue", "getCustomerSupportMessages", "sendAdminSupportMessage"]) assert.ok(client.includes(method));
  assert.ok(customer.includes("sendCustomerSupportMessage"));
  assert.ok(admin.includes("getAdminSupportMessages"));
});

test("Admin workspace retains role-gated access and support controls", () => {
  assert.ok(admin.includes('["owner", "admin", "manager"]'));
  for (const id of ["supportThreads", "supportThreadMessages", "supportReplyForm", "refreshSupport"]) assert.ok(adminHtml.includes('id="'+id+'"'));
});

test("Password recovery is handled by Supabase Auth", () => {
  assert.ok(reset.includes("supabase.auth.updateUser"));
  assert.ok(reset.includes("supabase-config.js"));
  assert.doesNotMatch(reset, /sdk\.appwrite\.io/);
});
