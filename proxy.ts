import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/config";

const GATED_PREFIXES = ["/admin", "/studio", "/account", "/profile", "/settings"];

export async function proxy(request: NextRequest) {
  try {
    const env = getSupabaseEnv();
    if (!env) {
      return NextResponse.next({ request });
    }

    let response = NextResponse.next({ request });

    const supabase = createServerClient(env.url, env.publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    const path = request.nextUrl.pathname;
    const isGated = GATED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
    const isAuthCallback =
      request.nextUrl.searchParams.has("code") || request.nextUrl.searchParams.has("token_hash");

    if (!user && isGated && !isAuthCallback) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      url.searchParams.set("signin", "1");
      return NextResponse.redirect(url);
    }

    if (user && isGated) {
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_banned")
          .eq("id", user.id)
          .maybeSingle();

        if (profile?.is_banned) {
          const url = request.nextUrl.clone();
          url.pathname = "/";
          url.searchParams.set("banned", "1");
          return NextResponse.redirect(url);
        }
      } catch {
        /* column may not exist until migration — allow through */
      }
    }

    return response;
  } catch (err) {
    console.error(
      "[proxy] session refresh skipped:",
      err instanceof Error ? err.message : err,
    );
    return NextResponse.next({ request });
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wav|mp3)$).*)",
  ],
};
