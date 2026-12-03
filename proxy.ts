import { auth } from "@/app/api/auth/[...nextauth]/option";
import { NextResponse } from "next/server";

// Pages that require authentication.
const protectedPages = [
    "/playlist",
    "/post-upload",
    "/tweet-upload",
    // "/profile",
    "/notification",
];

// APIs that require authentication.
const protectedApis = [
    "/api/auth/upload-auth",

    "/api/comment/delete",
    "/api/comment/update",
    "/api/comment/upload",

    "/api/follow/toggle",
    "/api/like",

    "/api/playlist",

    "/api/post/delete",
    "/api/post/update",
    "/api/post/upload",

    "/api/tweet/delete",
    "/api/tweet/update",
    "/api/tweet/upload",

    "/api/upload/delete",

    "/api/user/change-username",
    "/api/user/current-user",
    "/api/user/edit",
];

// Pages authenticated users should not access.
const guestOnlyPages = [
    "/sign-in",
    "/sign-up",
];

// Exact prefix matching with path boundaries.
function matchesPath(pathname: string, route: string): boolean {
    return pathname === route || pathname.startsWith(`${route}/`);
}

function matchesAnyPath(pathname: string, routes: string[]): boolean {
    return routes.some((route) => matchesPath(pathname, route));
}

export const proxy = auth((request) => {
    const pathname = request.nextUrl.pathname;
    const isAuthenticated = Boolean(request.auth);

    const isApiRoute = pathname.startsWith("/api/");

    // Redirect authenticated users away from sign-in and sign-up.
    if (
        isAuthenticated &&
        matchesAnyPath(pathname, guestOnlyPages)
    ) {
        return NextResponse.redirect(new URL("/", request.url));
    }

    // Check protected pages and APIs.
    const requiresAuthentication = isApiRoute
        ? matchesAnyPath(pathname, protectedApis)
        : matchesAnyPath(pathname, protectedPages);

    if (requiresAuthentication && !isAuthenticated) {
        // APIs receive JSON instead of a page redirect.
        if (isApiRoute) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Authentication required.",
                },
                { status: 401 }
            );
        }

        // Preserve the requested page for a possible post-login redirect.
        const signInUrl = new URL("/sign-in", request.url);

        signInUrl.searchParams.set(
            "callbackUrl",
            request.nextUrl.href
        );

        return NextResponse.redirect(signInUrl);
    }

    return NextResponse.next();
});

// Only run Proxy on routes that need authentication checks.
export const config = {
    matcher: [
        "/playlist/:path*",
        "/post-upload/:path*",
        "/tweet-upload/:path*",
        "/profile/:path*",
        "/notification/:path*",

        "/sign-in",
        "/sign-up",

        "/api/auth/upload-auth/:path*",

        "/api/comment/delete/:path*",
        "/api/comment/update/:path*",
        "/api/comment/upload/:path*",

        "/api/follow/toggle/:path*",
        "/api/like/:path*",

        "/api/playlist/:path*",

        "/api/post/delete/:path*",
        "/api/post/update/:path*",
        "/api/post/upload/:path*",

        "/api/tweet/delete/:path*",
        "/api/tweet/update/:path*",
        "/api/tweet/upload/:path*",

        "/api/upload/delete/:path*",

        "/api/user/change-username/:path*",
        "/api/user/current-user/:path*",
        "/api/user/edit/:path*",
    ],
};