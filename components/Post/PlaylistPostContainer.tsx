"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import axios from "axios";
import { Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

import PostCard, { type PostResult } from "@/components/Post/PostCard";
import PostUpdateDialog, {
    type UpdatedPost,
} from "@/components/Post/PostUpdateDialog";

const POSTS_LIMIT = 10;

type PlaylistPostsResponse = {
    success: boolean;
    message: string;
    data: {
        type: "post";
        items: PostResult[];
        nextCursor: string | null;
        hasMore: boolean;
    };
};

type PlaylistPostContainerProps = {
    playlistId: string;

    posts: PostResult[];
    setPosts: Dispatch<SetStateAction<PostResult[]>>;

    hasMore: boolean;
    setHasMore: Dispatch<SetStateAction<boolean>>;

    nextCursor: string | null;
    setNextCursor: Dispatch<SetStateAction<string | null>>;

    isFetched: boolean;
    setIsFetched: Dispatch<SetStateAction<boolean>>;
};

function PostSkeleton() {
    return (
        <div className="w-full animate-pulse rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-muted" />

                <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 rounded bg-muted" />
                    <div className="h-3 w-20 rounded bg-muted" />
                </div>
            </div>

            <div className="mt-5 space-y-2">
                <div className="h-3 w-full rounded bg-muted" />
                <div className="h-3 w-3/4 rounded bg-muted" />
            </div>

            <div className="mt-4 h-64 w-full rounded-lg bg-muted sm:h-80" />

            <div className="mt-4 flex gap-6">
                <div className="h-5 w-12 rounded bg-muted" />
                <div className="h-5 w-12 rounded bg-muted" />
            </div>
        </div>
    );
}

export default function PlaylistPostContainer({
    playlistId,
    posts,
    setPosts,
    hasMore,
    setHasMore,
    nextCursor,
    setNextCursor,
    isFetched,
    setIsFetched,
}: PlaylistPostContainerProps) {
    const [initialLoading, setInitialLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);

    const [initialError, setInitialError] = useState(false);
    const [paginationError, setPaginationError] = useState(false);

    const [editingPost, setEditingPost] = useState<PostResult | null>(null);

    const observerRef = useRef<HTMLDivElement | null>(null);
    const requestLockRef = useRef(false);

    // Fetch playlist posts
    const fetchPosts = useCallback(
        async (cursor?: string) => {
            if (requestLockRef.current) return;

            requestLockRef.current = true;

            if (cursor) {
                setLoadingMore(true);
                setPaginationError(false);
            } else {
                setInitialLoading(true);
                setInitialError(false);
            }

            try {
                const response =
                    await axios.get<PlaylistPostsResponse>(
                        `/api/playlist/items/${playlistId}`,
                        {
                            params: {
                                type: "post",
                                limit: POSTS_LIMIT,
                                ...(cursor && { cursor }),
                            },
                        }
                    );

                const data = response.data;

                if (!data.success) {
                    throw new Error(
                        data.message || "Unable to fetch playlist posts."
                    );
                }

                const { items, nextCursor, hasMore } = data.data;

                setPosts((previous) => {
                    if (!cursor) return items;

                    // Prevent duplicate posts.
                    const existingIds = new Set(
                        previous.map((post) => post.id)
                    );

                    const newPosts = items.filter(
                        (post) => !existingIds.has(post.id)
                    );

                    return [...previous, ...newPosts];
                });

                setNextCursor(nextCursor);
                setHasMore(hasMore);
                setIsFetched(true);
            } catch (error) {
                console.error("Error fetching playlist posts:", error);

                if (cursor) {
                    setPaginationError(true);
                } else {
                    setInitialError(true);
                }
            } finally {
                requestLockRef.current = false;
                setInitialLoading(false);
                setLoadingMore(false);
            }
        },
        [
            playlistId,
            setPosts,
            setNextCursor,
            setHasMore,
            setIsFetched,
        ]
    );

    // Initial fetch
    useEffect(() => {
        if (!isFetched) {
            fetchPosts();
        }
    }, [isFetched, fetchPosts]);

    // Load next page
    const loadMorePosts = useCallback(() => {
        if (
            !hasMore ||
            !nextCursor ||
            loadingMore ||
            initialLoading ||
            paginationError ||
            requestLockRef.current
        ) {
            return;
        }

        fetchPosts(nextCursor);
    }, [
        hasMore,
        nextCursor,
        loadingMore,
        initialLoading,
        paginationError,
        fetchPosts,
    ]);

    // Infinite scrolling
    useEffect(() => {
        const target = observerRef.current;

        if (
            !target ||
            !hasMore ||
            initialLoading ||
            paginationError
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    loadMorePosts();
                }
            },
            {
                root: null,
                rootMargin: "300px 0px",
                threshold: 0,
            }
        );

        observer.observe(target);

        return () => observer.disconnect();
    }, [
        hasMore,
        initialLoading,
        paginationError,
        loadMorePosts,
    ]);

    // Synchronize follow status across posts by the same author.
    const handleFollowChange = useCallback(
        (userId: string, isFollowing: boolean) => {
            setPosts((previous) =>
                previous.map((post) =>
                    post.author?.id === userId
                        ? { ...post, isFollowing }
                        : post
                )
            );
        },
        [setPosts]
    );

    // Remove deleted post from parent state
    const handlePostDeleted = useCallback(
        (postId: string) => {
            setPosts((previous) =>
                previous.filter((post) => post.id !== postId)
            );
        },
        [setPosts]
    );

    // Update post in parent state
    const handlePostUpdated = useCallback(
        (updatedPost: UpdatedPost) => {
            setPosts((previous) =>
                previous.map((post) =>
                    post.id === updatedPost.id
                        ? {
                            ...post,
                            caption: updatedPost.caption,
                            assets: updatedPost.assets,
                        }
                        : post
                )
            );

            setEditingPost(null);
        },
        [setPosts]
    );

    // Initial loading
    if (initialLoading && posts.length === 0) {
        return (
            <div className="mx-auto flex w-full max-w-[700px] flex-col gap-5 px-3 sm:px-4">
                {Array.from({ length: 3 }).map((_, index) => (
                    <PostSkeleton key={index} />
                ))}
            </div>
        );
    }

    // Initial fetch error
    if (initialError && posts.length === 0) {
        return (
            <div className="flex w-full flex-col items-center justify-center gap-3 px-4 py-16 text-center">
                <p className="text-sm text-muted-foreground">
                    Something went wrong while loading playlist posts.
                </p>

                <Button onClick={() => fetchPosts()}>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Try again
                </Button>
            </div>
        );
    }

    // Empty playlist
    if (isFetched && posts.length === 0) {
        return (
            <div className="flex w-full items-center justify-center px-4 py-20">
                <p className="text-center text-muted-foreground">
                    No posts in this playlist yet.
                </p>
            </div>
        );
    }

    return (
        <div className="mx-auto flex w-full max-w-[700px] flex-col gap-5 px-3 sm:px-4">
            {posts.map((post) => (
                <PostCard
                    key={post.id}
                    post={post}
                    onDeleted={handlePostDeleted}
                    onEdit={setEditingPost}
                    onFollowChange={handleFollowChange}
                />
            ))}

            {/* Infinite scroll trigger */}
            {hasMore && (
                <div
                    ref={observerRef}
                    className="flex min-h-16 w-full items-center justify-center py-4"
                >
                    {loadingMore && (
                        <Loader2 className="h-6 w-6 animate-spin text-black dark:text-white" />
                    )}
                </div>
            )}

            {/* Pagination error */}
            {paginationError && (
                <div className="flex flex-col items-center gap-3 py-6">
                    <p className="text-sm text-muted-foreground">
                        Couldn't load more posts.
                    </p>

                    <Button
                        variant="outline"
                        onClick={() => {
                            if (nextCursor) {
                                fetchPosts(nextCursor);
                            }
                        }}
                    >
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Try again
                    </Button>
                </div>
            )}

            {/* End of posts */}
            {!hasMore && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                    You've reached the end.
                </p>
            )}

            {/* Update dialog */}
            <PostUpdateDialog
                open={editingPost !== null}
                post={editingPost}
                onClose={() => setEditingPost(null)}
                onUpdated={handlePostUpdated}
            />
        </div>
    );
}