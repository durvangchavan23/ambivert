"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Bell } from "lucide-react";
import LogoutButton from "@/components/Navbar/LogoutButton";

export default function Navbar() {
    const { data: session, status } = useSession();

    const isLoggedIn = status === "authenticated";
    const userId = session?.user?.id;

    return (
        <header className="sticky top-0 z-50 w-full border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-[#111111]">
            <nav className="mx-auto flex h-[72px] w-full items-center justify-between px-4 sm:px-6 lg:px-8">

                {/* Ambivert Logo */}
                <Link
                    href="/"
                    className="text-3xl font-bold italic tracking-tight text-foreground sm:text-4xl"
                    style={{ fontFamily: "cursive" }}
                >
                    Ambivert
                </Link>

                {/* Navbar Actions */}
                <div className="flex items-center gap-3 sm:gap-5">

                    {isLoggedIn ? (
                        <>
                            {/* Notifications */}
                            <Link
                                href={`/notification/${userId}`}
                                aria-label="Notifications"
                                className="relative flex h-10 w-10 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted"
                            >
                                <Bell className="h-6 w-6" />
                            </Link>

                            {/* Logout */}
                            <LogoutButton />
                        </>
                    ) : status === "unauthenticated" ? (
                        <>
                            {/* Login */}
                            <Link
                                href="/sign-in"
                                className="
                                    rounded-lg border-2 border-black
                                    bg-transparent px-4 py-2.5
                                    text-sm font-semibold text-black
                                    transition-colors
                                    hover:bg-black hover:text-white
                                    dark:border-white dark:text-white
                                    dark:hover:bg-white dark:hover:text-black
                                    sm:px-6
                                "
                            >
                                LOGIN
                            </Link>

                            {/* Signup */}
                            <Link
                                href="/sign-up"
                                className="
                                    rounded-lg bg-black px-4 py-2.5
                                    text-sm font-semibold text-white
                                    transition-colors hover:bg-black/85
                                    dark:bg-white dark:text-black
                                    dark:hover:bg-white/85
                                    sm:px-6
                                "
                            >
                                SIGN UP
                            </Link>
                        </>
                    ) : (
                        // Avoid showing logged-out buttons while session loads
                        <div className="h-10 w-32" />
                    )}

                </div>
            </nav>
        </header>
    );
}