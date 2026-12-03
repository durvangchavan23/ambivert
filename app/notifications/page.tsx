"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { Bell, RefreshCw } from "lucide-react";

import { socket } from "@/lib/socket";

type NotificationItem = {
    id: string;
    actor: {
        username: string;
        avatar: string | null;
    } | null;
    type: "follow" | "like" | "comment";
    target: {
        contentType: "post" | "tweet" | "user";
        contentId: string;
    };
    message: string;
    isRead: boolean;
    createdAt: string;
};

type NotificationResponse = {
    success: boolean;
    message: string;
    data: {
        notifications: NotificationItem[];
        nextCursor: string | null;
        hasMore: boolean;
    };
};

const DEFAULT_AVATAR =
    "https://upload.wikimedia.org/wikipedia/commons/5/5f/Twitter_default_profile_400x400.png";

function getNotificationHref(notification: NotificationItem) {
    const { contentType, contentId } = notification.target;

    if (contentType === "user") {
        return `/profile/${contentId}`;
    }

    if (contentType === "post") {
        return `/post/${contentId}`;
    }

    return `/tweet/${contentId}`;
}

function getRelativeTime(date: string) {
    const seconds = Math.floor(
        (Date.now() - new Date(date).getTime()) / 1000
    );

    if (!Number.isFinite(seconds) || seconds < 0) return "Just now";
    if (seconds < 60) return "Just now";

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;

    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks}w ago`;

    return new Date(date).toLocaleDateString();
}

function NotificationSkeleton() {
    return (
        <div className="flex animate-pulse items-center gap-3 border-b border-border p-4">
            <div className="h-12 w-12 shrink-0 rounded-full bg-muted" />

            <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded bg-muted" />
                <div className="h-3 w-1/3 rounded bg-muted" />
            </div>
        </div>
    );
}

export default function NotificationsPage() {
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");
    const [hasMore, setHasMore] = useState(false);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [retry, setRetry] = useState(0);

    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const requestLockRef = useRef(false);

    const mergeNotifications = (
        current: NotificationItem[],
        incoming: NotificationItem[]
    ) => {
        const map = new Map<string, NotificationItem>();

        // Incoming items are newer, so they take priority.
        [...current, ...incoming].forEach((item) => {
            map.set(item.id, item);
        });

        return Array.from(map.values()).sort(
            (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
        );
    };

    const markAllAsRead = useCallback(async () => {
        try {
            await axios.patch("/api/notification/read");

            setNotifications((current) =>
                current.map((item) => ({
                    ...item,
                    isRead: true,
                }))
            );
        } catch (error) {
            console.error("Failed to mark notifications as read:", error);
        }
    }, []);

    // Fetch the first page.
    useEffect(() => {
        let active = true;

        const fetchNotifications = async () => {
            setLoading(true);
            setError("");
            requestLockRef.current = true;

            try {
                const response =
                    await axios.get<NotificationResponse>(
                        "/api/notification",
                        {
                            params: { limit: 20 },
                        }
                    );

                if (!active) return;

                if (!response.data.success) {
                    throw new Error(
                        response.data.message ||
                        "Unable to load notifications."
                    );
                }

                const data = response.data.data;

                setNotifications((current) =>
                    mergeNotifications(current, data.notifications)
                );

                setNextCursor(data.nextCursor);
                setHasMore(data.hasMore);

                // Only mark notifications as read after the first
                // page has loaded successfully.
                await markAllAsRead();
            } catch (error) {
                if (!active) return;

                setError(
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Unable to load notifications."
                        : error instanceof Error
                            ? error.message
                            : "Something went wrong."
                );
            } finally {
                if (active) {
                    setLoading(false);
                    requestLockRef.current = false;
                }
            }
        };

        fetchNotifications();

        return () => {
            active = false;
        };
    }, [retry, markAllAsRead]);

    // Listen for real-time notifications.
    useEffect(() => {
        const handleNewNotification = (
            notification: NotificationItem
        ) => {
            const readNotification = {
                ...notification,
                isRead: true,
            };

            setNotifications((current) =>
                mergeNotifications(current, [readNotification])
            );

            // The notification page is open, so persist its read state.
            markAllAsRead();
        };

        socket.on("notification:new", handleNewNotification);

        return () => {
            socket.off("notification:new", handleNewNotification);
        };
    }, [markAllAsRead]);

    // Fetch the next page.
    const loadMore = useCallback(async () => {
        if (
            requestLockRef.current ||
            !hasMore ||
            !nextCursor ||
            loading
        ) {
            return;
        }

        requestLockRef.current = true;
        setLoadingMore(true);

        try {
            const response =
                await axios.get<NotificationResponse>(
                    "/api/notification",
                    {
                        params: {
                            limit: 20,
                            cursor: nextCursor,
                        },
                    }
                );

            if (!response.data.success) {
                throw new Error(
                    response.data.message ||
                    "Unable to load more notifications."
                );
            }

            const data = response.data.data;

            setNotifications((current) =>
                mergeNotifications(current, data.notifications)
            );

            setNextCursor(data.nextCursor);
            setHasMore(data.hasMore);
        } catch (error) {
            console.error("Failed to load more notifications:", error);
        } finally {
            requestLockRef.current = false;
            setLoadingMore(false);
        }
    }, [hasMore, nextCursor, loading]);

    // Infinite scrolling.
    useEffect(() => {
        const sentinel = sentinelRef.current;

        if (!sentinel || !hasMore || loading) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    loadMore();
                }
            },
            {
                rootMargin: "300px",
            }
        );

        observer.observe(sentinel);

        return () => observer.disconnect();
    }, [hasMore, loading, loadMore]);

    return (
        <main className="mx-auto min-h-screen w-full max-w-[700px] px-4 py-6">
            <div className="mb-6 flex items-center gap-3">
                <Bell className="h-6 w-6" />

                <h1 className="text-2xl font-bold">
                    Notifications
                </h1>
            </div>

            <div className="overflow-hidden rounded-xl border border-border">
                {loading ? (
                    <>
                        {Array.from({ length: 6 }).map((_, index) => (
                            <NotificationSkeleton key={index} />
                        ))}
                    </>
                ) : error ? (
                    <div className="flex flex-col items-center gap-3 p-10 text-center">
                        <p className="font-medium">{error}</p>

                        <button
                            type="button"
                            onClick={() => setRetry((value) => value + 1)}
                            className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-80"
                        >
                            <RefreshCw className="h-4 w-4" />
                            Try again
                        </button>
                    </div>
                ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 p-12 text-center">
                        <Bell className="h-10 w-10 text-muted-foreground" />

                        <h2 className="text-lg font-semibold">
                            You&apos;re all caught up!
                        </h2>

                        <p className="text-sm text-muted-foreground">
                            You don&apos;t have any notifications right now.
                        </p>
                    </div>
                ) : (
                    <>
                        {notifications.map((notification) => (
                            <Link
                                key={notification.id}
                                href={getNotificationHref(notification)}
                                className={`flex items-center gap-3 border-b border-border p-4 transition-colors hover:bg-muted/70 ${!notification.isRead
                                        ? "bg-muted/50 dark:bg-muted/30"
                                        : "bg-background"
                                    }`}
                            >
                                <img
                                    src={
                                        notification.actor?.avatar ||
                                        DEFAULT_AVATAR
                                    }
                                    alt=""
                                    className="h-12 w-12 shrink-0 rounded-full object-cover"
                                />

                                <div className="min-w-0 flex-1">
                                    <p className="text-sm leading-relaxed">
                                        <span className="font-semibold">
                                            {notification.actor?.username ||
                                                "Unknown user"}
                                        </span>{" "}
                                        {notification.message}
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {getRelativeTime(
                                            notification.createdAt
                                        )}
                                    </p>
                                </div>

                                {!notification.isRead && (
                                    <span
                                        className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500"
                                        aria-label="Unread"
                                    />
                                )}
                            </Link>
                        ))}

                        <div
                            ref={sentinelRef}
                            className="h-2"
                        />

                        {loadingMore && (
                            <>
                                <NotificationSkeleton />
                                <NotificationSkeleton />
                            </>
                        )}

                        {!hasMore && (
                            <p className="p-5 text-center text-xs text-muted-foreground">
                                You&apos;re all caught up!
                            </p>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}