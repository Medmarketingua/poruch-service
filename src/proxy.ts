import { NextResponse, type NextRequest } from "next/server";

// Оптимістична перевірка: без cookie сесії в адмінку чи кабінет не пускаємо.
// Повна перевірка підпису, ролі й доступу — на сервері (requireUser / requireRelative).
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/admin/login" || pathname === "/cabinet/login") return NextResponse.next();
  if (pathname.startsWith("/admin") && !req.cookies.get("poruch_session")) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  if (pathname.startsWith("/cabinet") && !req.cookies.get("poruch_family")) {
    return NextResponse.redirect(new URL("/cabinet/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin", "/admin/:path*", "/cabinet", "/cabinet/:path*"] };
