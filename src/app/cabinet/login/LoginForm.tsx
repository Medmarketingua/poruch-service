"use client";
import { useActionState } from "react";
import { familyLogin } from "../actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(familyLogin, {});
  return (
    <form action={action}>
      <h1 style={{ fontSize: 24, margin: 0 }}>Кабінет родини</h1>
      <p className="note" style={{ margin: 0 }}>Звіти про візити, показники й план догляду вашого рідного.</p>
      <label>Email<input key={state.email} name="email" type="email" autoComplete="username" required defaultValue={state.email} /></label>
      <label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>
      {state.error && <p className="err" role="alert" style={{ margin: 0 }}>{state.error}</p>}
      <button className="btn blue" disabled={pending}>{pending ? "Входимо…" : "Увійти"}</button>
      <p className="note" style={{ margin: 0 }}>Доступ видає служба після укладення договору. Забули пароль — напишіть нам у месенджер.</p>
    </form>
  );
}
