"use client";
import { useActionState } from "react";
import { savePage, type PageFormState } from "../../../actions";

type Page = { title: string; slug: string; menuTitle: string; summary: string; body: string; published: boolean; showInMenu: boolean; showInFooter: boolean; sort: number };

export default function PageForm({ id, page }: { id: string; page?: Page }) {
  const [state, action, pending] = useActionState<PageFormState, FormData>(savePage, {});
  const v = state.values;
  const val = (k: keyof Page, d: string) => (v ? v[k] ?? "" : d);
  const chk = (k: keyof Page, d: boolean) => (v ? v[k] === "on" : d);
  return (
    <>
      {state.error && <div className="flash bad" role="alert">{state.error}</div>}
      <form className="card form" action={action} key={JSON.stringify(v ?? null)}>
        <input type="hidden" name="id" value={id} />
        <label>Заголовок<input name="title" required defaultValue={val("title", page?.title ?? "")} /></label>
        <label>Адреса сторінки <span className="hint">латиницею: about, contacts</span><input name="slug" required pattern="[a-z0-9\-]+" defaultValue={val("slug", page?.slug ?? "")} /></label>
        <label>Назва в меню <span className="hint">коротко, порожньо — як заголовок</span><input name="menuTitle" maxLength={40} defaultValue={val("menuTitle", page?.menuTitle ?? "")} /></label>
        <label>Порядок<input name="sort" type="number" defaultValue={val("sort", String(page?.sort ?? 0))} /></label>
        <label className="w">Короткий опис <span className="hint">під заголовком і для пошукових систем</span><input name="summary" maxLength={300} defaultValue={val("summary", page?.summary ?? "")} /></label>
        <label className="w">Текст сторінки
          <span className="hint">Порожній рядок — новий абзац. «## Заголовок» — підзаголовок. «- пункт» — список. **жирний**, *курсив*, [текст](https://посилання).</span>
          <textarea name="body" rows={20} style={{ fontFamily: "ui-monospace, monospace", fontSize: 14 }} defaultValue={val("body", page?.body ?? "")} /></label>
        <div className="w" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          <label className="chk"><input type="checkbox" name="published" defaultChecked={chk("published", page?.published ?? true)} /> Опубліковано</label>
          <label className="chk"><input type="checkbox" name="showInMenu" defaultChecked={chk("showInMenu", page?.showInMenu ?? false)} /> У верхньому меню</label>
          <label className="chk"><input type="checkbox" name="showInFooter" defaultChecked={chk("showInFooter", page?.showInFooter ?? true)} /> У підвалі сайту</label>
        </div>
        <div className="acts"><button className="btn blue" disabled={pending}>{pending ? "Зберігаємо…" : "Зберегти"}</button></div>
      </form>
    </>
  );
}
