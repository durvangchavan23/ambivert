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
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

import AllCommentsDialog from "@/components/Comment/AllCommentsDialog";
import Link from "next/link";

export type TweetResult = {
    id: string;
    content: string;
    createdAt: Date | string;
    media: {
        type: "image" | "video";
        url: string;
    } | null;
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

type TweetCardProps = {
    tweet: TweetResult;
    onEdit?: (tweet: TweetResult) => void;
    onDelete?: (tweet: TweetResult) => void;
    onFollowChange: (userId: string, isFollowing: boolean) => void;
};

const DEFAULT_AVATAR =
    "https://upload.wikimedia.org/wikipedia/commons/0/03/Twitter_default_profile_400x400.png";

function getRelativeTime(date: Date | string) {
    const seconds = Math.floor(
        (Date.now() - new Date(date).getTime()) / 1000
    );

    if (!Number.isFinite(seconds)) return "";

    const intervals = [
        { seconds: 31536000, label: "year" },
        { seconds: 2592000, label: "month" },
        { seconds: 604800, label: "week" },
        { seconds: 86400, label: "day" },
        { seconds: 3600, label: "hour" },
        { seconds: 60, label: "minute" },
    ];

    for (const interval of intervals) {
        const value = Math.floor(seconds / interval.seconds);

        if (value >= 1) {
            return `${value}${interval.label[0]} ago`;
        }
    }

    return "Just now";
}

export default function TweetCard({
    tweet,
    onEdit,
    onDelete,
    onFollowChange,
}: TweetCardProps) {
    const { data: session } = useSession();

    const isLoggedIn = !!session?.user?.id;

    const isOwner =
        !!session?.user?.id &&
        !!tweet.author?.id &&
        session.user.id === tweet.author.id;

    const [isLiked, setIsLiked] = useState(tweet.isLiked);
    const [likesCount, setLikesCount] = useState(tweet.likesCount);
    const [isSaved, setIsSaved] = useState(tweet.isSaved);
    const [isFollowing, setIsFollowing] = useState(tweet.isFollowing);

    const [likeLoading, setLikeLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [followLoading, setFollowLoading] = useState(false);
    const [showComments, setShowComments] = useState(false);

    const [commentsCount, setCommentsCount] = useState(tweet.commentsCount);


    const likeLock = useRef(false);
    const saveLock = useRef(false);
    const followLock = useRef(false);

    // Keep local state synchronized if the parent supplies updated tweet data.
    useEffect(() => {
        setIsLiked(tweet.isLiked);
        setLikesCount(tweet.likesCount);
        setIsSaved(tweet.isSaved);
        setIsFollowing(tweet.isFollowing);
    }, [
        tweet.id,
        tweet.isLiked,
        tweet.likesCount,
        tweet.isSaved,
        tweet.isFollowing,
    ]);

    useEffect(() => {
        setCommentsCount(tweet.commentsCount);
    }, [tweet.commentsCount]);

    const handleLike = async () => {
        if (!isLoggedIn || likeLock.current) return;

        likeLock.current = true;
        setLikeLoading(true);

        try {
            const response = await axios.post(
                `/api/like/${tweet.id}?type=tweet`
            );

            if (!response.data.success) {
                throw new Error(response.data.message);
            }

            setIsLiked(response.data.data.liked);
            setLikesCount(response.data.data.likesCount);
        } catch (error) {
            toast.add({
                title: "Like failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message || "Something went wrong"
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong",
                type: "error",
            });
        } finally {
            likeLock.current = false;
            setLikeLoading(false);
        }
    };

    const handleSave = async () => {
        if (!isLoggedIn || saveLock.current) return;

        saveLock.current = true;
        setSaveLoading(true);

        try {
            const response = await axios.post(
                `/api/playlist/toggle/${tweet.id}?type=tweet`
            );

            if (!response.data.success) {
                throw new Error(response.data.message);
            }

            const saved =
                response.data.data.isSaved ??
                response.data.data.saved ??
                !isSaved;

            setIsSaved(saved);

            toast.add({
                title: saved ? "Tweet saved" : "Tweet removed",
                description: response.data.message,
                type: "success",
            });
        } catch (error) {
            toast.add({
                title: "Bookmark failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message || "Something went wrong"
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong",
                type: "error",
            });
        } finally {
            saveLock.current = false;
            setSaveLoading(false);
        }
    };

    const handleFollow = async () => {
        if (!isLoggedIn || !tweet.author || followLock.current) return;

        const userId = tweet.author.id;
        const username = tweet.author.username;

        const previousFollowing = isFollowing;
        const optimisticFollowing = !previousFollowing;

        followLock.current = true;
        setFollowLoading(true);

        // Immediately update this tweet and every tweet by the same author.
        setIsFollowing(optimisticFollowing);
        onFollowChange(userId, optimisticFollowing);

        try {
            const response = await axios.post(
                `/api/follow/toggle/${userId}`
            );

            if (!response.data.success) {
                throw new Error(response.data.message);
            }

            const following = response.data.data.isFollowing;

            // Synchronize with the actual server response.
            setIsFollowing(following);
            onFollowChange(userId, following);

            toast.add({
                title: following ? "Following" : "Unfollowed",
                description: following
                    ? `You are now following @${username}`
                    : `You unfollowed @${username}`,
                type: "success",
            });
        } catch (error) {
            // Roll back all tweets if the request fails.
            setIsFollowing(previousFollowing);
            onFollowChange(userId, previousFollowing);

            toast.add({
                title: "Follow action failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message || "Something went wrong"
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong",
                type: "error",
            });
        } finally {
            followLock.current = false;
            setFollowLoading(false);
        }
    };

    return (
        <article className="w-full max-w-3xl mx-auto rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">

                <Link
                    href={`/profile/${tweet.author?.id}`}
                    className="flex min-w-0 items-center gap-3"
                >
                    <img
                        src={tweet.author?.avatar || DEFAULT_AVATAR}
                        alt="Profile"
                        className="h-11 w-11 shrink-0 rounded-full border border-border object-cover"
                    />

                    <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">
                            {tweet.author?.username
                                ? `@${tweet.author.username}`
                                : "Unknown user"}
                        </p>

                        <p className="text-xs text-muted-foreground">
                            {getRelativeTime(tweet.createdAt)}
                        </p>
                    </div>
                </Link>

                {/* Header Actions */}
                {isLoggedIn && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {isOwner ? (
                            <>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => onDelete?.(tweet)}
                                    className="bg-red-600 text-white hover:bg-red-700"
                                >
                                    <Trash2 className="h-4 w-4" />
                                    Delete
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => onEdit?.(tweet)}
                                    className="bg-green-600 text-white hover:bg-green-700"
                                >
                                    <Pencil className="h-4 w-4" />
                                    Edit
                                </Button>
                            </>
                        ) : tweet.author ? (
                            <Button
                                type="button"
                                size="sm"
                                disabled={followLoading}
                                onClick={handleFollow}
                                variant={isFollowing ? "outline" : "default"}
                                className="shrink-0 bg-black text-white font-bold dark:bg-white dark:text-black cursor-pointer hover:bg-white hover:text-black dark:hover:bg-black dark:hover:text-white duration-300"
                            >
                                {followLoading
                                    ? "Please wait..."
                                    : isFollowing
                                        ? "Following"
                                        : "Follow"}
                            </Button>
                        ) : null}
                    </div>
                )}
            </div>

            {/* Tweet Content */}
            <div className="mt-4">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground sm:text-base">
                    {tweet.content}
                </p>
            </div>

            {/* Tweet Media */}
            {tweet.media && (
                <div className="mt-4 flex justify-center">
                    {tweet.media.type === "image" ? (
                        <img
                            src={tweet.media.url}
                            alt="Tweet media"
                            className="h-auto max-h-[28rem] max-w-full rounded-xl object-contain"
                            loading="lazy"
                        />
                    ) : (
                        <video
                            src={tweet.media.url}
                            controls
                            playsInline
                            preload="metadata"
                            className="h-auto max-h-[28rem] max-w-full rounded-xl object-contain"
                        />
                    )}
                </div>
            )}

            {/* Engagement Actions */}
            <div className="mt-5 flex items-end gap-8">

                {/* Like */}
                <div className="flex flex-col items-center">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!isLoggedIn || likeLoading}
                        onClick={handleLike}
                        aria-label={isLiked ? "Unlike tweet" : "Like tweet"}
                    >
                        <Heart
                            className={`h-6 w-6 transition-colors ${isLiked
                                ? "fill-red-500 text-red-500"
                                : "text-foreground"
                                }`}
                        />
                    </Button>

                    <span className="text-sm text-muted-foreground">
                        {likesCount}
                    </span>
                </div>

                {/* Comments */}
                <div className="flex flex-col items-center">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Comments"
                        onClick={() => setShowComments(true)}
                    >
                        <MessageCircle className="h-6 w-6 text-foreground" />
                    </Button>

                    <span className="text-sm text-muted-foreground">
                        {commentsCount}
                    </span>
                </div>

                {/* Bookmark */}
                <div className="ml-auto flex flex-col items-center">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!isLoggedIn || saveLoading}
                        onClick={handleSave}
                        aria-label={isSaved ? "Remove saved tweet" : "Save tweet"}
                    >
                        <Bookmark
                            className={`h-6 w-6 transition-colors ${isSaved
                                ? "fill-current text-foreground"
                                : "text-foreground"
                                }`}
                        />
                    </Button>
                </div>

            </div>
            {showComments && (
                <AllCommentsDialog
                    contentType="tweet"
                    contentId={tweet.id}
                    onClose={() => setShowComments(false)}
                    onCommentsCountChange={(change) => {
                        setCommentsCount((previous) =>
                            Math.max(0, previous + change)
                        );
                    }}
                />
            )}
        </article>

    );
}