"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { Image, Video, Send, Loader2 } from "lucide-react";

import FileUpload, { type UploadedFile } from "@/components/FileUpload";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

type MediaType = "image" | "video";

export default function PostUploadCard() {
    const router = useRouter();

    const [caption, setCaption] = useState("");
    const [mediaType, setMediaType] = useState<MediaType>("image");

    const [images, setImages] = useState<UploadedFile[]>([]);
    const [video, setVideo] = useState<UploadedFile[]>([]);
    const [thumbnail, setThumbnail] = useState<UploadedFile[]>([]);

    const [imageBusy, setImageBusy] = useState(false);
    const [videoBusy, setVideoBusy] = useState(false);
    const [thumbnailBusy, setThumbnailBusy] = useState(false);

    const [submitting, setSubmitting] = useState(false);

    // Remount FileUpload components after successful submission.
    const [uploadResetKey, setUploadResetKey] = useState(0);

    const isUploading = imageBusy || videoBusy || thumbnailBusy;
    const isBusy = isUploading || submitting;

    // Allow switching only when all uploaded files are removed.
    const canSwitch =
        !isBusy &&
        images.length === 0 &&
        video.length === 0 &&
        thumbnail.length === 0;

    const handleImagesChange = useCallback((files: UploadedFile[]) => {
        setImages(files);
    }, []);

    const handleVideoChange = useCallback((files: UploadedFile[]) => {
        setVideo(files);
    }, []);

    const handleThumbnailChange = useCallback((files: UploadedFile[]) => {
        setThumbnail(files);
    }, []);

    const handleMediaTypeChange = (type: MediaType) => {
        if (type === mediaType || !canSwitch) return;

        setMediaType(type);
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (isBusy) return;

        if (mediaType === "image" && images.length === 0) {
            toast.add({
                title: "Media required",
                description: "Please upload at least one image.",
                type: "error",
            });
            return;
        }

        if (mediaType === "video" && video.length === 0) {
            toast.add({
                title: "Media required",
                description: "Please upload a video.",
                type: "error",
            });
            return;
        }

        const payload = {
            caption: caption.trim(),

            ...(mediaType === "image" && {
                images: images.map(({ url, fileId }) => ({
                    url,
                    fileId,
                })),
            }),

            ...(mediaType === "video" && {
                video: {
                    url: video[0].url,
                    fileId: video[0].fileId,
                },

                ...(thumbnail.length > 0 && {
                    thumbnail: {
                        url: thumbnail[0].url,
                        fileId: thumbnail[0].fileId,
                    },
                }),
            }),
        };

        setSubmitting(true);

        try {
            const response = await axios.post("/api/post/upload", payload);

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to create post."
                );
            }

            toast.add({
                title: "Post created!",
                description: "Your post has been shared successfully.",
                type: "success",
            });

            // Clear form state.
            setCaption("");
            setImages([]);
            setVideo([]);
            setThumbnail([]);
            setMediaType("image");

            // Reset FileUpload components.
            setUploadResetKey((previous) => previous + 1);

            // Redirect after successful creation.
            router.push("/all-posts");
        } catch (error) {
            console.error("Post creation error:", error);

            const message = axios.isAxiosError(error)
                ? error.response?.data?.message ||
                  "Something went wrong. Please try again."
                : error instanceof Error
                  ? error.message
                  : "Something went wrong. Please try again.";

            toast.add({
                title: "Post creation failed",
                description: message,
                type: "error",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const hasRequiredMedia =
        mediaType === "image"
            ? images.length > 0
            : video.length > 0;

    return (
        <div className="mx-auto w-full max-w-xl px-3 py-5 sm:px-5 sm:py-7 md:px-6 md:py-8">
            <div className="rounded-xl border border-neutral-300 bg-white px-4 py-6 shadow-sm dark:border-neutral-700 dark:bg-neutral-900 sm:px-6 sm:py-7 md:px-8 md:py-8">

                {/* Header */}
                <div className="mb-7 text-center sm:mb-8">
                    <h1 className="text-xl font-bold tracking-tight sm:text-2xl md:text-[26px]">
                        Post Upload
                    </h1>

                    <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400 sm:text-sm">
                        Share your moments with the community.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-7">

                    {/* Caption */}
                    <div className="space-y-1.5">
                        <label
                            htmlFor="post-caption"
                            className="text-xs font-semibold sm:text-sm"
                        >
                            Caption :
                        </label>

                        <textarea
                            id="post-caption"
                            value={caption}
                            onChange={(event) =>
                                setCaption(event.target.value.slice(0, 300))
                            }
                            maxLength={300}
                            rows={5}
                            placeholder="Share your caption..."
                            disabled={submitting}
                            className="min-h-32 w-full resize-y rounded-lg border border-neutral-300 bg-white p-3 text-sm text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus-visible:border-neutral-500 focus-visible:ring-2 focus-visible:ring-neutral-300 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:placeholder:text-neutral-500 dark:focus-visible:border-neutral-500 dark:focus-visible:ring-neutral-700 sm:min-h-40"
                        />

                        <div className="text-right text-xs text-neutral-500 dark:text-neutral-400">
                            {caption.length} / 300
                        </div>
                    </div>

                    {/* Media */}
                    <div className="space-y-3">
                        <label className="text-xs font-semibold sm:text-sm">
                            Media (Required)
                        </label>

                        {/* Media type selector */}
                        <div className="flex w-full overflow-hidden rounded-lg border border-neutral-300 dark:border-neutral-700">
                            <button
                                type="button"
                                onClick={() => handleMediaTypeChange("image")}
                                disabled={
                                    mediaType !== "image" && !canSwitch
                                }
                                aria-pressed={mediaType === "image"}
                                className={`flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                    mediaType === "image"
                                        ? "bg-black text-white dark:bg-white dark:text-black"
                                        : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                }`}
                            >
                                <Image className="size-4" />
                                Images
                            </button>

                            <button
                                type="button"
                                onClick={() => handleMediaTypeChange("video")}
                                disabled={
                                    mediaType !== "video" && !canSwitch
                                }
                                aria-pressed={mediaType === "video"}
                                className={`flex flex-1 items-center justify-center gap-2 border-l border-neutral-300 py-2.5 text-sm font-semibold transition-colors dark:border-neutral-700 disabled:cursor-not-allowed disabled:opacity-40 ${
                                    mediaType === "video"
                                        ? "bg-black text-white dark:bg-white dark:text-black"
                                        : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                }`}
                            >
                                <Video className="size-4" />
                                Video
                            </button>
                        </div>

                        {/* Image upload */}
                        {mediaType === "image" && (
                            <div className="space-y-2">
                                <div>
                                    <p className="text-sm font-medium">
                                        Upload images
                                    </p>

                                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                        Upload 1 to 3 images.
                                    </p>
                                </div>

                                <FileUpload
                                    key={`images-${uploadResetKey}`}
                                    type="image"
                                    maxFiles={3}
                                    onChange={handleImagesChange}
                                    onBusyChange={setImageBusy}
                                />
                            </div>
                        )}

                        {/* Video upload */}
                        {mediaType === "video" && (
                            <div className="space-y-5">
                                <div className="space-y-2">
                                    <div>
                                        <p className="text-sm font-medium">
                                            Upload video
                                        </p>

                                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                            Upload one video.
                                        </p>
                                    </div>

                                    <FileUpload
                                        key={`video-${uploadResetKey}`}
                                        type="video"
                                        maxFiles={1}
                                        onChange={handleVideoChange}
                                        onBusyChange={setVideoBusy}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <div>
                                        <p className="text-sm font-medium">
                                            Thumbnail (Optional)
                                        </p>

                                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                            Choose a thumbnail for your video.
                                        </p>
                                    </div>

                                    <FileUpload
                                        key={`thumbnail-${uploadResetKey}`}
                                        type="image"
                                        maxFiles={1}
                                        onChange={handleThumbnailChange}
                                        onBusyChange={setThumbnailBusy}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Submit */}
                    <Button
                        type="submit"
                        disabled={!hasRequiredMedia || isBusy}
                        className="h-10 w-full bg-black text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200 sm:h-11"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="mr-2 size-4 animate-spin" />
                                Creating Post...
                            </>
                        ) : (
                            <>
                                Upload Post
                                <Send className="ml-2 size-4" />
                            </>
                        )}
                    </Button>
                </form>
            </div>
        </div>
    );
}