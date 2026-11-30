"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

// Caption validation
const updatePostFormSchema = z.object({
    caption: z
        .string()
        .trim()
        .max(300, "Caption must be at most 300 characters"),
});

type UpdatePostFormValues = z.infer<typeof updatePostFormSchema>;

// API response types
type PostForUpdate = {
    id: string;
    type: "image" | "video";
    caption: string;
    images: UploadedFile[];
    video: UploadedFile | null;
    thumbnail: UploadedFile | null;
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

type PostUpdateCardProps = {
    postId: string;
    onUpdated?: (post: UpdatedPost) => void;
    onCancel?: () => void;
    onDirtyChange?: (dirty: boolean) => void;
    onBusyChange?: (busy: boolean) => void;
};

export default function PostUpdateCard({
    postId,
    onUpdated,
    onCancel,
    onDirtyChange,
    onBusyChange,
}: PostUpdateCardProps) {
    const [post, setPost] = useState<PostForUpdate | null>(null);

    const [uploadedImages, setUploadedImages] = useState<UploadedFile[]>([]);
    const [uploadedVideo, setUploadedVideo] = useState<UploadedFile[]>([]);
    const [uploadedThumbnail, setUploadedThumbnail] = useState<UploadedFile[]>([]);

    const [imagesUploading, setImagesUploading] = useState(false);
    const [videoUploading, setVideoUploading] = useState(false);
    const [thumbnailUploading, setThumbnailUploading] = useState(false);

    const [fetching, setFetching] = useState(true);

    const uploading =
        imagesUploading || videoUploading || thumbnailUploading;

    // Fetch post editing data
    useEffect(() => {
        const controller = new AbortController();

        async function fetchPost() {
            try {
                setFetching(true);
                setPost(null);

                const response = await axios.get(
                    `/api/post/update/${postId}`,
                    { signal: controller.signal }
                );

                if (!response.data.success) {
                    throw new Error(
                        response.data.message || "Unable to fetch post"
                    );
                }

                const apiPost = response.data.data.post;

                const fetchedPost: PostForUpdate = {
                    ...apiPost,

                    // Existing images need the image type for previews.
                    images: (apiPost.images ?? []).map(
                        (file: { url: string; fileId: string }) => ({
                            ...file,
                            type: "image",
                        })
                    ),

                    // Existing video needs the video type.
                    video: apiPost.video
                        ? {
                            ...apiPost.video,
                            type: "video",
                        }
                        : null,

                    // Thumbnail is an image.
                    thumbnail: apiPost.thumbnail
                        ? {
                            ...apiPost.thumbnail,
                            type: "image",
                        }
                        : null,
                };

                setPost(fetchedPost);
                setUploadedImages(fetchedPost.images);
                setUploadedVideo(
                    fetchedPost.video ? [fetchedPost.video] : []
                );
                setUploadedThumbnail(
                    fetchedPost.thumbnail ? [fetchedPost.thumbnail] : []
                );

                reset({
                    caption: fetchedPost.caption ?? "",
                });
            } catch (error) {
                if (
                    axios.isCancel(error) ||
                    (error instanceof Error && error.name === "CanceledError")
                ) {
                    return;
                }

                const message = axios.isAxiosError(error)
                    ? error.response?.data?.message || "Something went wrong"
                    : error instanceof Error
                        ? error.message
                        : "Something went wrong";

                toast.add({
                    title: "Unable to load post",
                    description: message,
                    type: "error",
                });
            } finally {
                if (!controller.signal.aborted) {
                    setFetching(false);
                }
            }
        }

        fetchPost();

        return () => controller.abort();
    }, [postId]);

    const {
        register,
        handleSubmit,
        watch,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<UpdatePostFormValues>({
        resolver: zodResolver(updatePostFormSchema),
        defaultValues: {
            caption: "",
        },
    });

    const caption = watch("caption") ?? "";

    // Stable initial files for FileUpload
    const initialImages = useMemo(
        () => post?.images ?? [],
        [post]
    );

    const initialVideo = useMemo(
        () => (post?.video ? [post.video] : []),
        [post]
    );

    const initialThumbnail = useMemo(
        () => (post?.thumbnail ? [post.thumbnail] : []),
        [post]
    );

    // Compare original and current media
    const imagesChanged = useMemo(() => {
        if (!post || post.type !== "image") return false;

        return (
            JSON.stringify(
                post.images.map((file) => ({
                    url: file.url,
                    fileId: file.fileId,
                }))
            ) !==
            JSON.stringify(
                uploadedImages.map((file) => ({
                    url: file.url,
                    fileId: file.fileId,
                }))
            )
        );
    }, [post, uploadedImages]);

    const videoChanged = useMemo(() => {
        if (!post || post.type !== "video") return false;

        const original = post.video;
        const current = uploadedVideo[0] ?? null;

        if (!original) return current !== null;
        if (!current) return true;

        return (
            original.url !== current.url ||
            original.fileId !== current.fileId
        );
    }, [post, uploadedVideo]);

    const thumbnailChanged = useMemo(() => {
        if (!post || post.type !== "video") return false;

        const original = post.thumbnail;
        const current = uploadedThumbnail[0] ?? null;

        if (!original) return current !== null;
        if (!current) return true;

        return (
            original.url !== current.url ||
            original.fileId !== current.fileId
        );
    }, [post, uploadedThumbnail]);

    const captionChanged =
        post !== null && caption.trim() !== post.caption;

    const isDirty =
        captionChanged ||
        imagesChanged ||
        videoChanged ||
        thumbnailChanged;

    const isBusy = fetching || uploading || isSubmitting;

    const videoMissing =
        post?.type === "video" && uploadedVideo.length === 0;

    useEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    useEffect(() => {
        onBusyChange?.(isBusy);
    }, [isBusy, onBusyChange]);

    // FileUpload callbacks
    const handleImagesChange = useCallback(
        (files: UploadedFile[]) => setUploadedImages(files),
        []
    );

    const handleVideoChange = useCallback(
        (files: UploadedFile[]) => setUploadedVideo(files),
        []
    );

    const handleThumbnailChange = useCallback(
        (files: UploadedFile[]) => setUploadedThumbnail(files),
        []
    );

    const handleImagesBusy = useCallback(
        (busy: boolean) => setImagesUploading(busy),
        []
    );

    const handleVideoBusy = useCallback(
        (busy: boolean) => setVideoUploading(busy),
        []
    );

    const handleThumbnailBusy = useCallback(
        (busy: boolean) => setThumbnailUploading(busy),
        []
    );

    // Submit update
    async function onSubmit(values: UpdatePostFormValues) {
        if (!post) return;

        if (uploading) {
            toast.add({
                title: "Upload in progress",
                description: "Please wait for the media upload to finish.",
                type: "error",
            });
            return;
        }

        if (!isDirty) return;

        // An image post must retain at least one image.
        if (post.type === "image" && uploadedImages.length === 0) {
            toast.add({
                title: "Image required",
                description: "A post must contain at least one image.",
                type: "error",
            });
            return;
        }

        if (videoMissing) return;

        const payload: {
            caption?: string;
            images?: { url: string; fileId: string }[];
            video?: { url: string; fileId: string };
            thumbnail?: { url: string; fileId: string } | null;
        } = {};

        if (captionChanged) {
            payload.caption = values.caption.trim();
        }

        if (post.type === "image" && imagesChanged) {
            payload.images = uploadedImages.map((file) => ({
                url: file.url,
                fileId: file.fileId,
            }));
        }

        if (post.type === "video") {
            if (videoChanged && uploadedVideo[0]) {
                payload.video = {
                    url: uploadedVideo[0].url,
                    fileId: uploadedVideo[0].fileId,
                };
            }

            if (thumbnailChanged) {
                payload.thumbnail = uploadedThumbnail[0]
                    ? {
                        url: uploadedThumbnail[0].url,
                        fileId: uploadedThumbnail[0].fileId,
                    }
                    : null;
            }
        }

        try {
            const response = await axios.patch(
                `/api/post/update/${postId}`,
                payload
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to update post"
                );
            }

            const updatedPost: UpdatedPost =
                response.data.data.post;

            toast.add({
                title: "Post updated",
                description: "Your post was updated successfully.",
                type: "success",
            });

            onUpdated?.(updatedPost);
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

    if (fetching) {
        return (
            <Card className="mx-auto w-full max-w-none border-0 bg-background shadow-none">
                <CardContent className="flex min-h-48 items-center justify-center p-6">
                    <p className="text-sm text-muted-foreground">
                        Loading post...
                    </p>
                </CardContent>
            </Card>
        );
    }

    if (!post) {
        return (
            <Card className="mx-auto w-full max-w-none border-0 bg-background shadow-none">
                <CardContent className="flex min-h-48 items-center justify-center p-6">
                    <p className="text-sm text-muted-foreground">
                        Unable to load this post.
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="mx-auto w-full max-w-none border-0 bg-white shadow-none dark:bg-neutral-950">
            <CardContent className="space-y-5 p-4 sm:space-y-6 sm:p-6 md:p-7">
                {/* Heading */}
                <div className="space-y-1 text-center">
                    <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                        Update Post
                    </h2>

                    <p className="text-xs text-muted-foreground sm:text-sm">
                        Make changes to your post and update it.
                    </p>
                </div>

                <form
                    onSubmit={handleSubmit(onSubmit)}
                    className="space-y-5 sm:space-y-6"
                >
                    {/* Caption */}
                    <div className="space-y-2">
                        <label
                            htmlFor="post-caption"
                            className="text-sm font-semibold"
                        >
                            Caption
                        </label>

                        <Textarea
                            id="post-caption"
                            placeholder="Write a caption..."
                            {...register("caption")}
                            disabled={isBusy}
                            className="min-h-28 resize-none text-sm leading-relaxed sm:min-h-32 sm:text-base md:min-h-36"
                        />

                        <div className="flex items-center justify-between gap-3">
                            {errors.caption ? (
                                <p className="text-xs text-red-500">
                                    {errors.caption.message}
                                </p>
                            ) : (
                                <span />
                            )}

                            <p
                                className={`shrink-0 text-xs ${caption.length > 300
                                    ? "text-red-500"
                                    : "text-muted-foreground"
                                    }`}
                            >
                                {caption.length} / 300
                            </p>
                        </div>
                    </div>

                    {/* Image post */}
                    {post.type === "image" && (
                        <div className="space-y-2">
                            <div className="space-y-1">
                                <label className="text-sm font-semibold">
                                    Images
                                </label>

                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    Upload 1–3 images. You can remove existing
                                    images and add new ones.
                                </p>
                            </div>

                            <FileUpload
                                type="image"
                                maxFiles={3}
                                initialFiles={initialImages}
                                deleteFromStorage={false}
                                onChange={handleImagesChange}
                                onBusyChange={handleImagesBusy}
                            />
                        </div>
                    )}

                    {/* Video post */}
                    {post.type === "video" && (
                        <>
                            <div className="space-y-2">
                                <div className="space-y-1">
                                    <label className="text-sm font-semibold">
                                        Video
                                    </label>

                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        Upload one video. The existing video
                                        can be replaced.
                                    </p>
                                </div>

                                <FileUpload
                                    type="video"
                                    maxFiles={1}
                                    initialFiles={initialVideo}
                                    replaceExisting
                                    deleteFromStorage={false}
                                    onChange={handleVideoChange}
                                    onBusyChange={handleVideoBusy}
                                />
                                {videoMissing && (
                                    <p className="text-xs font-medium text-red-500" role="alert">
                                        A video is required to update this post. Please upload a replacement video.
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <div className="space-y-1">
                                    <label className="text-sm font-semibold">
                                        Video Thumbnail (Optional)
                                    </label>

                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        Add, replace, or remove your video's
                                        thumbnail.
                                    </p>
                                </div>

                                <FileUpload
                                    type="image"
                                    maxFiles={1}
                                    initialFiles={initialThumbnail}
                                    replaceExisting
                                    deleteFromStorage={false}
                                    onChange={handleThumbnailChange}
                                    onBusyChange={handleThumbnailBusy}
                                />
                            </div>
                        </>
                    )}

                    {/* Actions */}
                    <div className="space-y-2.5 pt-1">
                        <Button
                            type="submit"
                            disabled={isBusy || !isDirty || videoMissing}
                            className="h-11 w-full cursor-pointer bg-black text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60 sm:h-12 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                        >
                            {uploading
                                ? "Uploading media..."
                                : isSubmitting
                                    ? "Updating Post..."
                                    : (
                                        <>
                                            Update Post
                                            <Send className="ml-2 size-4" />
                                        </>
                                    )}
                        </Button>

                        {onCancel && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isBusy}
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