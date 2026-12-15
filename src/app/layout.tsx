import type { Metadata } from "next";
import { Onest } from "next/font/google";
import "./globals.css";

const onest = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-onest", weight: ["400", "500", "700", "800"] });

export const metadata: Metadata = {
  title: "Поруч — медичний патронаж вдома",
  description: "Медичний патронаж вдома для літніх людей у Дарницькому районі Києва: та сама медсестра, лікар служби, звіт родичам після кожного візиту.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="uk" className={onest.variable}>
      <body>{children}</body>
    </html>
  );
}
