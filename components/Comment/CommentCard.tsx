"use client";

import { useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import {
    Heart,
    MessageCircle,
    Trash2,
    Pencil,
    Loader2,
} from "lucide-react";

import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogCancel,
    AlertDialogAction,
} from "@/components/ui/alert-dialog";

import { toast } from "@/components/ui/toast";
import { CommentResult } from "./AllCommentCard";



type CommentCardProps = {
    comment: CommentResult;
    onDeleted?: (commentId: string) => void;
    onEdit?: (comment: CommentResult) => void;
    onReply?: (comment: CommentResult) => void;
};

export default function CommentCard({
    comment,
    onDeleted,
    onEdit,
    onReply,
}: CommentCardProps) {
    const { data: session } = useSession();

    const [liked, setLiked] = useState(comment.isLiked);
    const [likesCount, setLikesCount] = useState(comment.likesCount);
    const [likePending, setLikePending] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [updateOpen, setUpdateOpen] = useState(false);
    const [commentToUpdate, setCommentToUpdate] =
        useState<CommentResult | null>(null);

    const likeRequestRef = useRef(false);

    const isOwnComment =
        !!session?.user?.id &&
        session.user.id === comment.author?.id;

    const username = comment.author?.username ?? "Unknown user";

    const formattedDate = new Date(comment.createdAt).toLocaleDateString(
        undefined,
        {
            day: "numeric",
            month: "short",
            year: "numeric",
        }
    );

    // Toggle comment like with optimistic UI
    const handleLike = async () => {
        if (!session?.user?.id || likeRequestRef.current) return;

        likeRequestRef.current = true;
        setLikePending(true);

        const previousLiked = liked;
        const previousCount = likesCount;

        setLiked(!previousLiked);
        setLikesCount((count) =>
            Math.max(0, count + (previousLiked ? -1 : 1))
        );

        try {
            const response = await axios.post(
                `/api/like/${comment.id}?type=comment`
            );

            const result = response.data.data;

            setLiked(result.liked);
            setLikesCount(result.likesCount);
        } catch (error) {
            setLiked(previousLiked);
            setLikesCount(previousCount);

            toast.add({
                title: "Couldn't update like",
                description:
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Please try again."
                        : "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            likeRequestRef.current = false;
            setLikePending(false);
        }
    };

    // Delete comment and its replies
    const handleDelete = async () => {
        if (!isOwnComment || deleting) return;

        setDeleting(true);

        try {
            const response = await axios.delete(
                `/api/comment/delete/${comment.id}`
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to delete comment."
                );
            }

            toast.add({
                title: "Comment deleted",
                description: "Your comment was deleted successfully.",
                type: "success",
            });

            setDeleteOpen(false);
            onDeleted?.(comment.id);
        } catch (error) {
            toast.add({
                title: "Couldn't delete comment",
                description:
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Please try again."
                        : error instanceof Error
                            ? error.message
                            : "Something went wrong. Please try again.",
                type: "error",
            });
        } finally {
            setDeleting(false);
        }
    };

    return (
        <>
            <article className="w-full min-w-0 rounded-xl border border-border bg-card p-3 text-card-foreground shadow-sm transition-colors sm:p-4">
                {/* Header */}
                <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        {/* Avatar */}
                        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-muted-foreground sm:size-11">
                            {comment.author?.avatar ? (
                                <img
                                    src={comment.author.avatar}
                                    alt={`${username}'s avatar`}
                                    className="size-full object-cover"
                                />
                            ) : (
                                username.charAt(0).toUpperCase()
                            )}
                        </div>

                        {/* Username and date */}
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold sm:text-base">
                                @{username}
                            </p>

                            <p className="text-xs text-muted-foreground">
                                {formattedDate}
                            </p>
                        </div>
                    </div>

                    {/* Owner actions */}
                    {isOwnComment && (
                        <div className="flex shrink-0 items-center gap-1">
                            {/* <button
                                type="button"
                                onClick={() => onEdit?.(comment)}
                                disabled={!onEdit}
                                aria-label="Update comment"
                                title="Update comment"
                                className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <Pencil className="size-4" />
                            </button> */}

                            <button
                                type="button"
                                onClick={() => setDeleteOpen(true)}
                                aria-label="Delete comment"
                                title="Delete comment"
                                className="inline-flex size-9 items-center justify-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
                            >
                                <Trash2 className="size-4" />
                            </button>
                        </div>
                    )}
                </div>

                {/* Comment text */}
                {comment.text && (
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed sm:text-base">
                        {comment.text}
                    </p>
                )}

                {/* Comment image */}
                {comment.image && (
                    <div className="mt-3 flex w-full justify-center overflow-hidden rounded-lg bg-muted/50">
                        <img
                            src={comment.image}
                            alt="Comment attachment"
                            loading="lazy"
                            className="max-h-[22rem] max-w-full object-contain sm:max-h-[26rem]"
                        />
                    </div>
                )}

                {/* Footer */}
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3">
                    {/* Like */}
                    <button
                        type="button"
                        onClick={handleLike}
                        disabled={!session?.user?.id || likePending}
                        aria-label={liked ? "Unlike comment" : "Like comment"}
                        aria-pressed={liked}
                        className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {likePending ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <Heart
                                className={`size-5 transition-colors ${liked
                                    ? "fill-red-500 text-red-500"
                                    : ""
                                    }`}
                            />
                        )}

                        <span>{likesCount} Likes</span>
                    </button>

                    {/* Reply
                    <button
                        type="button"
                        onClick={() => onReply?.(comment)}
                        className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                        <MessageCircle className="size-5" />
                        <span>Reply</span>
                    </button> */}
                </div>
            </article>

            {/* Delete confirmation */}
            <AlertDialog
                open={deleteOpen}
                onOpenChange={(open) => {
                    if (!deleting) setDeleteOpen(open);
                }}
            >
                <AlertDialogContent className="!bg-background text-foreground shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete this comment?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            This will permanently delete your comment and all
                            its replies. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>
                            Cancel
                        </AlertDialogCancel>

                        <AlertDialogAction
                            onClick={handleDelete}
                            disabled={deleting}
                            className="bg-destructive text-white hover:bg-destructive/90"
                        >
                            {deleting ? (
                                <>
                                    <Loader2 className="mr-2 size-4 animate-spin" />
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