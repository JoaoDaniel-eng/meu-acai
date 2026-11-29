import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";

test("rejeita o reset público mesmo com telefone e senha nova, sem banco configurado", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const response = await request(createApp())
      .post("/api/customers/reset-password")
      .send({
        phone: "5521999999999",
        newPassword: "senhaNovaMuitoSegura123",
        confirmPassword: "senhaNovaMuitoSegura123",
      });

    assert.equal(response.status, 410);
    assert.match(response.body.error, /desativada por segurança/i);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(
      JSON.stringify(response.body).includes("5521999999999"),
      false,
    );

    const adminResponse = await request(createApp())
      .post("/api/admin/customers/1/reset-password")
      .send({});
    assert.equal(adminResponse.status, 401);
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
