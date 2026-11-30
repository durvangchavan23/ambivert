"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import { Loader2, RefreshCw, MessageCircle } from "lucide-react";

import TweetCard, {
    type TweetResult,
} from "@/components/Tweet/TweetCard";

import TweetUpdateDialog from "@/components/Tweet/TweetUpdateDialog";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const TWEETS_LIMIT = 10;

type UserTweetsResponse = {
    success: boolean;
    message: string;
    data: {
        tweets: TweetResult[];
        nextCursor: string | null;
        hasMore: boolean;
    };
};

type UpdatedTweet = {
    id: string;
    content: string;
    media: {
        type: "image" | "video";
        url: string;
    } | null;
    updatedAt: string;
};

type UserTweetContainerProps = {
    userId: string;
};

function TweetSkeleton() {
    return (
        <div className="w-full animate-pulse rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-muted" />

                <div className="flex-1 space-y-2">
                    <div className="h-3 w-28 rounded bg-muted" />
                    <div className="h-2.5 w-20 rounded bg-muted" />
                </div>
            </div>

            <div className="mt-5 space-y-2">
                <div className="h-3 w-full rounded bg-muted" />
                <div className="h-3 w-4/5 rounded bg-muted" />
                <div className="h-3 w-2/3 rounded bg-muted" />
            </div>

            <div className="mt-5 flex gap-8">
                <div className="h-8 w-8 rounded bg-muted" />
                <div className="h-8 w-8 rounded bg-muted" />
                <div className="ml-auto h-8 w-8 rounded bg-muted" />
            </div>
        </div>
    );
}

