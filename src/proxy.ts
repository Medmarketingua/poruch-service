import { NextResponse, type NextRequest } from "next/server";

// Оптимістична перевірка: без cookie сесії в адмінку не пускаємо.
// Повна перевірка підпису й ролі — у requireUser() на сервері.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();
  if (!req.cookies.get("poruch_session")) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
