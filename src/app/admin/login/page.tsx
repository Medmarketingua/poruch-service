import "../admin.css";
import LoginForm from "./LoginForm";

export const metadata = { title: "Вхід — адмін-панель Поруч", robots: { index: false } };

export default function LoginPage() {
  return <div className="login"><LoginForm /></div>;
}
