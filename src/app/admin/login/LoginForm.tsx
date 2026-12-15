"use client";
import { useActionState } from "react";
import { login } from "../actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action}>
      <h1 style={{ fontSize: 24, margin: 0 }}>Вхід до адмін-панелі</h1>
      <label>Email<input key={state.email} name="email" type="email" autoComplete="username" required defaultValue={state.email} /></label>
      <label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>
      {state.error && <p className="err" role="alert" style={{ margin: 0 }}>{state.error}</p>}
      <button className="btn blue" disabled={pending}>{pending ? "Входимо…" : "Увійти"}</button>
    </form>
  );
}
