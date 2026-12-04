"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
    LayoutGrid,
    Search,
    SquarePlus,
    UserRound,
    X,
} from "lucide-react";

function TwitterBird({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className={className}
        >
            <path d="M23.953 4.57a10 10 0 0 1-2.825.775 4.932 4.932 0 0 0 2.163-2.723 9.99 9.99 0 0 1-3.127 1.195 4.916 4.916 0 0 0-8.384 4.482A13.94 13.94 0 0 1 1.64 3.162a4.916 4.916 0 0 0 1.523 6.557 4.903 4.903 0 0 1-2.229-.616v.062a4.918 4.918 0 0 0 3.946 4.817 4.936 4.936 0 0 1-2.224.084 4.924 4.924 0 0 0 4.6 3.417A9.868 9.868 0 0 1 0 19.54a13.93 13.93 0 0 0 7.548 2.213c9.057 0 14.01-7.503 14.01-14.01 0-.213-.005-.425-.014-.636a10.012 10.012 0 0 0 2.409-2.548Z" />
        </svg>
    );
}

const navigationItems = [
    {
        name: "Posts",
        href: "/",
        icon: LayoutGrid,
        match: (path: string) => path === "/",
    },
    {
        name: "Tweets",
        href: "/all-tweets",
        icon: TwitterBird,
        match: (path: string) => path === "/all-tweets",
    },
    {
        name: "Search",
        href: "/search",
        icon: Search,
        match: (path: string) => path === "/search",
    },
];

function BottomNavbarContent() {
    const pathname = usePathname();
    const { data: session, status } = useSession();

    const [isUploadOpen, setIsUploadOpen] = useState(false);
    const uploadRef = useRef<HTMLDivElement>(null);

    const userId = session?.user?.id;

    const isUploadActive =
        pathname === "/tweet-upload" || pathname === "/post-upload";

    // Close upload popup when clicking outside or pressing Escape
    useEffect(() => {
        if (!isUploadOpen) return;

        const handleOutsideClick = (event: MouseEvent) => {
            if (
                uploadRef.current &&
                !uploadRef.current.contains(event.target as Node)
            ) {
                setIsUploadOpen(false);
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsUploadOpen(false);
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("keydown", handleEscape);

        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("keydown", handleEscape);
        };
    }, [isUploadOpen]);

    const getIconClass = (active: boolean) =>
        `flex h-11 w-11 items-center justify-center rounded-xl transition-colors duration-200 sm:h-12 sm:w-12 ${active
            ? "bg-muted text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`;

    return (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50">
            <nav
                aria-label="Main navigation"
                className="pointer-events-auto mx-auto w-full max-w-5xl border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-gray-700 dark:bg-[#111111]"
            >
                <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-around px-3 sm:h-[72px] sm:px-6">

                    {/* Common navigation */}
                    {navigationItems.slice(0, 2).map((item) => {
                        const Icon = item.icon;
                        const active = item.match(pathname);

                        return (
                            <Link
                                key={item.name}
                                href={item.href}
                                aria-label={item.name}
                                aria-current={active ? "page" : undefined}
                                title={item.name}
                                className={getIconClass(active)}
                            >
                                <Icon className="h-6 w-6 sm:h-[26px] sm:w-[26px]" />
                            </Link>
                        );
                    })}

                    {/* Upload - logged-in users only */}
                    {status === "authenticated" && (
                        <div ref={uploadRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setIsUploadOpen((prev) => !prev)}
                                aria-label="Upload"
                                aria-expanded={isUploadOpen}
                                aria-haspopup="menu"
                                title="Upload"
                                className={getIconClass(
                                    isUploadOpen || isUploadActive
                                )}
                            >
                                {isUploadOpen ? (
                                    <X className="h-6 w-6 sm:h-[26px] sm:w-[26px]" />
                                ) : (
                                    <SquarePlus className="h-6 w-6 sm:h-[26px] sm:w-[26px]" />
                                )}
                            </button>

                            {/* Upload popup */}
                            {isUploadOpen && (
                                <div
                                    role="menu"
                                    className="absolute bottom-full left-1/2 mb-3 w-48 -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-white p-1.5 shadow-xl dark:bg-[#181818] space-y-2"
                                >
                                    <Link
                                        href="/tweet-upload"
                                        role="menuitem"
                                        onClick={() => setIsUploadOpen(false)}
                                        className="block rounded-lg px-4 py-3 text-sm text-foreground transition-colors hover:bg-muted text-center border-4 dark:border-white border-black  font-bold"
                                    >
                                        Upload Tweet
                                    </Link>

                                    <Link
                                        href="/tweet-upload"
                                        role="menuitem"
                                        onClick={() => setIsUploadOpen(false)}
                                        className="block rounded-lg px-4 py-3 text-sm text-foreground transition-colors hover:bg-muted text-center border-4 dark:border-white border-black  font-bold"
                                    >
                                        Upload Post
                                    </Link>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Search */}
                    {(() => {
                        const item = navigationItems[2];
                        const active = item.match(pathname);
                        const Icon = item.icon;

                        return (
                            <Link
                                href={item.href}
                                aria-label={item.name}
                                aria-current={active ? "page" : undefined}
                                title={item.name}
                                className={getIconClass(active)}
                            >
                                <Icon className="h-6 w-6 sm:h-[26px] sm:w-[26px]" />
                            </Link>
                        );
                    })()}

                    {/* Profile - logged-in users only */}
                    {status === "authenticated" && userId && (
                        <Link
                            href={`/profile/${userId}`}
                            aria-label="Profile"
                            aria-current={
                                pathname.startsWith("/profile/")
                                    ? "page"
                                    : undefined
                            }
                            title="Profile"
                            className={getIconClass(
                                pathname.startsWith("/profile/")
                            )}
                        >
                            <UserRound className="h-6 w-6 sm:h-[26px] sm:w-[26px]" />
                        </Link>
                    )}
                </div>
            </nav>
        </div>
    );
}

export default function BottomNavbar() {
    return (
        <Suspense
            fallback={
                <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50">
                    <nav className="pointer-events-auto mx-auto h-16 w-full max-w-5xl border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-gray-700 dark:bg-[#111111] sm:h-[72px]">
                    </nav>
                </div>
            }
        >
            <BottomNavbarContent />
        </Suspense>
    );
}