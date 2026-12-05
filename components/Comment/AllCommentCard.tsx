"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import { Loader2 } from "lucide-react";
import FileUpload, { type UploadedFile } from "@/components/FileUpload";
import CommentCard from "@/components/Comment/CommentCard";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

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
const EMPTY_UPLOAD_FILES: UploadedFile[] = [];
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
    const commentsScrollRef = useRef<HTMLDivElement>(null);
    const sentinelRef = useRef<HTMLDivElement>(null);
    const loadingMoreRef = useRef(false);
    const submittingRef = useRef(false);

    // Tracks every newly uploaded image during the current edit session.
    const temporaryImageIdsRef = useRef<Set<string>>(new Set());

    const hasContent = text.trim().length > 0 || uploadedFiles.length > 0;

    const editInitialFiles = useMemo<UploadedFile[]>(
        () =>
            commentToUpdate?.image
                ? [
                    {
                        url: commentToUpdate.image,
                        fileId: `existing-${commentToUpdate.id}`,
                        type: "image",
                    },
                ]
                : [],
        [commentToUpdate?.id, commentToUpdate?.image]
    );

    const handleFilesChange = useCallback((files: UploadedFile[]) => {
        for (const file of files) {
            if (!file.fileId.startsWith("existing-")) {
                temporaryImageIdsRef.current.add(file.fileId);
            }
        }

        setUploadedFiles(files);
    }, []);

    const cleanupTemporaryImages = async (keepFileId?: string) => {
        const fileIds = [...temporaryImageIdsRef.current].filter(
            (fileId) => fileId !== keepFileId
        );

        const results = await Promise.allSettled(
            fileIds.map(async (fileId) => {
                const response = await fetch("/api/upload/delete", {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ fileId }),
                });

                const result = await response.json();

                if (!response.ok || !result.success) {
                    throw new Error(result.message || "Image cleanup failed");
                }

                temporaryImageIdsRef.current.delete(fileId);
            })
        );

        return results.filter((result) => result.status === "rejected").length;
    };

    const handleStartEdit = (comment: CommentResult) => {
        temporaryImageIdsRef.current.clear();

        setCommentToUpdate(comment);
        setText(comment.text);

        setUploadedFiles(
            comment.image
                ? [
                    {
                        url: comment.image,
                        fileId: `existing-${comment.id}`,
                        type: "image",
                    },
                ]
                : []
        );

        setUploadKey((previous) => previous + 1);
    };

    const handleCancelEdit = async () => {
        if (uploading || submittingRef.current) return;

        const failedCount = await cleanupTemporaryImages();

        setCommentToUpdate(null);
        setText("");
        setUploadedFiles([]);
        setUploadKey((previous) => previous + 1);

        if (failedCount > 0) {
            toast.add({
                title: "Image cleanup incomplete",
                description: "Some temporary images could not be deleted.",
                type: "error",
            });
        }
    };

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

    // Infinite scrolling inside the comments container.
    useEffect(() => {
        const sentinel = sentinelRef.current;
        const scrollContainer = commentsScrollRef.current;

        if (!sentinel || !scrollContainer || !nextCursor || paginationError) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    void loadMoreComments();
                }
            },
            {
                root: scrollContainer,
                rootMargin: "200px",
            }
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

    const handleUpdate = async () => {
        if (!commentToUpdate || uploading || submittingRef.current) return;

        const updatedText = text.trim();
        const originalText = commentToUpdate.text;

        const selectedFile = uploadedFiles[0];

        const originalImage = commentToUpdate.image;
        const imageChanged = selectedFile
            ? !selectedFile.fileId.startsWith("existing-")
            : !!originalImage;

        const textChanged = updatedText !== originalText;

        if (!textChanged && !imageChanged) {
            toast.add({
                title: "No changes detected",
                type: "info",
            });
            return;
        }

        if (!updatedText && !selectedFile) {
            toast.add({
                title: "Comment cannot be empty",
                description: "Add some text or an image.",
                type: "error",
            });
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);

        const body: {
            text?: string;
            image?: { url: string; fileId: string } | null;
        } = {};

        if (textChanged) {
            body.text = updatedText;
        }

        if (imageChanged) {
            body.image = selectedFile
                ? {
                    url: selectedFile.url,
                    fileId: selectedFile.fileId,
                }
                : null;
        }

        try {
            const response = await axios.patch(
                `/api/comment/update/${commentToUpdate.id}`,
                body
            );

            const updatedComment: CommentResult =
                response.data.data.comment;

            handleCommentUpdated(updatedComment);

            // setText("");
            // setUploadedFiles([]);
            setUploadKey((previous) => previous + 1);

            toast.add({
                title: "Comment updated",
                type: "success",
            });
        } catch (error) {
            toast.add({
                title: "Unable to update comment",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message ?? "Please try again."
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
                comment.id === updatedComment.id ? updatedComment : comment
            )
        );

        setCommentToUpdate(null);
        setText("");
        setUploadedFiles([]);
        setUploadKey((previous) => previous + 1);
    };

    return (
        <section className="flex h-full min-h-0 w-full flex-col">
            {/* Add comment section - logged-in users only */}
            {session?.user?.id && (
                <div className="shrink-0 space-y-3 border-b border-border p-4">
                    <div className="flex items-end gap-2">
                        <textarea
                            ref={textareaRef}
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            placeholder="Write a comment..."
                            maxLength={2200}
                            rows={1}
                            disabled={submitting}
                            className="max-h-30 min-h-10 flex-1 resize-none overflow-y-auto rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                        />

                        <Button
                            type="button"
                            onClick={commentToUpdate ? handleUpdate : handleSubmit}
                            disabled={
                                (!hasContent && !commentToUpdate) || uploading || submitting
                            }
                            className="shrink-0 bg-black text-white cursor-pointer dark:bg-white dark:text-black disabled:cursor-not-allowed disabled:opacity-60 font-bold"
                        >
                            {submitting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                commentToUpdate ? "Update" : "Add"
                            )}
                        </Button>
                        {commentToUpdate && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleCancelEdit}
                                disabled={uploading || submitting}
                            >
                                Cancel
                            </Button>
                        )}
                    </div>

                    <FileUpload
                        key={uploadKey}
                        type="image"
                        maxFiles={1}
                        initialFiles={commentToUpdate ? editInitialFiles : EMPTY_UPLOAD_FILES}
                        replaceExisting={!!commentToUpdate}
                        deleteFromStorage={false}
                        onChange={handleFilesChange}
                        onBusyChange={setUploading}
                    />
                </div>
            )}

            {/* Scrollable comments area */}
            <div
                ref={commentsScrollRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            >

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
                                    onEdit={handleStartEdit}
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
            </div>
        </section>
    );
}