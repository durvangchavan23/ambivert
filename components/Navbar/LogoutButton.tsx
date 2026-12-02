"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";

export default function LogoutButton() {
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const handleLogout = async () => {
        if (isLoggingOut) return;

        setIsLoggingOut(true);

        try {
            await signOut({
                redirectTo: "/sign-in",
            });
        } catch (error) {
            console.error("Logout error:", error);
            setIsLoggingOut(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="
                rounded-lg border-2 border-black
                bg-transparent px-6 py-2.5
                text-sm font-semibold text-black
                transition-colors
                hover:bg-black hover:text-white
                disabled:cursor-not-allowed disabled:opacity-60
                dark:border-white dark:text-white
                dark:hover:bg-white dark:hover:text-black
            "
        >
            {isLoggingOut ? "LOGGING OUT..." : "LOGOUT"}
        </button>
    );
}