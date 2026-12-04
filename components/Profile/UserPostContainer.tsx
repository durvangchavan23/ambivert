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

type UserPostsResponse = {
    success: boolean;
    message: string;
    data: {
        posts: PostResult[];
        nextCursor: string | null;
        hasMore: boolean;
    };
};

type UserPostContainerProps = {
    userId: string;

    posts: PostResult[];
    setPosts: Dispatch<SetStateAction<PostResult[]>>;

    hasMore: boolean;
    setHasMore: Dispatch<SetStateAction<boolean>>;

    nextCursor: string | null;
    setNextCursor: Dispatch<SetStateAction<string | null>>;
};


export default function UserPostContainer({
    userId,
    posts,
    setPosts,
    hasMore,
    setHasMore,
    nextCursor,
    setNextCursor,
}: UserPostContainerProps) {
    const [loadingMore, setLoadingMore] = useState(false);
    const [paginationError, setPaginationError] = useState(false);

    const [editingPost, setEditingPost] = useState<PostResult | null>(null);

    const observerRef = useRef<HTMLDivElement | null>(null);
    const requestLockRef = useRef(false);
    const requestVersionRef = useRef(0);

    // Fetch next page of user posts
    const fetchPosts = useCallback(
        async (cursor: string) => {
            if (requestLockRef.current) return;

            requestLockRef.current = true;
            setLoadingMore(true);
            setPaginationError(false);

            const requestVersion = requestVersionRef.current;

            try {
                const response = await axios.get<UserPostsResponse>(
                    `/api/post/u/${userId}`,
                    {
                        params: {
                            limit: POSTS_LIMIT,
                            cursor,
                        },
                    }
                );

                // Ignore responses from outdated requests.
                if (requestVersion !== requestVersionRef.current) return;

                const data = response.data;

                if (!data.success) {
                    throw new Error(
                        data.message || "Unable to fetch user posts."
                    );
                }

                const {
                    posts: newPosts,
                    nextCursor: newNextCursor,
                    hasMore: newHasMore,
                } = data.data;

                setPosts((previous) => {
                    // Prevent duplicate posts.
                    const existingIds = new Set(
                        previous.map((post) => post.id)
                    );

                    const uniquePosts = newPosts.filter(
                        (post) => !existingIds.has(post.id)
                    );

                    return [...previous, ...uniquePosts];
                });

                setNextCursor(newNextCursor);
                setHasMore(newHasMore);
            } catch (error) {
                if (requestVersion !== requestVersionRef.current) return;

                console.error("Error fetching user posts:", error);
                setPaginationError(true);
            } finally {
                if (requestVersion === requestVersionRef.current) {
                    requestLockRef.current = false;
                    setLoadingMore(false);
                }
            }
        },
        [userId, setPosts, setNextCursor, setHasMore]
    );

    // Load next page
    const loadMorePosts = useCallback(() => {
        if (
            !hasMore ||
            !nextCursor ||
            loadingMore ||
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
        paginationError,
        fetchPosts,
    ]);

    // Infinite scrolling
    useEffect(() => {
        const target = observerRef.current;

        if (
            !target ||
            !hasMore ||
            loadingMore ||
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
        loadingMore,
        paginationError,
        loadMorePosts,
    ]);

    // Invalidate requests when switching to another user's profile.
    useEffect(() => {
        requestVersionRef.current += 1;
        requestLockRef.current = false;

        setLoadingMore(false);
        setPaginationError(false);

        return () => {
            requestVersionRef.current += 1;
            requestLockRef.current = false;
        };
    }, [userId]);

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

    // Empty user posts
    if (posts.length === 0) {
        return (
            <div className="flex w-full items-center justify-center px-4 py-20">
                <p className="text-center text-muted-foreground">
                    This user hasn&apos;t posted anything yet.
                </p>
            </div>
        );
    }

    return (
        <div className="mx-auto flex w-full max-w-175 flex-col gap-5 px-3 sm:px-4">
            {posts.map((post) => (
                <PostCard
                    key={post.id}
                    post={post}
                    onDeleted={handlePostDeleted}
                    onEdit={setEditingPost}
                    onFollowChange={handleFollowChange}
                />
            ))}

            {/* Pagination trigger */}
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
                        Couldn&apos;t load more posts.
                    </p>

                    <Button
                        variant="outline"
                        onClick={() => {
                            if (nextCursor) {
                                fetchPosts(nextCursor);
                            }
                        }}
                        disabled={loadingMore}
                    >
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Try again
                    </Button>
                </div>
            )}

            {/* End of posts */}
            {!hasMore && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                    You&apos;ve reached the end.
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