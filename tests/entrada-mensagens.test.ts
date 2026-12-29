import assert from "node:assert/strict";
import { test } from "node:test";
import { avisoDoLogin, destinoInterno, mensagemDeErro } from "@/lib/auth/mensagens";

test("depois do link do e-mail, só se vai para dentro do sistema", () => {
  assert.equal(destinoInterno("/redefinir-senha"), "/redefinir-senha");
  assert.equal(destinoInterno("/configuracoes?parte=perfil"), "/configuracoes?parte=perfil");
  for (const fora of [null, "", "@outro.com", ".outro.com", "//outro.com", "/\\outro.com", "https://outro.com"]) {
    assert.equal(destinoInterno(fora), "/");
  }
});

test("erro do Supabase vira português, e falta de internet não é senha errada", () => {
  assert.equal(
    mensagemDeErro({ code: "invalid_credentials", status: 400 }, "x"),
    "E-mail ou senha incorretos."
  );
  assert.match(mensagemDeErro({ status: 429 }, "x"), /Muitas tentativas/);
  assert.match(
    mensagemDeErro({ name: "AuthRetryableFetchError", status: 0 }, "x"),
    /internet/
  );
  assert.match(mensagemDeErro(new TypeError("Failed to fetch"), "x"), /internet/);
});

test("quem chega ao login por um link que falhou fica sabendo", () => {
  assert.match(avisoDoLogin("link")!, /não funcionou/);
  assert.match(avisoDoLogin("convite_expirado")!, /venceu/);
  assert.equal(avisoDoLogin(undefined), null);
  assert.equal(avisoDoLogin("qualquer"), null);
});
