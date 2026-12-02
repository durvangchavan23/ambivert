"use client";

import { useEffect, useRef, useState } from "react";
import {
    ImageKitAbortError,
    ImageKitInvalidRequestError,
    ImageKitServerError,
    ImageKitUploadNetworkError,
    upload,
} from "@imagekit/next";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type UploadedFile = {
    url: string;
    fileId: string;
    type: "image" | "video";
};

type FileUploadProps = {
    type: "image" | "video" | "both";
    maxFiles?: number;
    maxSizeMB?: number;
    minSizeKB?: number;
    onChange?: (files: UploadedFile[]) => void;
    onBusyChange?: (busy: boolean) => void;

    // New optional props for editing existing media
    initialFiles?: UploadedFile[];
    replaceExisting?: boolean;
    deleteFromStorage?: boolean;
};

type UploadingFile = {
    id: string;
    name: string;
    progress: number;
};

const EMPTY_FILES: UploadedFile[] = [];

// asks the server for the upload credentials
const authenticator = async () => {
    const response = await fetch("/api/auth/upload-auth");
    if (!response.ok) throw new Error("Authentication request failed");

    const { signature, expire, token, publicKey } = await response.json();
    return { signature, expire, token, publicKey };
};

export default function FileUpload({
    type,
    maxFiles = 1,
    maxSizeMB,
    minSizeKB,
    onChange,
    onBusyChange,
    initialFiles = EMPTY_FILES,
    replaceExisting = false,
    deleteFromStorage = true,
}: FileUploadProps) {
    const [files, setFiles] = useState<UploadedFile[]>(initialFiles);
    const [uploads, setUploads] = useState<UploadingFile[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [fileToDelete, setFileToDelete] = useState<UploadedFile | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState("");

    const filesRef = useRef<UploadedFile[]>(initialFiles);

    const busy = uploads.length > 0 || deleting;
    const isFull = files.length >= maxFiles && !replaceExisting;

    // Sync when a different tweet is loaded for editing
    useEffect(() => {
        filesRef.current = initialFiles;
        setFiles(initialFiles);
        setErrors([]);
    }, [initialFiles]);

    const onBusyChangeRef = useRef(onBusyChange);

    useEffect(() => {
        onBusyChangeRef.current = onBusyChange;
    }, [onBusyChange]);

    useEffect(() => {
        onBusyChangeRef.current?.(busy);
    }, [busy]);

    function updateFiles(next: UploadedFile[]) {
        filesRef.current = next;
        setFiles(next);
        onChange?.(next);
    }

    function validate(file: File) {
        const mediaType = file.type.startsWith("image/")
            ? "image"
            : file.type.startsWith("video/")
                ? "video"
                : null;

        if (!mediaType) {
            return type === "both"
                ? "Only image and video files are allowed"
                : `Only ${type} files are allowed`;
        }

        if (type !== "both" && mediaType !== type) {
            return `Only ${type} files are allowed`;
        }

        const maxSize = maxSizeMB ?? (mediaType === "image" ? 6 : 101);
        const minSize = minSizeKB ?? (mediaType === "image" ? 1 : 20);

        if (file.size > maxSize * 1024 * 1024) {
            return `Must be smaller than ${maxSize} MB`;
        }

        if (file.size < minSize * 1024) {
            return `Must be at least ${minSize} KB`;
        }

        return null;
    }

    async function uploadOne(file: File) {
        const id = crypto.randomUUID();

        setUploads((prev) => [
            ...prev,
            { id, name: file.name, progress: 0 },
        ]);

        try {
            const credentials = await authenticator();

            const result = await upload({
                ...credentials,
                file,
                fileName: file.name,
                onProgress: (event) => {
                    const progress = Math.round(
                        (event.loaded / event.total) * 100
                    );

                    setUploads((prev) =>
                        prev.map((item) =>
                            item.id === id ? { ...item, progress } : item
                        )
                    );
                },
            });

            if (!result.url || !result.fileId) {
                throw new Error("Upload failed");
            }

            const uploadedFile: UploadedFile = {
                url: result.url,
                fileId: result.fileId,
                type: file.type.startsWith("image/") ? "image" : "video",
            };

            // In edit mode, replace the previous file only after
            // the new upload has completed successfully.
            if (replaceExisting && maxFiles === 1) {
                updateFiles([uploadedFile]);
            } else {
                updateFiles([...filesRef.current, uploadedFile]);
            }
        } catch (error) {
            console.error("ImageKit upload error:", {
                fileName: file.name,
                fileType: file.type,
                fileSize: file.size,
                error,
            });
            let message = "Upload failed, please try again";

            if (error instanceof ImageKitUploadNetworkError) {
                message = "Network error, check your connection";
            } else if (error instanceof ImageKitInvalidRequestError) {
                message = error.message;
            } else if (error instanceof ImageKitServerError) {
                message = "Server error, please try again";
            } else if (error instanceof ImageKitAbortError) {
                message = "Upload cancelled";
            } else if (error instanceof Error) {
                message = error.message;
            }

            setErrors((prev) => [...prev, `${file.name}: ${message}`]);
        } finally {
            setUploads((prev) => prev.filter((item) => item.id !== id));
        }
    }

    async function handleSelect(
        event: React.ChangeEvent<HTMLInputElement>
    ) {
        const selected = Array.from(event.target.files ?? []);

        // Allow selecting the same file again
        event.target.value = "";

        if (selected.length === 0) return;

        if (replaceExisting && selected.length > maxFiles) {
            setErrors([`You can select only ${maxFiles} file`]);
            return;
        }

        const slotsLeft = maxFiles - filesRef.current.length;

        if (!replaceExisting && selected.length > slotsLeft) {
            setErrors([
                `You can add only ${slotsLeft} more file${slotsLeft === 1 ? "" : "s"}`,
            ]);
            return;
        }

        const allowed: File[] = [];
        const problems: string[] = [];

        for (const file of selected) {
            const problem = validate(file);

            if (problem) {
                problems.push(`${file.name}: ${problem}`);
            } else {
                allowed.push(file);
            }
        }

        setErrors(problems);

        await Promise.all(allowed.map(uploadOne));
    }

    async function confirmDelete() {
        if (!fileToDelete) return;

        setDeleting(true);
        setDeleteError("");

        try {
            // Existing media is only removed locally in edit mode.
            // The update API is responsible for deleting the old asset.
            if (deleteFromStorage) {
                const res = await fetch("/api/upload/delete", {
                    method: "DELETE",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        fileId: fileToDelete.fileId,
                    }),
                });

                const result = await res.json();

                if (!res.ok || !result.success) {
                    throw new Error(
                        result.message || "Unable to delete file"
                    );
                }
            }

            updateFiles(
                filesRef.current.filter(
                    (file) => file.fileId !== fileToDelete.fileId
                )
            );

            setFileToDelete(null);
        } catch (error) {

            setDeleteError(
                error instanceof Error
                    ? error.message
                    : "Something went wrong"
            );
        } finally {
            setDeleting(false);
        }
    }

    return (
        <div className="w-full space-y-3">
            <Input
                type="file"
                accept={
                    type === "both"
                        ? "image/*,video/*"
                        : `${type}/*`
                }
                multiple={maxFiles > 1 && !replaceExisting}
                disabled={busy || isFull}
                onChange={handleSelect}
                className="cursor-pointer"
            />

            <p className="text-xs text-muted-foreground">
                {files.length} / {maxFiles}{" "}
                {type === "both" ? "media" : type}
                {maxFiles === 1 ? "" : " files"} uploaded,{" "}
                {type === "both"
                    ? "max 6 MB per image / 101 MB per video"
                    : `max ${maxSizeMB ?? (type === "image" ? 6 : 101)} MB each`}
            </p>

            {uploads.map((item) => (
                <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate">
                            Uploading {item.name}
                        </span>
                        <span className="shrink-0 text-muted-foreground">
                            {item.progress}%
                        </span>
                    </div>

                    <Progress value={item.progress} />
                </div>
            ))}

            {errors.length > 0 && (
                <ul className="space-y-1 text-sm text-red-500">
                    {errors.map((error, index) => (
                        <li key={index}>{error}</li>
                    ))}
                </ul>
            )}

            {files.length > 0 && (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                    {files.map((file) => (
                        <div
                            key={file.fileId}
                            className="relative aspect-square overflow-hidden rounded-xl border bg-muted"
                        >
                            {file.type === "image" ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={`${file.url}?tr=w-300`}
                                    alt=""
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <video
                                    src={`${file.url}#t=0.1`}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="pointer-events-none h-full w-full object-contain"
                                />
                            )}

                            <button
                                type="button"
                                aria-label="Remove file"
                                disabled={busy}
                                onClick={() => setFileToDelete(file)}
                                className="absolute right-1.5 top-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full bg-red-500 text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <X className="size-4" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            <AlertDialog
                open={fileToDelete !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setFileToDelete(null);
                        setDeleteError("");
                    }
                }}
            >
                <AlertDialogContent
                    className="!bg-white text-black shadow-2xl dark:!bg-neutral-950 dark:text-white"
                >
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Remove this {fileToDelete?.type}?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            {deleteFromStorage
                                ? "This file will be permanently deleted from your upload."
                                : "This file will be removed when you save your changes."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    {deleteError && (
                        <p className="text-sm text-red-500">
                            {deleteError}
                        </p>
                    )}

                    <AlertDialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setFileToDelete(null)}
                            disabled={deleting}
                        >
                            Cancel
                        </Button>

                        <Button
                            variant="destructive"
                            onClick={confirmDelete}
                            disabled={deleting}
                        >
                            {deleting ? "Removing..." : "Remove"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}