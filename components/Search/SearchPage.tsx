"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import axios from "axios";
import {
    Search,
    Users,
    Loader2,
    ChevronRight,
    Frown,
    AlertCircle,
    RefreshCw,
    UserRound,
} from "lucide-react";

type SearchUser = {
    id: string;
    username: string;
    name: string;
    avatar: string | null;
};

type SearchResponse = {
    success: boolean;
    message: string;
    data: {
        users: SearchUser[];
    };
};

type SearchStatus = "idle" | "loading" | "success" | "empty" | "error";

export default function SearchPage() {
    const [username, setUsername] = useState("");
    const [debouncedUsername, setDebouncedUsername] = useState("");
    const [retryCount, setRetryCount] = useState(0);

    const [users, setUsers] = useState<SearchUser[]>([]);
    const [status, setStatus] = useState<SearchStatus>("idle");

    const requestIdRef = useRef(0);

    // Debounce username input
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedUsername(username.trim().toLowerCase());
        }, 450);

        return () => clearTimeout(timer);
    }, [username]);

    // Fetch matching users
    useEffect(() => {
        const searchUsername = debouncedUsername.trim().toLowerCase();

        if (!searchUsername) {
            setUsers([]);
            setStatus("idle");
            return;
        }

        const controller = new AbortController();
        const requestId = ++requestIdRef.current;

        const fetchUsers = async () => {
            try {
                setStatus("loading");

                const response = await axios.get<SearchResponse>(
                    `/api/search/${encodeURIComponent(searchUsername)}`,
                    { signal: controller.signal }
                );

                if (requestId !== requestIdRef.current) return;

                const fetchedUsers = response.data.data.users;

                setUsers(fetchedUsers);
                setStatus(fetchedUsers.length > 0 ? "success" : "empty");
            } catch (error) {
                if (controller.signal.aborted) return;

                if (requestId !== requestIdRef.current) return;

                console.error("Search users error:", error);

                setUsers([]);
                setStatus("error");
            }
        };

        fetchUsers();

        return () => {
            controller.abort();
        };
    }, [debouncedUsername, retryCount]);

    // Search immediately when button is clicked
    const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        setDebouncedUsername(username.trim().toLowerCase());
        setRetryCount((prev) => prev + 1);
    };

    // Retry after an error
    const handleRetry = () => {
        setRetryCount((prev) => prev + 1);
    };

    return (
        <main className="min-h-screen px-4 py-10 sm:px-6">
            <div className="mx-auto w-full max-w-2xl">

                {/* Heading */}
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                        Find People
                    </h1>

                    <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                        Discover people and explore their profiles.
                    </p>
                </div>

                {/* Search Form */}
                <form onSubmit={handleSearch} className="flex gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />

                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Search by username..."
                            maxLength={10}
                            autoComplete="off"
                            className="h-12 w-full rounded-lg border border-input bg-background pl-12 pr-4 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
                        />
                    </div>

                    <button
                        type="submit"
                        className="h-12 rounded-lg bg-black px-5 text-sm font-boldgit text-white transition hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90"
                    >
                        Search
                    </button>
                </form>

                {/* Search Results */}
                <div className="mt-7">

                    {/* Initial State */}
                    {status === "idle" && (
                        <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-border px-4 py-8 text-center">
                            <Users className="mb-3 h-8 w-8 text-muted-foreground" />

                            <p className="text-sm text-muted-foreground">
                                Search for someone to discover their profile.
                            </p>
                        </div>
                    )}

                    {/* Loading State */}
                    {status === "loading" && (
                        <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-border px-4 py-8">
                            <Loader2 className="mb-3 h-8 w-8 animate-spin text-muted-foreground" />

                            <p className="text-sm text-muted-foreground">
                                Searching for users...
                            </p>
                        </div>
                    )}

                    {/* Users Found */}
                    {status === "success" && (
                        <div className="overflow-hidden rounded-xl border border-border">
                            {users.map((user) => (
                                <Link
                                    key={user.id}
                                    href={`/profile/${user.id}`}
                                    className="flex items-center gap-4 border-b border-border px-4 py-4 transition-colors last:border-b-0 hover:bg-muted/50"
                                >
                                    {/* Avatar */}
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                                        {user.avatar ? (
                                            <img
                                                src={user.avatar}
                                                alt={`${user.username}'s avatar`}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <UserRound className="h-6 w-6 text-muted-foreground" />
                                        )}
                                    </div>

                                    {/* User Details */}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold">
                                            {user.username}
                                        </p>

                                        <p className="truncate text-sm text-muted-foreground">
                                            {user.name}
                                        </p>
                                    </div>

                                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                                </Link>
                            ))}

                            <p className="px-4 py-3 text-center text-xs text-muted-foreground">
                                Showing up to 15 results
                            </p>
                        </div>
                    )}

                    {/* No Users Found */}
                    {status === "empty" && (
                        <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-border px-4 py-8 text-center">
                            <Frown className="mb-3 h-8 w-8 text-muted-foreground" />

                            <p className="text-sm font-medium">
                                No users found.
                            </p>

                            <p className="mt-1 text-sm text-muted-foreground">
                                Try another username.
                            </p>
                        </div>
                    )}

                    {/* Error State */}
                    {status === "error" && (
                        <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-border px-4 py-8 text-center">
                            <AlertCircle className="mb-3 h-8 w-8 text-destructive" />

                            <p className="text-sm font-medium">
                                Couldn't load users.
                            </p>

                            <p className="mt-1 text-sm text-muted-foreground">
                                Please try again.
                            </p>

                            <button
                                type="button"
                                onClick={handleRetry}
                                className="mt-4 flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Try Again
                            </button>
                        </div>
                    )}

                </div>
            </div>
        </main>
    );
}