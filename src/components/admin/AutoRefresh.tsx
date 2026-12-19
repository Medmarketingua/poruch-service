"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      // Не оновлюємо, поки користувач щось вводить у формі.
      const a = document.activeElement;
      if (document.visibilityState === "visible" && !(a && ["INPUT", "SELECT", "TEXTAREA"].includes(a.tagName))) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
