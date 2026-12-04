"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import axios from "axios";
import { Loader2, RefreshCw } from "lucide-react";

import TweetCard, { type TweetResult } from "@/components/Tweet/TweetCard";
import TweetUpdateDialog from "@/components/Tweet/TweetUpdateDialog";
import type { UpdatedTweet } from "@/components/Tweet/TweetUpdateDialog";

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

type UserTweetContainerProps = {
    userId: string;

    tweets: TweetResult[];
    setTweets: Dispatch<SetStateAction<TweetResult[]>>;

    hasMore: boolean;
    setHasMore: Dispatch<SetStateAction<boolean>>;

    nextCursor: string | null;
    setNextCursor: Dispatch<SetStateAction<string | null>>;

    isFetched: boolean;
    setIsFetched: Dispatch<SetStateAction<boolean>>;
};

export default function UserTweetContainer({
    userId,
    tweets,
    setTweets,
    hasMore,
    setHasMore,
    nextCursor,
    setNextCursor,
    isFetched,
    setIsFetched,
}: UserTweetContainerProps) {
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");

    const [selectedTweet, setSelectedTweet] = useState<TweetResult | null>(null);
    const [editingTweet, setEditingTweet] = useState<TweetResult | null>(null);
    const [deleting, setDeleting] = useState(false);

    const observerRef = useRef<HTMLDivElement | null>(null);
    const loadingRef = useRef(false);
    const requestVersionRef = useRef(0);

    // Fetch user tweets
    const fetchTweets = useCallback(
        async (cursor: string | null = null) => {
            if (loadingRef.current) return;

            loadingRef.current = true;
            setError("");

            if (cursor) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }

            const requestVersion = requestVersionRef.current;

            try {
                const response = await axios.get<UserTweetsResponse>(
                    `/api/tweet/u/${userId}`,
                    {
                        params: {
                            limit: TWEETS_LIMIT,
                            ...(cursor ? { cursor } : {}),
                        },
                    }
                );

                // Ignore responses from outdated requests.
                if (requestVersion !== requestVersionRef.current) return;

                const { tweets: newTweets, nextCursor, hasMore } =
                    response.data.data;

                // Replace tweets for the first page.
                // Prevent duplicates when loading subsequent pages.
                setTweets((previous) => {
                    if (!cursor) return newTweets;

                    const existingIds = new Set(
                        previous.map((tweet) => tweet.id)
                    );

                    const uniqueTweets = newTweets.filter(
                        (tweet) => !existingIds.has(tweet.id)
                    );

                    return [...previous, ...uniqueTweets];
                });

                setNextCursor(nextCursor);
                setHasMore(hasMore);
                setIsFetched(true);
            } catch (err) {
                if (requestVersion !== requestVersionRef.current) return;

                const message = axios.isAxiosError(err)
                    ? err.response?.data?.message
                    : null;

                setError(message || "Unable to fetch user tweets.");
            } finally {
                if (requestVersion === requestVersionRef.current) {
                    loadingRef.current = false;
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [
            userId,
            setTweets,
            setNextCursor,
            setHasMore,
            setIsFetched,
        ]
    );

    // Invalidate requests when switching to another user's profile.
    useEffect(() => {
        requestVersionRef.current += 1;
        loadingRef.current = false;

        setLoading(false);
        setLoadingMore(false);
        setError("");

        return () => {
            requestVersionRef.current += 1;
            loadingRef.current = false;
        };
    }, [userId]);

    // Initial fetch
    useEffect(() => {
        if (!isFetched) {
            fetchTweets();
        }
    }, [isFetched, fetchTweets]);

    // Infinite scrolling
    useEffect(() => {
        const target = observerRef.current;

        if (!target || !hasMore || !isFetched || loading) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (
                    entries[0].isIntersecting &&
                    !loadingRef.current &&
                    nextCursor
                ) {
                    fetchTweets(nextCursor);
                }
            },
            {
                root: null,
                rootMargin: "300px",
                threshold: 0,
            }
        );

        observer.observe(target);

        return () => observer.disconnect();
    }, [hasMore, isFetched, loading, nextCursor, fetchTweets]);

    // Synchronize follow status across tweets by the same author.
    const handleFollowChange = useCallback(
        (userId: string, isFollowing: boolean) => {
            setTweets((previous) =>
                previous.map((tweet) =>
                    tweet.author?.id === userId
                        ? { ...tweet, isFollowing }
                        : tweet
                )
            );
        },
        [setTweets]
    );



    // Delete tweet
    const handleDeleteTweet = async () => {
        if (!selectedTweet || deleting) return;

        setDeleting(true);

        try {
            const response = await axios.delete(
                `/api/tweet/delete/${selectedTweet.id}`
            );

            if (response.data.success) {
                setTweets((previous) =>
                    previous.filter(
                        (tweet) => tweet.id !== selectedTweet.id
                    )
                );

                toast.add({
                    title: "Tweet deleted",
                    description: "Your tweet has been deleted successfully.",
                    type: "success",
                });

                setSelectedTweet(null);
            }
        } catch (err) {
            const message = axios.isAxiosError(err)
                ? err.response?.data?.message
                : null;

            toast.add({
                title: "Unable to delete tweet",
                description:
                    message || "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            setDeleting(false);
        }
    };

    // Update tweet in parent state
    const handleTweetUpdated = (updatedTweet: UpdatedTweet) => {
        setTweets((previous) =>
            previous.map((tweet) =>
                tweet.id === updatedTweet.id
                    ? {
                        ...tweet,
                        content: updatedTweet.content,
                        media: updatedTweet.media,
                    }
                    : tweet
            )
        );

        setEditingTweet(null);

        toast.add({
            title: "Tweet updated",
            description: "Your tweet has been updated successfully.",
            type: "success",
        });
    };

    // Initial loading
    if (loading && tweets.length === 0) {
        return (
            <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-4">
                {Array.from({ length: 3 }).map((_, index) => (
                    <div
                        key={index}
                        className="animate-pulse rounded-xl border p-4"
                    >
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-full bg-muted" />
                            <div className="flex-1 space-y-2">
                                <div className="h-3 w-32 rounded bg-muted" />
                                <div className="h-3 w-20 rounded bg-muted" />
                            </div>
                        </div>

                        <div className="mt-5 space-y-2">
                            <div className="h-3 w-full rounded bg-muted" />
                            <div className="h-3 w-4/5 rounded bg-muted" />
                        </div>

                        <div className="mt-4 h-48 w-full rounded-lg bg-muted sm:h-64" />
                    </div>
                ))}
            </div>
        );
    }

    // Initial fetch error
    if (error && tweets.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
                <p className="text-sm text-muted-foreground">{error}</p>

                <Button
                    variant="outline"
                    onClick={() => fetchTweets()}
                    disabled={loading}
                >
                    <RefreshCw className="mr-2 size-4" />
                    Try again
                </Button>
            </div>
        );
    }

    // Empty user tweets
    if (isFetched && tweets.length === 0) {
        return (
            <div className="px-4 py-16 text-center">
                <p className="text-base font-medium">No tweets found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    This user hasn&apos;t posted any tweets yet.
                </p>
            </div>
        );
    }

    return (
        <>
            <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-4 sm:py-5">
                {tweets.map((tweet) => (
                    <TweetCard
                        key={tweet.id}
                        tweet={tweet}
                        onEdit={setEditingTweet}
                        onDelete={setSelectedTweet}
                        onFollowChange={handleFollowChange}
                    />
                ))}

                {/* Pagination sentinel */}
                {hasMore && (
                    <div
                        ref={observerRef}
                        className="flex min-h-16 items-center justify-center"
                    >
                        {loadingMore && (
                            <Loader2 className="size-5 animate-spin text-muted-foreground" />
                        )}
                    </div>
                )}

                {/* Pagination error */}
                {error && tweets.length > 0 && (
                    <div className="flex flex-col items-center gap-2 py-4">
                        <p className="text-sm text-muted-foreground">
                            {error}
                        </p>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => fetchTweets(nextCursor)}
                            disabled={loadingMore}
                        >
                            Try again
                        </Button>
                    </div>
                )}

                {!hasMore && tweets.length > 0 && (
                    <p className="py-5 text-center text-xs text-muted-foreground">
                        You&apos;ve reached the end.
                    </p>
                )}
            </div>

            {/* Edit dialog */}
            <TweetUpdateDialog
                open={!!editingTweet}
                tweet={editingTweet}
                onClose={() => setEditingTweet(null)}
                onUpdated={handleTweetUpdated}
            />

            {/* Delete confirmation */}
            <AlertDialog
                open={!!selectedTweet}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setSelectedTweet(null);
                    }
                }}
            >
                <AlertDialogContent className="border border-neutral-300 bg-white opacity-100 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-destructive text-center">
                            Delete this tweet?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            This action cannot be undone. The tweet will be
                            permanently deleted.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel className="bg-gray-200 text-gray-800 hover:bg-gray-300 cursor-pointer" disabled={deleting}>
                            Cancel
                        </AlertDialogCancel>

                        <AlertDialogAction
                            onClick={handleDeleteTweet}
                            disabled={deleting}
                            className="bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                        >
                            {deleting ? "Deleting..." : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}