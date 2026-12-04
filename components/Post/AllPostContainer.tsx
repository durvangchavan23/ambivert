"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Loader2, RefreshCw } from "lucide-react";


import { Button } from "@/components/ui/button";
import PostCard, { PostResult } from "./PostCard";
import PostUpdateDialog from "./PostUpdateDialog";

const POSTS_LIMIT = 10;

type PostsResponse = {
    success: boolean;
    posts: PostResult[];
    hasMore: boolean;
    nextCursor: string | null;
};

type UpdatedPost = {
    id: string;
    caption: string;
    assets: {
        images: string[];
        video: string | null;
        thumbnail: string | null;
    };
    updatedAt: string;
};

function PostSkeleton() {
    return (
        <div className="w-full animate-pulse rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-neutral-200 dark:bg-neutral-800" />

                <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 rounded bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-3 w-20 rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>
            </div>

            <div className="mt-5 space-y-2">
                <div className="h-3 w-full rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="h-3 w-3/4 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>

            <div className="mt-4 h-80 w-full rounded-lg bg-neutral-200 dark:bg-neutral-800" />

            <div className="mt-4 flex gap-6">
                <div className="h-5 w-12 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="h-5 w-12 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>
        </div>
    );
}

export default function AllPostContainer() {
    const [posts, setPosts] = useState<PostResult[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);

    const [hasMore, setHasMore] = useState(true);
    const [initialLoading, setInitialLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);

    const [initialError, setInitialError] = useState(false);
    const [paginationError, setPaginationError] = useState(false);

    const [editingPost, setEditingPost] = useState<PostResult | null>(null);

    const observerRef = useRef<HTMLDivElement | null>(null);
    const requestLockRef = useRef(false);

    // Synchronize follow status across all posts by the same author.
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
        []
    );

    const handlePostUpdated = useCallback((updatedPost: UpdatedPost) => {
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
    }, []);

    // Fetch posts
    const fetchPosts = useCallback(async (cursor?: string) => {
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
            const response = await axios.get<PostsResponse>("/api/post", {
                params: {
                    limit: POSTS_LIMIT,
                    ...(cursor && { cursor }),
                },
            });

            const data = response.data;

            if (!data.success) {
                throw new Error("Unable to fetch posts.");
            }

            setPosts((previous) => {
                if (!cursor) return data.posts;

                // Prevent duplicate posts.
                const existingIds = new Set(previous.map((post) => post.id));

                const newPosts = data.posts.filter(
                    (post) => !existingIds.has(post.id)
                );

                return [...previous, ...newPosts];
            });

            setNextCursor(data.nextCursor);
            setHasMore(data.hasMore);
        } catch (error) {
            console.error("Error fetching posts:", error);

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
    }, []);

    // Initial fetch
    useEffect(() => {
        fetchPosts();
    }, [fetchPosts]);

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

        if (!target || !hasMore || initialLoading || paginationError) {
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
    }, [hasMore, initialLoading, paginationError, loadMorePosts]);

    // Remove deleted post
    const handlePostDeleted = useCallback((postId: string) => {
        setPosts((previous) =>
            previous.filter((post) => post.id !== postId)
        );
    }, []);

    // Initial loading
    if (initialLoading) {
        return (
            <div className="mx-auto flex w-full max-w-[700px] flex-col gap-5 px-3 sm:px-4">
                {Array.from({ length: 3 }).map((_, index) => (
                    <PostSkeleton key={index} />
                ))}
            </div>
        );
    }

    // Initial fetch error
    if (initialError) {
        return (
            <div className="flex w-full flex-col items-center justify-center gap-3 px-4 py-16 text-center">
                <p className="text-sm text-muted-foreground">
                    Something went wrong while loading posts.
                </p>

                <Button onClick={() => fetchPosts()}>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Try again
                </Button>
            </div>
        );
    }

    // Empty state
    if (posts.length === 0) {
        return (
            <div className="flex w-full items-center justify-center px-4 py-20">
                <p className="text-center text-muted-foreground">
                    No posts yet.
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
                        <Loader2 className="h-7 w-7 animate-spin text-black dark:text-white font-bold" />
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
                            if (nextCursor) fetchPosts(nextCursor);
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
            <PostUpdateDialog
                open={editingPost !== null}
                post={editingPost}
                onClose={() => setEditingPost(null)}
                onUpdated={handlePostUpdated}
            />
        </div>
    );
}