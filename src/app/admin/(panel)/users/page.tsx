import { asc } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, ROLES } from "@/lib/format";
import Flash from "@/components/admin/Flash";
import { createUser, resetPassword, toggleUser } from "../../actions";

export default async function Users({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin"]);
  const db = await getDb();
  const rows = await db.select().from(s.users).orderBy(asc(s.users.id));
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Користувачі</h1></div>
      <div className="wrap" style={{ marginBottom: 16 }}><table className="t">
        <thead><tr><th>Ім&apos;я</th><th>Email</th><th>Роль</th><th>Створено</th><th>Доступ</th><th>Новий пароль</th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id} className={u.active ? "" : "off"}>
            <td>{u.name}</td><td>{u.email}</td><td>{ROLES[u.role]}</td><td>{dateTime(u.createdAt)}</td>
            <td>{u.id === me.userId ? "це ви" : (
              <form action={toggleUser}><input type="hidden" name="id" value={u.id} /><button className="btn ghost sm">{u.active ? "Вимкнути" : "Увімкнути"}</button></form>)}</td>
            <td><form action={resetPassword} style={{ display: "flex", gap: 6 }}><input type="hidden" name="id" value={u.id} />
              <input name="password" type="password" minLength={10} placeholder="≥ 10 символів" autoComplete="new-password" style={{ minHeight: 38 }} />
              <button className="btn ghost sm">Змінити</button></form></td>
          </tr>))}
        </tbody>
      </table></div>
      <form className="card form" action={createUser}>
        <h2 className="w" style={{ fontSize: 18, margin: 0 }}>Додати користувача</h2>
        <label>Ім&apos;я<input name="name" required /></label>
        <label>Email<input name="email" type="email" required /></label>
        <label>Роль<select name="role" defaultValue="doctor">{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Пароль<input name="password" type="password" minLength={10} required autoComplete="new-password" /></label>
        <div className="acts"><button className="btn blue">Додати</button></div>
      </form>
    </>
  );
}
