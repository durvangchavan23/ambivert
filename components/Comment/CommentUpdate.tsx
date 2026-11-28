"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Loader2, Send } from "lucide-react";

import FileUpload, { type UploadedFile } from "@/components/FileUpload";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

type CommentUpdateResult = {
    id: string;
    text: string;
    image: string | null;
    createdAt: Date | string;
    author: {
        id: string;
        username: string;
        avatar: string | null;
    } | null;
    likesCount: number;
    isLiked: boolean;
};

type CommentUpdateProps = {
    comment: CommentUpdateResult;
    onCancel: () => void;
    onUpdated: (comment: CommentUpdateResult) => void;
    onDirtyChange: (dirty: boolean) => void;
    onBusyChange: (busy: boolean) => void;
};

export default function CommentUpdate({
    comment,
    onCancel,
    onUpdated,
    onDirtyChange,
    onBusyChange,
}: CommentUpdateProps) {
    const [text, setText] = useState(comment.text ?? "");
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const submitLock = useRef(false);

    const originalText = comment.text ?? "";

    const initialFiles = useMemo<UploadedFile[]>(
        () =>
            comment.image
                ? [
                    {
                        url: comment.image,
                        fileId: `existing-${comment.id}`,
                        type: "image",
                    },
                ]
                : [],
        [comment.id, comment.image]
    );

    const [uploadedFiles, setUploadedFiles] =
        useState<UploadedFile[]>(initialFiles);
    const handleFilesChange = useCallback((files: UploadedFile[]) => {
        setUploadedFiles(files);
    }, []);

    const handleUploadBusyChange = useCallback((busy: boolean) => {
        setUploading(busy);
    }, []);

    // Detect whether the image has actually changed.
    const currentImage = uploadedFiles[0] ?? null;

    const imageChanged = currentImage
        ? !currentImage.fileId.startsWith("existing-")
        : !!comment.image;

    const textChanged = text.trim() !== originalText;

    const isDirty = textChanged || imageChanged;
    const isBusy = uploading || submitting;

    useEffect(() => {
        onDirtyChange(isDirty);
    }, [isDirty, onDirtyChange]);

    useEffect(() => {
        onBusyChange(isBusy);
    }, [isBusy, onBusyChange]);

    // Automatically expand the textarea up to a maximum height.
    useEffect(() => {
        const textarea = textareaRef.current;

        if (!textarea) return;

        textarea.style.height = "auto";
        textarea.style.height = `${Math.min(textarea.scrollHeight, 240)}px`;
    }, [text]);

    const handleUpdate = async () => {
        if (!isDirty || isBusy || submitLock.current) return;

        submitLock.current = true;
        setSubmitting(true);

        try {
            const payload: {
                text?: string;
                image?: { url: string; fileId: string } | null;
            } = {};

            if (textChanged) {
                payload.text = text.trim();
            }

            if (imageChanged) {
                payload.image = currentImage
                    ? {
                        url: currentImage.url,
                        fileId: currentImage.fileId,
                    }
                    : null;
            }

            const response = await axios.patch(
                `/api/comment/update/${comment.id}`,
                payload
            );

            if (!response.data.success) {
                throw new Error(response.data.message);
            }

            const updatedComment: CommentUpdateResult =
                response.data.data.comment;

            toast.add({
                title: "Comment updated",
                description: response.data.message,
                type: "success",
            });

            onUpdated(updatedComment);
        } catch (error) {
            toast.add({
                title: "Update failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message || "Something went wrong"
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong",
                type: "error",
            });
        } finally {
            submitLock.current = false;
            setSubmitting(false);
        }
    };

    useEffect(() => {
        setUploadedFiles(initialFiles);
    }, [initialFiles]);

    return (
        <div className="w-full space-y-5">
            <h2 className="text-center text-xl font-semibold text-foreground sm:text-2xl">
                Update Comment
            </h2>

            {/* Comment Text */}
            <div className="space-y-2">
                <label
                    htmlFor="comment-update-text"
                    className="text-sm font-semibold text-foreground"
                >
                    Comment
                </label>

                <textarea
                    ref={textareaRef}
                    id="comment-update-text"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    maxLength={2200}
                    disabled={submitting}
                    placeholder="Write your comment..."
                    rows={4}
                    className="w-full resize-none overflow-y-auto rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
                    style={{ maxHeight: "240px" }}
                />

                <p className="text-right text-xs text-muted-foreground">
                    {text.length} / 2200
                </p>
            </div>

            {/* Image Upload */}
            <div className="space-y-2">
                <div>
                    <p className="text-sm font-semibold text-foreground">
                        Media (Optional)
                    </p>

                    <p className="text-sm text-muted-foreground">
                        Upload an image (JPG, PNG, WebP)
                    </p>
                </div>

                <FileUpload
                    type="image"
                    maxFiles={1}
                    initialFiles={initialFiles}
                    onChange={handleFilesChange}
                    onBusyChange={handleUploadBusyChange}
                    replaceExisting
                    deleteFromStorage={false}
                />
            </div>

            {/* Actions */}
            <div className="flex w-full flex-col items-center gap-3">
                <Button
                    type="button"
                    onClick={handleUpdate}
                    disabled={!isDirty || isBusy}
                    className="w-full"
                >
                    {submitting ? (
                        <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Updating...
                        </>
                    ) : (
                        <>
                            Update Comment
                            <Send className="h-4 w-4" />
                        </>
                    )}
                </Button>

                <Button
                    type="button"
                    variant="outline"
                    onClick={onCancel}
                    disabled={isBusy}
                    className="w-full"
                >
                    Cancel
                </Button>
            </div>
        </div>
    );
}