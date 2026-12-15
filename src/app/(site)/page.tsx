import { getActiveFaq, getActivePackages, getActiveServices, getSettings } from "@/lib/data";
import { price } from "@/lib/format";
import LeadForm from "@/components/LeadForm";

const STEPS = [
  ["Заявка", "Залишаєте заявку на сайті або в месенджері."],
  ["Дзвінок", "Розпитуємо про стан і побут, радимо пакет."],
  ["Договір і оплата", "Підписуєте онлайн, платите іноземною карткою."],
  ["Перший огляд лікаря", "Лікар оцінює стан, ліки, ризики падінь і складає план."],
  ["Регулярні візити", "Приходить та сама медсестра, після кожного візиту — звіт."],
  ["Перегляд плану", "Раз на квартал лікар переглядає план разом з вами."],
];
const INCLUDED = [
  ["Контроль показників", "Тиск, пульс, SpO₂, цукор, вага, набряки, самопочуття."],
  ["Контроль ліків", "Таблетниця на тиждень, перевірка прийому й запасу, продовження е-рецептів."],
  ["Процедури вдома", "Ін'єкції, перев'язки, забір крові, ЕКГ — за призначенням лікаря."],
  ["Зв'язок із родиною", "Звіт після візиту, тривожні сповіщення, відеодзвінок з лікарем."],
];

