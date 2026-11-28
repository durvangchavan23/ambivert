"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import { Loader2 } from "lucide-react";

import FileUpload, { type UploadedFile } from "@/components/FileUpload";
import CommentCard from "@/components/Comment/CommentCard";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import CommentUpdateDialog from "@/components/Comment/CommentUpdateDialog";

export type CommentResult = {
    id: string;
    text: string;
    image: string | null;
    createdAt: string | Date;
    author: {
        id: string;
        username: string;
        avatar: string | null;
    } | null;
    likesCount: number;
    isLiked: boolean;
};

type AllCommentsProps = {
    contentType: "tweet" | "post";
    contentId: string;
    onCommentsCountChange: (change: 1 | -1) => void;
};

const LIMIT = 15;
const MAX_TEXTAREA_HEIGHT = 120;

function CommentSkeleton() {
    return (
        <div className="flex gap-3 border-b border-border p-4">
            <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-muted" />

            <div className="flex-1 space-y-3">
                <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                <div className="h-4 w-full animate-pulse rounded bg-muted" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
            </div>
        </div>
    );
}

export default function AllCommentsCard({
    contentType,
    contentId,
    onCommentsCountChange,
}: AllCommentsProps) {
    const { data: session } = useSession();

    const [comments, setComments] = useState<CommentResult[]>([]);
    const [commentToUpdate, setCommentToUpdate] =
        useState<CommentResult | null>(null);
    const [text, setText] = useState("");
    const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
    const [uploading, setUploading] = useState(false);

    const [initialLoading, setInitialLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [initialError, setInitialError] = useState(false);
    const [paginationError, setPaginationError] = useState(false);

    const [uploadKey, setUploadKey] = useState(0);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const sentinelRef = useRef<HTMLDivElement>(null);
    const loadingMoreRef = useRef(false);
    const submittingRef = useRef(false);

    const hasContent = text.trim().length > 0 || uploadedFiles.length > 0;

    // Automatically expand the textarea, up to a maximum height.
    useEffect(() => {
        const textarea = textareaRef.current;

        if (!textarea) return;

        textarea.style.height = "auto";
        textarea.style.height = `${Math.min(
            textarea.scrollHeight,
            MAX_TEXTAREA_HEIGHT
        )}px`;
    }, [text]);

    const fetchInitialComments = useCallback(
        async (signal?: AbortSignal) => {
            setInitialLoading(true);
            setInitialError(false);
            setComments([]);
            setNextCursor(null);
            setPaginationError(false);

            try {
                const response = await axios.get(
                    `/api/comment/${contentType}/${contentId}`,
                    {
                        params: { limit: LIMIT },
                        signal,
                    }
                );

                const data = response.data.data;

                setComments(data.comments);
                setNextCursor(data.nextCursor);
            } catch (error) {
                if (axios.isCancel(error) || signal?.aborted) return;

                setInitialError(true);
                toast.add({
                    title: "Unable to load comments",
                    description: "Please try again.",
                    type: "error",
                });
            } finally {
                if (!signal?.aborted) {
                    setInitialLoading(false);
                }
            }
        },
        [contentType, contentId]
    );

    useEffect(() => {
        const controller = new AbortController();

        void fetchInitialComments(controller.signal);

        return () => controller.abort();
    }, [fetchInitialComments]);

    const loadMoreComments = useCallback(async (retry = false) => {
        if (
            !nextCursor ||
            loadingMoreRef.current ||
            initialLoading ||
            (paginationError && !retry)
        ) {
            return;
        }

        loadingMoreRef.current = true;
        setLoadingMore(true);

        try {
            const response = await axios.get(
                `/api/comment/${contentType}/${contentId}`,
                {
                    params: {
                        limit: LIMIT,
                        cursor: nextCursor,
                    },
                }
            );

            const data = response.data.data;

            setComments((previous) => {
                const existingIds = new Set(
                    previous.map((comment) => comment.id)
                );

                const newComments = data.comments.filter(
                    (comment: CommentResult) =>
                        !existingIds.has(comment.id)
                );

                return [...previous, ...newComments];
            });

            setNextCursor(data.nextCursor);
            setPaginationError(false);
        } catch {
            setPaginationError(true);

            toast.add({
                title: "Unable to load more comments",
                description: "Please try again.",
                type: "error",
            });
        } finally {
            loadingMoreRef.current = false;
            setLoadingMore(false);
        }
    }, [
        contentType,
        contentId,
        nextCursor,
        initialLoading,
        paginationError,
    ]);

    // Infinite scrolling.
    useEffect(() => {
        const sentinel = sentinelRef.current;

        if (!sentinel || !nextCursor || paginationError) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    void loadMoreComments();
                }
            },
            { rootMargin: "200px" }
        );

        observer.observe(sentinel);

        return () => observer.disconnect();
    }, [nextCursor, paginationError, loadMoreComments]);

    const handleSubmit = async () => {
        if (!hasContent || uploading || submittingRef.current) return;

        submittingRef.current = true;
        setSubmitting(true);

        const body: {
            text?: string;
            image?: { url: string; fileId: string };
            tweet?: string;
            post?: string;
        } = {};

        if (text.trim()) {
            body.text = text.trim();
        }

        if (uploadedFiles[0]) {
            body.image = {
                url: uploadedFiles[0].url,
                fileId: uploadedFiles[0].fileId,
            };
        }

        body[contentType] = contentId;

        try {
            const response = await axios.post("/api/comment/upload", body);

            const newComment: CommentResult = response.data.data;

            setComments((previous) => [
                newComment,
                ...previous.filter(
                    (comment) => comment.id !== newComment.id
                ),
            ]);

            onCommentsCountChange(1);

            setText("");
            setUploadedFiles([]);
            setUploadKey((previous) => previous + 1);

            toast.add({
                title: "Comment added",
                type: "success",
            });
        } catch (error) {
            toast.add({
                title: "Unable to add comment",
                description:
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ??
                        "Please try again."
                        : "Please try again.",
                type: "error",
            });
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    };

    const handleCommentDeleted = (commentId: string) => {
        setComments((previous) =>
            previous.filter((comment) => comment.id !== commentId)
        );

        onCommentsCountChange(-1);
    };

    const handleCommentUpdated = (updatedComment: CommentResult) => {
        setComments((previous) =>
            previous.map((comment) =>
                comment.id === updatedComment.id
                    ? updatedComment
                    : comment
            )
        );

        setCommentToUpdate(null);
    };

    return (
        <section className="w-full">
            {/* Add comment section - logged-in users only */}
            {session?.user?.id && (
                <div className="space-y-3 border-b border-border p-4">
                    <div className="flex items-end gap-2">
                        <textarea
                            ref={textareaRef}
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            placeholder="Write a comment..."
                            maxLength={2200}
                            rows={1}
                            disabled={submitting}
                            className="max-h-[120px] min-h-10 flex-1 resize-none overflow-y-auto rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                        />

                        <Button
                            type="button"
                            onClick={handleSubmit}
                            disabled={
                                !hasContent || uploading || submitting
                            }
                            className="shrink-0"
                        >
                            {submitting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                "Add"
                            )}
                        </Button>
                    </div>

                    <FileUpload
                        key={uploadKey}
                        type="image"
                        maxFiles={1}
                        onChange={setUploadedFiles}
                        onBusyChange={setUploading}
                    />
                </div>
            )}

            {/* Initial loading skeletons */}
            {initialLoading && (
                <div>
                    {Array.from({ length: 3 }).map((_, index) => (
                        <CommentSkeleton key={index} />
                    ))}
                </div>
            )}

            {/* Initial fetch error */}
            {!initialLoading && initialError && (
                <div className="flex flex-col items-center gap-3 p-8 text-center">
                    <p className="text-sm text-muted-foreground">
                        We couldn't load the comments.
                    </p>

                    <Button
                        variant="outline"
                        onClick={() => void fetchInitialComments()}
                    >
                        Try again
                    </Button>
                </div>
            )}

            {/* Empty state */}
            {!initialLoading &&
                !initialError &&
                comments.length === 0 && (
                    <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                        No comments yet. Be the first to share your thoughts!
                    </p>
                )}

            {/* Comments */}
            {!initialLoading &&
                !initialError &&
                comments.length > 0 && (
                    <div className="space-y-3 px-3 py-3">
                        {comments.map((comment) => (
                            <CommentCard
                                key={comment.id}
                                comment={comment}
                                onDeleted={handleCommentDeleted}
                                onEdit={(comment) => {
                                    setCommentToUpdate(comment);
                                }}
                            />
                        ))}

                        {/* Infinite scroll sentinel */}
                        {nextCursor && !paginationError && (
                            <div
                                ref={sentinelRef}
                                className="h-4 w-full"
                            />
                        )}

                        {/* Next page loading */}
                        {loadingMore && (
                            <div className="flex justify-center py-5">
                                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                            </div>
                        )}

                        {/* Pagination error */}
                        {paginationError && (
                            <div className="flex justify-center py-5">
                                <Button
                                    variant="outline"
                                    onClick={() => void loadMoreComments(true)}
                                    disabled={loadingMore}
                                >
                                    Try loading again
                                </Button>
                            </div>
                        )}

                        {/* End of comments */}
                        {!nextCursor && (
                            <p className="py-5 text-center text-sm text-muted-foreground">
                                You've reached the end of the comments.
                            </p>
                        )}
                    </div>
                )}
            <CommentUpdateDialog
                open={commentToUpdate !== null}
                comment={commentToUpdate}
                onClose={() => setCommentToUpdate(null)}
                onUpdated={handleCommentUpdated}
            />
        </section>
    );
}