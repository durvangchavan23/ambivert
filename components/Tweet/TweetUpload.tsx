"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import { Loader2, Send } from "lucide-react";
import { z } from "zod";
import FileUpload, { UploadedFile } from "@/components/FileUpload";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
    Card,
    CardContent,
} from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { createTweetSchema } from "@/schemas/tweet/createTweet";

type CreateTweetInput = z.infer<typeof createTweetSchema>;

type TweetUploadResponse = {
    success: boolean;
    message: string;
    data?: {
        tweet: {
            id: string;
            content: string;
            createdAt: string;
            media: {
                type: "image" | "video";
                url: string;
            } | null;
            author: {
                id: string;
                username: string;
                avatar: string | null;
            };
            likesCount: number;
            commentsCount: number;
            isLiked: boolean;
            isFollowing: boolean;
        };
    };
};

export default function TweetUpload() {
    const router = useRouter();

    const [media, setMedia] = useState<UploadedFile | null>(null);
    const [mediaBusy, setMediaBusy] = useState(false);
    const [uploaderKey, setUploaderKey] = useState(0);

    const {
        register,
        handleSubmit,
        watch,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<
        z.input<typeof createTweetSchema>,
        unknown,
        CreateTweetInput
    >({
        resolver: zodResolver(createTweetSchema),
        defaultValues: {
            content: "",
        },
    });

    const content = watch("content") ?? "";

    const handleMediaChange = (files: UploadedFile[]) => {
        setMedia(files[0] ?? null);
    };

    const onSubmit = async (data: CreateTweetInput) => {
        try {
            const payload = {
                content: data.content,
                ...(media ? { media } : {}),
            };

            const response = await axios.post<TweetUploadResponse>(
                "/api/tweet/upload",
                payload
            );

            if (!response.data.success) {
                toast.add({
                    title: "Tweet upload failed",
                    description: response.data.message,
                    type: "error",
                });
                return;
            }

            toast.add({
                title: "Tweet uploaded!",
                description: response.data.message,
                type: "success",
            });

            reset();
            setMedia(null);
            setMediaBusy(false);
            setUploaderKey((prev) => prev + 1);

            router.push("/all-tweets");
        } catch (error) {
            const message = axios.isAxiosError<TweetUploadResponse>(error)
                ? error.response?.data?.message
                : undefined;

            toast.add({
                title: "Something went wrong",
                description: message || "Please try again.",
                type: "error",
            });
        }
    };

    return (
        // <div className="w-full px-4 py-8 sm:py-12">
        <div className="mx-auto w-full max-w-xl px-3 py-5 sm:px-5 sm:py-7 md:px-6 md:py-8">
            {/* <Card className="mx-auto w-full max-w-2xl border-border bg-card shadow-sm"> */}
            <Card className="rounded-xl border border-neutral-300 bg-white px-4 py-6 shadow-sm dark:border-neutral-700 dark:bg-neutral-900 sm:px-6 sm:py-7 md:px-8 md:py-8" >
                <CardContent className="space-y-8 p-5 sm:p-8">
                    {/* Header */}
                    <div className="space-y-2 text-center">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                            Tweet Upload
                        </h1>

                        <p className="text-sm text-muted-foreground sm:text-base">
                            Share your thoughts with the community.
                        </p>
                    </div>

                    <form
                        onSubmit={handleSubmit(onSubmit)}
                        className="space-y-7"
                    >
                        {/* Tweet content */}
                        <div className="space-y-2">
                            <label
                                htmlFor="content"
                                className="text-sm font-semibold text-foreground"
                            >
                                What&apos;s happening?
                            </label>

                            <Textarea
                                id="content"
                                placeholder="Write your tweet here..."
                                maxLength={280}
                                {...register("content")}
                                aria-invalid={!!errors.content}
                                className="min-h-64 resize-y text-base"
                            />

                            <div className="flex items-center justify-between gap-3">
                                {errors.content ? (
                                    <p className="text-sm text-destructive">
                                        {errors.content.message}
                                    </p>
                                ) : (
                                    <span />
                                )}

                                <p
                                    className={`shrink-0 text-sm ${content.length > 280
                                            ? "text-destructive"
                                            : "text-muted-foreground"
                                        }`}
                                >
                                    {content.length} / 280
                                </p>
                            </div>
                        </div>

                        {/* Media */}
                        <div className="space-y-3">
                            <label className="text-sm font-semibold text-foreground">
                                Media (Optional)
                            </label>

                            <FileUpload
                                key={uploaderKey}
                                type="both"
                                maxFiles={1}
                                onChange={handleMediaChange}
                                onBusyChange={setMediaBusy}
                            />
                        </div>

                        {/* Submit */}
                        <Button
                            type="submit"
                            disabled={
                                !content.trim() ||
                                mediaBusy ||
                                isSubmitting
                            }
                            className="h-12 w-full cursor-pointer bg-violet-600 text-base font-semibold text-white transition-colors hover:bg-violet-700 active:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="mr-2 size-5 animate-spin" />
                                    Uploading Tweet...
                                </>
                            ) : (
                                <>
                                    Upload Tweet
                                    <Send className="ml-2 size-5" />
                                </>
                            )}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}