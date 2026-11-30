"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import { Loader2, RefreshCw, ImageIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import PostCard, { PostResult } from "./PostCard";
import PostUpdateDialog from "./PostUpdateDialog";

const POSTS_LIMIT = 10;

type UserPostsResponse = {
    success: boolean;
    message: string;
    data: {
        posts: PostResult[];
        hasMore: boolean;
        nextCursor: string | null;
    };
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

type UserPostContainerProps = {
    userId: string;
};

function PostSkeleton() {
    return (
        <div className="mx-auto w-full max-w-xl animate-pulse overflow-hidden rounded-xl border border-border bg-background">
            <div className="flex items-center gap-3 p-4">
                <div className="size-11 rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                    <div className="h-3 w-28 rounded bg-muted" />
                    <div className="h-2 w-20 rounded bg-muted" />
                </div>
            </div>

            <div className="aspect-[4/3] w-full bg-muted" />

            <div className="space-y-3 p-4">
                <div className="h-3 w-20 rounded bg-muted" />
                <div className="h-3 w-full rounded bg-muted" />
                <div className="h-3 w-2/3 rounded bg-muted" />
            </div>
        </div>
    );
}

export default function UserPostContainer({
    userId,
}: UserPostContainerProps) {
    const { data: session, status } = useSession();

    const [posts, setPosts] = useState<PostResult[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(false);

    const [initialLoading, setInitialLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);

    const [initialError, setInitialError] = useState("");
    const [paginationError, setPaginationError] = useState("");

    const [editingPost, setEditingPost] = useState<PostResult | null>(null);

    const observerRef = useRef<HTMLDivElement>(null);
    const loadingRef = useRef(false);
    const requestVersionRef = useRef(0);

    const isOwnProfile =
        status === "authenticated" &&
        session?.user?.id === userId;

    // Fetch the first page.
    const fetchInitialPosts = useCallback(async () => {
        const requestId = ++requestVersionRef.current;

        loadingRef.current = true;

        setPosts([]);
        setNextCursor(null);
        setHasMore(false);
        setInitialError("");
        setPaginationError("");
        setInitialLoading(true);

        try {
            const response = await axios.get<UserPostsResponse>(
                `/api/post/u/${userId}`,
                {
                    params: { limit: POSTS_LIMIT },
                }
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to fetch posts."
                );
            }

            if (requestId !== requestVersionRef.current) return;

            const { posts, hasMore, nextCursor } = response.data.data;

            setPosts(posts);
            setHasMore(hasMore);
            setNextCursor(nextCursor);
        } catch (error) {
            if (requestId !== requestVersionRef.current) return;

            setInitialError(
                axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Unable to load posts. Please try again."
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong. Please try again."
            );
        } finally {
            if (requestId === requestVersionRef.current) {
                setInitialLoading(false);
                loadingRef.current = false;
            }
        }
    }, [userId]);

    useEffect(() => {
        void fetchInitialPosts();

        return () => {
            requestVersionRef.current++;
            loadingRef.current = false;
        };
    }, [fetchInitialPosts]);

    // Fetch the next page.
    const fetchMorePosts = useCallback(async () => {
        if (!hasMore || !nextCursor || loadingRef.current) return;

        const requestId = requestVersionRef.current;

        loadingRef.current = true;
        setLoadingMore(true);
        setPaginationError("");

        try {
            const response = await axios.get<UserPostsResponse>(
                `/api/post/u/${userId}`,
                {
                    params: {
                        limit: POSTS_LIMIT,
                        cursor: nextCursor,
                    },
                }
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to load more posts."
                );
            }

            if (requestId !== requestVersionRef.current) return;

            const {
                posts: newPosts,
                hasMore: moreAvailable,
                nextCursor: newNextCursor,
            } = response.data.data;

            setPosts((previousPosts) => {
                const existingIds = new Set(
                    previousPosts.map((post) => post.id)
                );

                return [
                    ...previousPosts,
                    ...newPosts.filter((post) => !existingIds.has(post.id)),
                ];
            });

            setHasMore(moreAvailable);
            setNextCursor(newNextCursor);
        } catch (error) {
            if (requestId !== requestVersionRef.current) return;

            setPaginationError(
                axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Unable to load more posts."
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong."
            );
        } finally {
            if (requestId === requestVersionRef.current) {
                setLoadingMore(false);
                loadingRef.current = false;
            }
        }
    }, [hasMore, nextCursor, userId]);

    // Infinite scrolling.
    useEffect(() => {
        const target = observerRef.current;

        if (
            !target ||
            !hasMore ||
            initialLoading ||
            loadingMore ||
            paginationError
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) {
                    void fetchMorePosts();
                }
            },
            {
                rootMargin: "300px",
            }
        );

        observer.observe(target);

        return () => observer.disconnect();
    }, [
        hasMore,
        initialLoading,
        loadingMore,
        paginationError,
        fetchMorePosts,
    ]);

    // Remove a deleted post from the list.
    const handlePostDeleted = (postId: string) => {
        setPosts((previousPosts) =>
            previousPosts.filter((post) => post.id !== postId)
        );
    };

    // Update the edited post without refetching the page.
    const handlePostUpdated = (updatedPost: UpdatedPost) => {
        setPosts((previousPosts) =>
            previousPosts.map((post) =>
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
    };

    // Initial loading.
    if (initialLoading) {
        return (
            <div className="w-full space-y-5 px-3 sm:px-4">
                {Array.from({ length: 3 }).map((_, index) => (
                    <PostSkeleton key={index} />
                ))}
            </div>
        );
    }

    // Initial error.
    if (initialError) {
        return (
            <div className="flex w-full flex-col items-center justify-center gap-3 px-4 py-12 text-center">
                <p className="text-sm text-muted-foreground">
                    {initialError}
                </p>

                <Button onClick={() => void fetchInitialPosts()}>
                    <RefreshCw className="mr-2 size-4" />
                    Try again
                </Button>
            </div>
        );
    }

    // Empty state.
    if (posts.length === 0) {
        return (
            <div className="mx-auto flex w-full max-w-xl flex-col items-center justify-center rounded-xl border border-dashed border-border px-5 py-14 text-center sm:py-16">
                <div className="mb-4 rounded-full bg-muted p-4">
                    <ImageIcon className="size-8 text-muted-foreground" />
                </div>

                <h3 className="text-lg font-semibold">
                    {isOwnProfile
                        ? "You haven't shared any posts yet."
                        : "No posts yet."}
                </h3>

                <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                    {isOwnProfile
                        ? "Share your first post and let others see what you're up to."
                        : "This user hasn't shared any posts yet."}
                </p>
            </div>
        );
    }

    return (
        <div className="w-full min-w-0 space-y-5 px-3 pb-6 sm:px-4">
            {posts.map((post) => (
                <PostCard
                    key={post.id}
                    post={post}
                    onDeleted={handlePostDeleted}
                    onEdit={setEditingPost}
                />
            ))}

            {/* Pagination error */}
            {paginationError && (
                <div className="flex flex-col items-center gap-3 py-5 text-center">
                    <p className="text-sm text-muted-foreground">
                        {paginationError}
                    </p>

                    <Button
                        variant="outline"
                        onClick={() => void fetchMorePosts()}
                        disabled={loadingMore}
                    >
                        <RefreshCw className="mr-2 size-4" />
                        Retry loading posts
                    </Button>
                </div>
            )}

            {/* Loading more posts */}
            {loadingMore && (
                <div className="flex justify-center py-5">
                    <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
            )}

            {/* Infinite scroll observer */}
            {hasMore && !paginationError && (
                <div ref={observerRef} className="h-4 w-full" />
            )}

            {!hasMore && posts.length > 0 && (
                <p className="py-5 text-center text-sm text-muted-foreground">
                    You've reached the end.
                </p>
            )}

            {/* Edit dialog */}
            <PostUpdateDialog
                open={editingPost !== null}
                post={editingPost}
                onClose={() => setEditingPost(null)}
                onUpdated={handlePostUpdated}
            />
        </div>
    );
}