export default async function Home({ searchParams }: { searchParams: Promise<{ pkg?: string }> }) {
  const [st, pkgs, svcs, qa, sp] = await Promise.all([getSettings(), getActivePackages(), getActiveServices(), getActiveFaq(), searchParams]);
  const chosen = pkgs.find((p) => p.slug === sp.pkg)?.id;

  return (
    <>
      <section className="band hero" id="top"><div className="in">
        <div>
          <span className="tag" style={{ background: "rgba(255,255,255,.16)", color: "#fff" }}>Медичний патронаж вдома · Дарницький район Києва</span>
          <h1 style={{ marginTop: 16 }}>{st.hero_title}</h1>
          <p className="lead">{st.hero_lead}</p>
          <div className="acts">
            <a className="btn" href="#order">Залишити заявку</a>
            <a className="btn ghost" href="#prices">Пакети й ціни</a>
          </div>
          <ul className="facts">
            <li>Одна медсестра на пацієнта</li>
            <li>Звіт після кожного візиту</li>
            <li>Оплата іноземною карткою</li>
          </ul>
        </div>
        <div className="msgs" aria-label="Приклад повідомлення родичу"><div className="scr">
          <div className="msg">
            <b>Візит до Ганни Петрівни завершено</b>
            <span className="t">Медсестра Оксана · 10:40–11:35</span>
            <div className="vit"><div>Тиск<strong>135/85</strong></div><div>Пульс<strong>72</strong></div><div>Цукор<strong>6,4</strong></div></div>
            <span className="t"><span className="ok">Стабільно.</span> Таблетницю розкладено на тиждень.</span>
          </div>
          <div className="msg"><b>Наступний візит</b><span className="t">Понеділок, 10:30</span></div>
          <p className="note" style={{ margin: "8px 4px 0" }}>Приклад, дані вигадані</p>
        </div></div>
      </div></section>

      <section className="band" id="how"><div className="in">
        <h2>Як це працює</h2>
        <p className="lead">Від заявки до першого візиту зазвичай минає кілька днів. Усе, що потрібно від вас, можна зробити онлайн з будь-якої країни.</p>
        <div className="steps">{STEPS.map(([h, p]) => <div className="step" key={h}><h3>{h}</h3><p>{p}</p></div>)}</div>
      </div></section>

      <section className="band" style={{ paddingTop: 0 }}><div className="in">
        <h2>Що входить у медичний патронаж</h2>
        <div className="grid4">{INCLUDED.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}</div>
      </div></section>

      <section className="band prices" id="prices"><div className="in">
        <h2>Пакети підписки</h2>
        <p className="lead">Щомісячна підписка, оплата карткою будь-якої країни. Пакет можна змінити з наступного місяця.</p>
        <div className="pk">
          {pkgs.map((p) => (
            <div className={`p${p.highlighted ? " hit" : ""}`} key={p.id}>
              {p.highlighted && <span className="tag" style={{ alignSelf: "flex-start" }}>Найчастіше обирають</span>}
              <h3 style={{ marginTop: 8 }}>{p.name}</h3>
              <p className="note" style={{ margin: 0 }}>{p.tagline}</p>
              <div className="pr">{price(p.priceFrom, p.priceTo)}</div>
              <div className="per">грн на місяць</div>
              <ul>{p.features.map((f, i) => <li key={i}><span>{f.label}</span><span>{f.value}</span></li>)}</ul>
              <a className="btn" href={`/?pkg=${p.slug}#order`}>Обрати {p.name}</a>
            </div>
          ))}
        </div>
        {st.prices_note && <p className="note" style={{ marginTop: 14 }}>{st.prices_note}</p>}
      </div></section>

      {svcs.length > 0 && (
        <section className="band" id="services"><div className="in">
          <h2>Додаткові послуги</h2>
          <p className="lead">Понад підписку, за призначенням лікаря служби. Ліки й лабораторні аналізи оплачуються окремо.</p>
          <table className="svc"><tbody>
            {svcs.map((v) => (
              <tr key={v.id}><td>{v.name}{v.description && <small>{v.description}</small>}</td>
                <td>{price(v.priceFrom, v.priceTo)} грн<small>{v.unit}</small></td></tr>
            ))}
          </tbody></table>
        </div></section>
      )}

      <section className="band" id="report" style={{ background: "var(--card)" }}><div className="in rep">
        <div>
          <h2>Так виглядає звіт, який ви отримуєте</h2>
          <p className="lead">Короткий звіт приходить у Telegram чи Viber одразу після візиту й зберігається в кабінеті родича. Якщо щось не так, ми повідомляємо одразу, не чекаючи звіту.</p>
          <p className="note">Приклад, імена й показники вигадані.</p>
        </div>
        <div className="doc" style={{ background: "var(--bg)" }}>
          <div className="hd"><b>Візит 10:40–11:35</b><span className="note">Медсестра Оксана К. · пацієнтка Ганна Петрівна, 78 р.</span></div>
          <div className="kv"><div>Тиск<strong>135/85</strong></div><div>Пульс<strong>72</strong></div><div>Цукор<strong>6,4</strong></div><div>SpO₂<strong>97%</strong></div></div>
          <h3>Що зроблено</h3>
          <ul><li>Виміряно показники, тиск у межах цілі лікаря</li><li>Таблетницю розкладено на 7 днів</li><li>Е-рецепт на амлодипін продовжено</li></ul>
          <h3>Що потрібно від вас</h3>
          <ul><li>Нічого. Наступний візит у понеділок, 10:30</li></ul>
        </div>
      </div></section>

      <section className="band team" id="team"><div className="in">
        <div>
          <h2>Лікар служби та центр первинної допомоги</h2>
          <p>Служба працює у складі КНП «ЦПМСД №2 Дарницького району м. Києва» — державного центру первинної медичної допомоги з ліцензією на медичну практику. Е-рецепти й направлення лишаються безкоштовними за декларацією.</p>
          <div className="doctor"><div className="ava" /><div><b>{st.doctor_name}</b><br /><span style={{ color: "#dbe6ff" }}>{st.doctor_about}</span></div></div>
        </div>
        <div>
          <h3 style={{ marginBottom: 12 }}>Коли ми на зв&apos;язку</h3>
          <div className="hours">
            <div><strong>{st.hours_visits}</strong><span>візити, будні</span></div>
            <div><strong>{st.hours_contact}</strong><span>зв&apos;язок у месенджерах — зручно і з Європи</span></div>
          </div>
          <div className="e103">Ми не замінюємо швидку допомогу. При загрозі життю телефонуйте 103.</div>
          <p style={{ marginTop: 16 }}>Працюємо лише в Дарницькому районі: {st.areas}.</p>
        </div>
      </div></section>

      <section className="band" id="faq"><div className="in faq">
        <h2>Часті запитання</h2>
        {qa.map((q, i) => <details key={q.id} open={i === 0}><summary>{q.question}</summary><p>{q.answer}</p></details>)}
      </div></section>

      <section className="band order" id="order"><div className="in">
        <div>
          <h2>Залиште заявку</h2>
          <p>Ми зв&apos;яжемося з вами в месенджері протягом робочого дня, відповімо на запитання й домовимося про перший огляд лікаря.</p>
          <p>Заявку залишає родич або сам пацієнт. Договір і згоди підписуються онлайн.</p>
        </div>
        <LeadForm key={chosen ?? 0} packages={pkgs.map((p) => ({ id: p.id, name: p.name }))} defaultPackageId={chosen} />
      </div></section>
    </>
  );
}
