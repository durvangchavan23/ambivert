"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import {
    Heart,
    MessageCircle,
    Bookmark,
    Trash2,
    Pencil,
    ChevronLeft,
    ChevronRight,
    Loader2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogCancel,
    AlertDialogAction,
} from "@/components/ui/alert-dialog";
import AllCommentsDialog from "../Comment/AllCommentsDialog";
import Link from "next/link";

const DEFAULT_AVATAR =
    "https://upload.wikimedia.org/wikipedia/commons/0/03/Twitter_default_profile_400x400.png";

export type PostResult = {
    id: string;
    caption: string;
    createdAt: string;
    assets: {
        images: string[];
        video: string | null;
        thumbnail: string | null;
    };
    author: {
        id: string;
        username: string;
        avatar: string | null;
    } | null;
    likesCount: number;
    commentsCount: number;
    isLiked: boolean;
    isFollowing: boolean;
    isSaved: boolean;
};

type PostCardProps = {
    post: PostResult;
    onDeleted: (postId: string) => void;
    onEdit?: (post: PostResult) => void;
    onFollowChange: (userId: string, isFollowing: boolean) => void;
};

function getRelativeTime(date: string) {
    const timestamp = new Date(date).getTime();

    if (Number.isNaN(timestamp)) return "";

    const seconds = Math.floor((Date.now() - timestamp) / 1000);

    if (seconds < 60) return "Just now";

    const intervals = [
        { seconds: 31536000, label: "year" },
        { seconds: 2592000, label: "month" },
        { seconds: 604800, label: "week" },
        { seconds: 86400, label: "day" },
        { seconds: 3600, label: "hour" },
        { seconds: 60, label: "minute" },
    ];

    for (const interval of intervals) {
        const count = Math.floor(seconds / interval.seconds);

        if (count >= 1) {
            return `${count} ${interval.label}${count > 1 ? "s" : ""} ago`;
        }
    }

    return "Just now";
}

