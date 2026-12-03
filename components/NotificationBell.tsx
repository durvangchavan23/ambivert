"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useSession } from "next-auth/react";

import { socket } from "@/lib/socket";

export default function NotificationBell() {
    const { status } = useSession();
    const pathname = usePathname();

    const [hasUnread, setHasUnread] = useState(false);

    useEffect(() => {
        if (status !== "authenticated") {
            setHasUnread(false);
            return;
        }

        // Notifications page handles marking notifications as read.
        if (pathname === "/notifications") {
            setHasUnread(false);
            return;
        }

        let active = true;

        const fetchUnread = async () => {
            try {
                const response = await fetch("/api/notification/unread");

                if (!response.ok) return;

                const result = await response.json();

                if (active && result.success) {
                    setHasUnread(result.data.hasUnread);
                }
            } catch (error) {
                console.error("Failed to fetch unread notifications:", error);
            }
        };

        const handleNewNotification = () => {
            setHasUnread(true);
        };

        socket.on("notification:new", handleNewNotification);
        socket.on("connect", fetchUnread);

        fetchUnread();

        return () => {
            active = false;

            socket.off("notification:new", handleNewNotification);
            socket.off("connect", fetchUnread);
        };
    }, [status, pathname]);

    return (
        <Link
            href="/notifications"
            aria-label={
                hasUnread
                    ? "Notifications, unread notifications"
                    : "Notifications"
            }
            className="relative flex h-10 w-10 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted"
        >
            <Bell className="h-6 w-6" />

            {hasUnread && (
                <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-[#111111]" />
            )}
        </Link>
    );
}