import "../cabinet.css";
import LoginForm from "./LoginForm";

export const metadata = { title: "Кабінет родини — Поруч", robots: { index: false } };

export default function Page() {
  return <div className="cab-login"><LoginForm /></div>;
}