export default function PostCard({
    post,
    onDeleted,
    onEdit,
    onFollowChange,
}: PostCardProps) {
    const { data: session, status } = useSession();

    const videoRef = useRef<HTMLVideoElement>(null);
    const touchStartRef = useRef<{ x: number; y: number } | null>(null);

    const [currentImage, setCurrentImage] = useState(0);

    const [liked, setLiked] = useState(post.isLiked);
    const [likesCount, setLikesCount] = useState(post.likesCount);

    const [saved, setSaved] = useState(post.isSaved);
    const [following, setFollowing] = useState(post.isFollowing);

    const [likeBusy, setLikeBusy] = useState(false);
    const [saveBusy, setSaveBusy] = useState(false);
    const [followBusy, setFollowBusy] = useState(false);
    const [deleteBusy, setDeleteBusy] = useState(false);

    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

    const [commentsCount, setCommentsCount] = useState(post.commentsCount);
    const [showComments, setShowComments] = useState(false);

    const isLoggedIn = status === "authenticated";
    const isOwner =
        isLoggedIn &&
        Boolean(post.author?.id) &&
        session?.user?.id === post.author?.id;

    // Keep local state synchronized when the post data changes.
    useEffect(() => {
        setLiked(post.isLiked);
        setLikesCount(post.likesCount);
        setFollowing(post.isFollowing);
        setCommentsCount(post.commentsCount);
    }, [
        post.id,
        post.isLiked,
        post.likesCount,
        post.isFollowing,
        post.commentsCount,
    ]);

    // Video autoplay only when almost completely visible.
    useEffect(() => {
        const video = videoRef.current;

        if (!video || !post.assets.video) return;

        video.muted = true;

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];

                if (entry.isIntersecting && entry.intersectionRatio >= 0.99) {
                    video.play().catch(() => {
                        // Browser may block autoplay.
                    });
                } else {
                    video.pause();
                }
            },
            {
                threshold: [0, 0.5, 0.99, 1],
            }
        );

        observer.observe(video);

        return () => {
            observer.disconnect();
            video.pause();
        };
    }, [post.assets.video]);

    const handleLike = async () => {
        if (!isLoggedIn || likeBusy) return;

        const previousLiked = liked;
        const previousCount = likesCount;

        setLiked(!previousLiked);
        setLikesCount((count) =>
            Math.max(0, count + (previousLiked ? -1 : 1))
        );

        setLikeBusy(true);

        try {
            const response = await axios.post(
                `/api/like/${post.id}?type=post`
            );

            setLiked(response.data.data.liked);
            setLikesCount(response.data.data.likesCount);
        } catch (error) {
            setLiked(previousLiked);
            setLikesCount(previousCount);

            toast.add({
                title: "Unable to update like",
                description:
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Something went wrong. Please try again."
                        : "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            setLikeBusy(false);
        }
    };

    const handleSave = async () => {
        if (status !== "authenticated" || saveBusy) return;

        const previousSaved = saved;

        setSaved(!previousSaved);
        setSaveBusy(true);

        try {
            const response = await axios.post(
                `/api/playlist/toggle/${post.id}?type=post`
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to update bookmark."
                );
            }

            const isSaved = response.data.data.isSaved;

            setSaved(isSaved);

            toast.add({
                title: isSaved ? "Post saved" : "Post unsaved",
                description: isSaved
                    ? "Post added to your Saved playlist."
                    : "Post removed from your Saved playlist.",
                type: "success",
            });
        } catch (error) {
            setSaved(previousSaved);

            toast.add({
                title: "Unable to update bookmark",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Something went wrong. Please try again."
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            setSaveBusy(false);
        }
    };

    const handleFollow = async () => {
        if (!isLoggedIn || !post.author || followBusy) return;

        const previousFollowing = following;
        const optimisticFollowing = !previousFollowing;

        // Immediately update this card and every card by the same author.
        setFollowing(optimisticFollowing);
        onFollowChange(post.author.id, optimisticFollowing);

        setFollowBusy(true);

        try {
            const response = await axios.post(
                `/api/follow/toggle/${post.author.id}`
            );

            const isFollowing = response.data.data.isFollowing;

            // Synchronize with the actual server response.
            setFollowing(isFollowing);
            onFollowChange(post.author.id, isFollowing);
        } catch (error) {
            // Revert every card if the request fails.
            setFollowing(previousFollowing);
            onFollowChange(post.author.id, previousFollowing);

            toast.add({
                title: "Unable to update follow status",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Something went wrong. Please try again."
                    : "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            setFollowBusy(false);
        }
    };

    const handleDelete = async () => {
        if (deleteBusy) return;

        setDeleteBusy(true);

        try {
            const response = await axios.delete(
                `/api/post/delete/${post.id}`
            );

            toast.add({
                title: "Post deleted",
                description:
                    response.data.message || "Post deleted successfully.",
                type: "success",
            });

            setDeleteDialogOpen(false);
            onDeleted(post.id);
        } catch (error) {
            toast.add({
                title: "Unable to delete post",
                description:
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Something went wrong. Please try again."
                        : "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            setDeleteBusy(false);
        }
    };

    const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
        touchStartRef.current = {
            x: event.touches[0].clientX,
            y: event.touches[0].clientY,
        };
    };

    const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
        if (!touchStartRef.current) return;

        const deltaX =
            event.changedTouches[0].clientX - touchStartRef.current.x;

        const deltaY =
            event.changedTouches[0].clientY - touchStartRef.current.y;

        // Only handle horizontal swipes.
        if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
            if (deltaX < 0) {
                setCurrentImage((index) =>
                    Math.min(index + 1, post.assets.images.length - 1)
                );
            } else {
                setCurrentImage((index) => Math.max(index - 1, 0));
            }
        }

        touchStartRef.current = null;
    };

    const hasMultipleImages = post.assets.images.length > 1;

    return (
        <>
            <article className="mx-auto w-full max-w-xl overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-sm">

                {/* Header */}
                <div
                    className="flex items-center justify-between gap-3 p-4"
                >
                    <Link
                        href={`/profile/${post.author?.id}`} className="flex min-w-0 items-center gap-3">
                        <img
                            src={post.author?.avatar || DEFAULT_AVATAR}
                            alt="User avatar"
                            className="h-11 w-11 shrink-0 rounded-full border border-border object-cover"
                        />

                        <div className="min-w-0">
                            <p className="truncate font-semibold">
                                @{post.author?.username || "Unknown"}
                            </p>

                            <p className="text-xs text-muted-foreground">
                                {getRelativeTime(post.createdAt)}
                            </p>
                        </div>
                    </Link>

                    {/* Owner actions / Follow */}
                    {isOwner ? (
                        <div className="flex shrink-0 items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                className="bg-green-600 text-white hover:bg-green-700"
                                onClick={() => onEdit?.(post)}
                            >
                                <Pencil className="mr-1 h-4 w-4" />
                                Edit
                            </Button>

                            <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => setDeleteDialogOpen(true)}
                                className="bg-red-600 text-white hover:bg-red-700"
                            >
                                <Trash2 className="mr-1 h-4 w-4" />
                                Delete
                            </Button>
                        </div>
                    ) : isLoggedIn && post.author ? (
                        <Button
                            type="button"
                            size="sm"
                            variant={following ? "outline" : "default"}
                            disabled={followBusy}
                            onClick={handleFollow}
                            className="shrink-0 bg-black text-white font-bold dark:bg-white dark:text-black cursor-pointer hover:bg-white hover:text-black dark:hover:bg-black dark:hover:text-white duration-300"
                        >
                            {followBusy ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : following ? (
                                "Following"
                            ) : (
                                "Follow"
                            )}
                        </Button>
                    ) : null}
                </div>

                {/* Image carousel */}
                {post.assets.images.length > 0 && (
                    <div
                        className="group relative flex w-full touch-pan-y items-center justify-center overflow-hidden bg-black"
                        onTouchStart={handleTouchStart}
                        onTouchEnd={handleTouchEnd}
                    >
                        <img
                            src={post.assets.images[currentImage]}
                            alt={`Post image ${currentImage + 1}`}
                            draggable={false}
                            className="block max-h-[70dvh] max-w-full select-none object-contain"
                        />

                        {/* Previous image */}
                        {hasMultipleImages && (
                            <button
                                type="button"
                                aria-label="Previous image"
                                disabled={currentImage === 0}
                                onClick={() =>
                                    setCurrentImage((index) => Math.max(index - 1, 0))
                                }
                                className="absolute left-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity duration-200 hover:bg-black/80 group-hover:opacity-100 disabled:pointer-events-none"
                            >
                                <ChevronLeft className="h-5 w-5" />
                            </button>
                        )}

                        {/* Next image */}
                        {hasMultipleImages && (
                            <button
                                type="button"
                                aria-label="Next image"
                                disabled={currentImage === post.assets.images.length - 1}
                                onClick={() =>
                                    setCurrentImage((index) =>
                                        Math.min(index + 1, post.assets.images.length - 1)
                                    )
                                }
                                className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity duration-200 hover:bg-black/80 group-hover:opacity-100 disabled:pointer-events-none"
                            >
                                <ChevronRight className="h-5 w-5" />
                            </button>
                        )}

                        {/* Image counter */}
                        {hasMultipleImages && (
                            <span className="absolute right-3 top-3 rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white">
                                {currentImage + 1}/{post.assets.images.length}
                            </span>
                        )}
                    </div>
                )}

                {/* Video */}
                {post.assets.video && (
                    <div className="flex w-full items-center justify-center overflow-hidden bg-black">
                        <video
                            // urlEndpoint={process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT!}
                            ref={videoRef}
                            src={post.assets.video}
                            poster={post.assets.thumbnail || undefined}
                            controls
                            muted
                            playsInline
                            loop
                            preload="metadata"
                            onError={(event: React.SyntheticEvent<HTMLVideoElement>) => {
                                const error = event.currentTarget.error;

                                // Code 1 means the media fetch was aborted.
                                if (error?.code === 1) return;

                                console.error("Video playback error:", error);
                            }}
                            className="block max-h-[70dvh] max-w-full object-contain"
                        />
                    </div>
                )}

                {/* Action buttons */}
                <div className="flex items-center justify-between px-4 pt-3">
                    <div className="flex items-center gap-5">

                        {/* Like */}
                        <button
                            type="button"
                            onClick={handleLike}
                            disabled={!isLoggedIn || likeBusy}
                            aria-label={liked ? "Unlike post" : "Like post"}
                            className="flex items-center gap-1.5 transition-transform active:scale-90 disabled:cursor-not-allowed"
                        >
                            <Heart
                                className={`h-6 w-6 ${liked
                                    ? "fill-red-500 text-red-500"
                                    : "text-foreground"
                                    }`}
                            />
                        </button>

                        {/* Comment */}
                        <button
                            type="button"
                            onClick={() => setShowComments(true)}
                            aria-label="View comments"
                            className="flex items-center gap-1.5 transition-transform active:scale-90"
                        >
                            <MessageCircle className="h-6 w-6" />
                            <span className="text-sm">{commentsCount}</span>
                        </button>
                    </div>

                    {/* Bookmark */}
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={status !== "authenticated" || saveBusy}
                        aria-label={saved ? "Remove bookmark" : "Bookmark post"}
                        aria-busy={saveBusy}
                        className="flex items-center justify-center transition-transform active:scale-90 disabled:cursor-not-allowed"
                    >
                        <Bookmark
                            className={`h-6 w-6 transition-colors duration-150 ${saved
                                ? "fill-current text-black dark:text-white"
                                : "fill-transparent text-black dark:text-white"
                                }`}
                        />
                    </button>
                </div>

                {/* Post information */}
                <div className="space-y-2 px-4 pb-4 pt-3">

                    <p className="text-sm font-semibold">
                        {likesCount} {likesCount === 1 ? "like" : "likes"}
                    </p>

                    {post.caption && (
                        <p className="break-words text-sm">
                            <span className="mr-2 font-semibold">
                                @{post.author?.username || "Unknown"}
                            </span>
                            {post.caption}
                        </p>
                    )}

                    <p className="text-xs text-muted-foreground">
                        {getRelativeTime(post.createdAt)}
                    </p>
                </div>
                {showComments && (
                    <AllCommentsDialog
                        contentType="post"
                        contentId={post.id}
                        onClose={() => setShowComments(false)}
                        onCommentsCountChange={(change) => {
                            setCommentsCount((previous) =>
                                Math.max(0, previous + change)
                            );
                        }}
                    />
                )}
            </article>

            {/* Delete confirmation */}
            <AlertDialog
                open={deleteDialogOpen}
                onOpenChange={(open) => {
                    if (!deleteBusy) setDeleteDialogOpen(open);
                }}
            >
                <AlertDialogContent className="border border-neutral-300 bg-white opacity-100 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete this post?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            This action cannot be undone. The post, its comments,
                            likes, and saved entries will be deleted.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteBusy}>
                            Cancel
                        </AlertDialogCancel>

                        <AlertDialogAction
                            disabled={deleteBusy}
                            onClick={(event) => {
                                event.preventDefault();
                                handleDelete();
                            }}
                            className="bg-red-600 text-white hover:bg-red-700"
                        >
                            {deleteBusy ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Deleting...
                                </>
                            ) : (
                                "Delete"
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}