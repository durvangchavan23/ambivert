"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import axios from "axios";
import { Send } from "lucide-react";

import FileUpload, { UploadedFile } from "@/components/FileUpload";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

const updateTweetFormSchema = z.object({
    content: z
        .string()
        .trim()
        .min(1, "Tweet cannot be empty")
        .max(280, "Tweet must be at most 280 characters"),
});

type UpdateTweetFormValues = z.infer<typeof updateTweetFormSchema>;

type TweetForUpdate = {
    id: string;
    content: string;
    media: {
        type: "image" | "video";
        url: string;
        fileId?: string;
    } | null;
};

type UpdatedTweet = {
    id: string;
    content: string;
    media: {
        type: "image" | "video";
        url: string;
    } | null;
    updatedAt: string;
};

type TweetUpdateProps = {
    tweet: TweetForUpdate;
    onUpdated?: (tweet: UpdatedTweet) => void;
    onCancel?: () => void;
    onDirtyChange?: (dirty: boolean) => void;
    onBusyChange?: (busy: boolean) => void;
};

export default function TweetUpdate({
    tweet,
    onUpdated,
    onCancel,
    onDirtyChange,
    onBusyChange,
}: TweetUpdateProps) {
    const initialFiles = useMemo<UploadedFile[]>(
        () =>
            tweet.media
                ? [
                    {
                        url: tweet.media.url,
                        type: tweet.media.type,
                        fileId: tweet.media.fileId ?? `existing-${tweet.id}`,
                    },
                ]
                : [],
        [
            tweet.id,
            tweet.media?.url,
            tweet.media?.type,
            tweet.media?.fileId,
        ]
    );

    const [uploadedFiles, setUploadedFiles] =
        useState<UploadedFile[]>(initialFiles);

    const [uploading, setUploading] = useState(false);

    // Track newly uploaded files so they can be deleted if changes are discarded.
    const newlyUploadedFiles = useRef<Map<string, UploadedFile>>(new Map());

    // Files successfully saved to the tweet must not be deleted.
    const preservedFileIds = useRef<Set<string>>(new Set());

    const {
        register,
        handleSubmit,
        watch,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<UpdateTweetFormValues>({
        resolver: zodResolver(updateTweetFormSchema),
        defaultValues: {
            content: tweet.content,
        },
    });

    const content = watch("content") ?? "";

    const originalMedia = tweet.media;
    const currentMedia = uploadedFiles[0] ?? null;

    const contentChanged = content.trim() !== tweet.content;

    const mediaChanged = originalMedia
        ? !currentMedia ||
        currentMedia.url !== originalMedia.url ||
        currentMedia.type !== originalMedia.type
        : currentMedia !== null;

    const isDirty = contentChanged || mediaChanged;
    const isBusy = uploading || isSubmitting;

    useEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    useEffect(() => {
        onBusyChange?.(isBusy);
    }, [isBusy, onBusyChange]);

    useEffect(() => {
        reset({ content: tweet.content });
        setUploadedFiles(initialFiles);
    }, [tweet.id, tweet.content, initialFiles, reset]);

    const handleFilesChange = useCallback(
        (files: UploadedFile[]) => {
            const originalFileIds = new Set(
                initialFiles.map((file) => file.fileId)
            );

            files.forEach((file) => {
                if (!originalFileIds.has(file.fileId)) {
                    newlyUploadedFiles.current.set(file.fileId, file);
                }
            });

            setUploadedFiles(files);
        },
        [initialFiles]
    );

    const deleteUploadedFile = useCallback(async (fileId: string) => {
        try {
            const response = await fetch("/api/upload/delete", {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ fileId }),
                keepalive: true,
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || "File deletion failed");
            }
        } catch (error) {
            console.error(
                "Failed to delete temporary upload:",
                fileId,
                error
            );
        }
    }, []);

    const handleBusyChange = useCallback((busy: boolean) => {
        setUploading(busy);
    }, []);

    async function onSubmit(values: UpdateTweetFormValues) {
        if (uploading) {
            toast.add({
                title: "Upload in progress",
                description: "Please wait for the media upload to finish.",
                type: "error",
            });
            return;
        }

        if (!isDirty) return;

        const trimmedContent = values.content.trim();

        const payload: {
            content?: string;
            media?: UploadedFile | null;
        } = {};

        if (contentChanged) {
            payload.content = trimmedContent;
        }

        if (mediaChanged) {
            payload.media = currentMedia
                ? {
                    type: currentMedia.type,
                    url: currentMedia.url,
                    fileId: currentMedia.fileId,
                }
                : null;
        }

        try {
            const response = await axios.patch(
                `/api/tweet/update/${tweet.id}`,
                payload
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to update tweet"
                );
            }

            const updatedTweet: UpdatedTweet = response.data.data.tweet;

            // Preserve media successfully saved to the tweet.
            if (
                currentMedia &&
                newlyUploadedFiles.current.has(currentMedia.fileId)
            ) {
                preservedFileIds.current.add(currentMedia.fileId);
            }

            // Delete temporary uploads that weren't saved.
            const unusedFiles = Array.from(
                newlyUploadedFiles.current.values()
            ).filter(
                (file) => !preservedFileIds.current.has(file.fileId)
            );

            await Promise.all(
                unusedFiles.map((file) => deleteUploadedFile(file.fileId))
            );

            newlyUploadedFiles.current.clear();

            toast.add({
                title: "Tweet updated",
                description: "Your tweet was updated successfully.",
                type: "success",
            });

            onUpdated?.(updatedTweet);
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? error.response?.data?.message || "Something went wrong"
                : error instanceof Error
                    ? error.message
                    : "Something went wrong";

            toast.add({
                title: "Update failed",
                description: message,
                type: "error",
            });
        }
    }

    // Delete temporary uploads when the editor is unmounted.
    useEffect(() => {
        return () => {
            const filesToDelete = Array.from(
                newlyUploadedFiles.current.values()
            ).filter(
                (file) => !preservedFileIds.current.has(file.fileId)
            );

            filesToDelete.forEach((file) => {
                void deleteUploadedFile(file.fileId);
            });
        };
    }, [deleteUploadedFile]);

    const submitting = uploading || isSubmitting;

    return (
        <Card className="mx-auto w-full max-w-none border-0 bg-background shadow-none">
            <CardContent className="space-y-5 p-4 sm:space-y-6 sm:p-6 md:p-7">
                {/* Heading */}
                <div className="space-y-1 text-center">
                    <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                        Update Tweet
                    </h2>

                    <p className="text-xs text-muted-foreground sm:text-sm">
                        Make changes to your tweet and update it.
                    </p>
                </div>

                <form
                    onSubmit={handleSubmit(onSubmit)}
                    className="space-y-5 sm:space-y-6"
                >
                    {/* Tweet content */}
                    <div className="space-y-2">
                        <label
                            htmlFor="tweet-content"
                            className="text-sm font-semibold"
                        >
                            What's happening?
                        </label>

                        <Textarea
                            id="tweet-content"
                            placeholder="Write your tweet here..."
                            {...register("content")}
                            disabled={submitting}
                            className="min-h-28 resize-none text-sm leading-relaxed sm:min-h-32 sm:text-base md:min-h-36"
                        />

                        <div className="flex items-center justify-between gap-3">
                            {errors.content ? (
                                <p className="text-xs text-red-500">
                                    {errors.content.message}
                                </p>
                            ) : (
                                <span />
                            )}

                            <p
                                className={`shrink-0 text-xs ${content.length > 280
                                        ? "text-red-500"
                                        : "text-muted-foreground"
                                    }`}
                            >
                                {content.length} / 280
                            </p>
                        </div>
                    </div>

                    {/* Media upload */}
                    <div className="space-y-2">
                        <div className="space-y-1">
                            <label className="text-sm font-semibold">
                                Media (Optional)
                            </label>

                            <p className="text-xs leading-relaxed text-muted-foreground">
                                You can upload one image (JPG, PNG, WebP)
                                or one video (MP4, WebM).
                            </p>
                        </div>

                        <FileUpload
                            type="both"
                            maxFiles={1}
                            initialFiles={initialFiles}
                            replaceExisting
                            deleteFromStorage={false}
                            onChange={handleFilesChange}
                            onBusyChange={handleBusyChange}
                        />
                    </div>

                    {/* Actions */}
                    <div className="space-y-2.5 pt-1">
                        <Button
                            type="submit"
                            disabled={submitting}
                            className="h-11 w-full cursor-pointer bg-black text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60 sm:h-12 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                        >
                            {uploading
                                ? "Uploading media..."
                                : isSubmitting
                                    ? "Updating Tweet..."
                                    : (
                                        <>
                                            Update Tweet
                                            <Send className="ml-2 size-4" />
                                        </>
                                    )}
                        </Button>

                        {onCancel && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={submitting || !isDirty}
                                onClick={onCancel}
                                className="h-10 w-full cursor-pointer text-sm sm:h-11"
                            >
                                Cancel
                            </Button>
                        )}
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}