export default function UserTweetContainer({
    userId,
}: UserTweetContainerProps) {
    const { data: session, status } = useSession();

    const [tweets, setTweets] = useState<TweetResult[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(false);

    const [initialLoading, setInitialLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);

    const [initialError, setInitialError] = useState("");
    const [paginationError, setPaginationError] = useState("");

    const [editingTweet, setEditingTweet] =
        useState<TweetResult | null>(null);

    const [selectedTweet, setSelectedTweet] =
        useState<TweetResult | null>(null);

    const [deleting, setDeleting] = useState(false);

    const observerRef = useRef<HTMLDivElement | null>(null);
    const loadingRef = useRef(false);
    const requestVersionRef = useRef(0);

    const isOwnProfile =
        status === "authenticated" &&
        session?.user?.id === userId;

    // Fetch initial tweets
    const fetchInitialTweets = useCallback(async () => {
        const requestId = ++requestVersionRef.current;

        loadingRef.current = true;

        setInitialLoading(true);
        setInitialError("");
        setPaginationError("");
        setTweets([]);
        setNextCursor(null);
        setHasMore(false);

        try {
            const response = await axios.get<UserTweetsResponse>(
                `/api/tweet/u/${userId}`,
                {
                    params: {
                        limit: TWEETS_LIMIT,
                    },
                }
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to fetch tweets."
                );
            }

            if (requestId !== requestVersionRef.current) return;

            const {
                tweets: newTweets,
                nextCursor: newNextCursor,
                hasMore: moreAvailable,
            } = response.data.data;

            setTweets(newTweets);
            setNextCursor(newNextCursor);
            setHasMore(moreAvailable);
        } catch (error) {
            if (requestId !== requestVersionRef.current) return;

            setInitialError(
                axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Failed to fetch tweets."
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong."
            );
        } finally {
            if (requestId === requestVersionRef.current) {
                loadingRef.current = false;
                setInitialLoading(false);
            }
        }
    }, [userId]);

    useEffect(() => {
        fetchInitialTweets();

        return () => {
            requestVersionRef.current += 1;
            loadingRef.current = false;
        };
    }, [fetchInitialTweets]);

    // Fetch next page
    const fetchMoreTweets = useCallback(async () => {
        if (!hasMore || !nextCursor || loadingRef.current) return;

        const requestId = requestVersionRef.current;

        loadingRef.current = true;
        setLoadingMore(true);
        setPaginationError("");

        try {
            const response = await axios.get<UserTweetsResponse>(
                `/api/tweet/u/${userId}`,
                {
                    params: {
                        limit: TWEETS_LIMIT,
                        cursor: nextCursor,
                    },
                }
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to load more tweets."
                );
            }

            if (requestId !== requestVersionRef.current) return;

            const {
                tweets: newTweets,
                nextCursor: newNextCursor,
                hasMore: moreAvailable,
            } = response.data.data;

            setTweets((previousTweets) => {
                const existingIds = new Set(
                    previousTweets.map((tweet) => tweet.id)
                );

                return [
                    ...previousTweets,
                    ...newTweets.filter(
                        (tweet) => !existingIds.has(tweet.id)
                    ),
                ];
            });

            setNextCursor(newNextCursor);
            setHasMore(moreAvailable);
        } catch (error) {
            if (requestId !== requestVersionRef.current) return;

            setPaginationError(
                axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Unable to load more tweets."
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong."
            );
        } finally {
            if (requestId === requestVersionRef.current) {
                loadingRef.current = false;
                setLoadingMore(false);
            }
        }
    }, [hasMore, nextCursor, userId]);

    // Infinite scrolling
    useEffect(() => {
        const target = observerRef.current;

        if (
            !target ||
            !hasMore ||
            !nextCursor ||
            initialLoading ||
            loadingMore ||
            paginationError
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    fetchMoreTweets();
                }
            },
            {
                rootMargin: "300px",
            }
        );

        observer.observe(target);

        return () => observer.disconnect();
    }, [
        fetchMoreTweets,
        hasMore,
        nextCursor,
        initialLoading,
        loadingMore,
        paginationError,
    ]);

    // Delete tweet
    const handleDeleteTweet = async () => {
        if (!selectedTweet || deleting) return;

        setDeleting(true);

        try {
            const response = await axios.delete(
                `/api/tweet/delete/${selectedTweet.id}`
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to delete tweet."
                );
            }

            setTweets((previousTweets) =>
                previousTweets.filter(
                    (tweet) => tweet.id !== selectedTweet.id
                )
            );

            toast.add({
                title: "Tweet deleted",
                description: "Your tweet was deleted successfully.",
                type: "success",
            });

            setSelectedTweet(null);
        } catch (error) {
            toast.add({
                title: "Delete failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Something went wrong."
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong.",
                type: "error",
            });
        } finally {
            setDeleting(false);
        }
    };

    // Update tweet in the feed
    const handleTweetUpdated = (updatedTweet: UpdatedTweet) => {
        setTweets((previousTweets) =>
            previousTweets.map((tweet) =>
                tweet.id === updatedTweet.id
                    ? {
                        ...tweet,
                        content: updatedTweet.content,
                        media: updatedTweet.media,
                    }
                    : tweet
            )
        );
    };

    // Initial loading
    if (initialLoading) {
        return (
            <div className="mx-auto w-full max-w-3xl space-y-5 px-3 py-6 sm:px-5">
                {Array.from({ length: 3 }).map((_, index) => (
                    <TweetSkeleton key={index} />
                ))}
            </div>
        );
    }

    // Initial fetch error
    if (initialError) {
        return (
            <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-4 text-center">
                <p className="text-sm text-muted-foreground">
                    {initialError}
                </p>

                <Button onClick={fetchInitialTweets}>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Try Again
                </Button>
            </div>
        );
    }

    return (
        <div className="w-full min-w-0 space-y-5 px-3 pb-6 sm:px-4">
            {/* Tweets */}
            {tweets.length === 0 ? (
                <div className="rounded-xl border border-border bg-card px-4 py-12 text-center">
                    <MessageCircle className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />

                    <h2 className="text-lg font-semibold text-foreground">
                        {isOwnProfile
                            ? "You haven't shared any tweets yet."
                            : "No tweets yet."}
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground">
                        {isOwnProfile
                            ? "Share your thoughts with the community!"
                            : "This user hasn't shared any tweets yet."}
                    </p>
                </div>
            ) : (
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
                    {tweets.map((tweet) => (
                        <TweetCard
                            key={tweet.id}
                            tweet={tweet}
                            onDelete={setSelectedTweet}
                            onEdit={setEditingTweet}
                        />
                    ))}
                </div>
            )}

            {/* Pagination error */}
            {paginationError && (
                <div className="flex flex-col items-center gap-3 py-4">
                    <p className="text-sm text-destructive">
                        {paginationError}
                    </p>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchMoreTweets}
                        disabled={loadingMore}
                    >
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Try Again
                    </Button>
                </div>
            )}

            {/* Loading more */}
            {loadingMore && (
                <div className="flex justify-center py-5">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            )}

            {/* Infinite scroll observer */}
            {hasMore && !paginationError && (
                <div
                    ref={observerRef}
                    className="h-8 w-full"
                    aria-hidden="true"
                />
            )}

            {/* End of tweets */}
            {!hasMore && tweets.length > 0 && (
                <p className="py-5 text-center text-sm text-muted-foreground">
                    You've reached the end!
                </p>
            )}

            {/* Delete confirmation */}
            <AlertDialog
                open={!!selectedTweet}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setSelectedTweet(null);
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete this tweet?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            This action cannot be undone. Are you sure you
                            want to permanently delete this tweet?
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>
                            Cancel
                        </AlertDialogCancel>

                        <AlertDialogAction
                            disabled={deleting}
                            onClick={(event) => {
                                event.preventDefault();
                                handleDeleteTweet();
                            }}
                            className="bg-red-600 text-white hover:bg-red-700"
                        >
                            {deleting ? "Deleting..." : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Update dialog */}
            <TweetUpdateDialog
                open={!!editingTweet}
                tweet={editingTweet}
                onClose={() => setEditingTweet(null)}
                onUpdated={handleTweetUpdated}
            />
        </div>
    );
}