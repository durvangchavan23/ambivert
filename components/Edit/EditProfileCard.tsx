"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import FileUpload, { UploadedFile } from "../FileUpload";

// --------------------------------------------------
// Types
// --------------------------------------------------

type CurrentUser = {
    id: string;
    username: string;
    name: string;
    bio: string;
    avatar: {
        url: string;
        fileId: string;
    } | null;
    role: "user" | "admin";
};

type CurrentUserResponse = {
    success: boolean;
    message: string;
    data: {
        user: CurrentUser;
    };
};

export type UpdatedProfile = {
    id: string;
    username: string;
    name: string;
    bio: string;
    avatar: string | null;
};

type EditProfileCardProps = {
    formId?: string;
    onProfileUpdated?: (user: UpdatedProfile) => void;
    onHasChangesChange?: (hasChanges: boolean) => void;
    onDiscardCleanupReady?: (
        cleanup: (() => Promise<void>) | null
    ) => void;
};

// --------------------------------------------------
// Validation
// --------------------------------------------------

const editProfileFormSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Name is required")
        .max(50, "Name must be at most 50 characters"),

    username: z
        .string()
        .trim()
        .min(3, "Username must be at least 3 characters")
        .max(10, "Username must be at most 10 characters")
        .regex(
            /^[a-z0-9_]+$/,
            "Only lowercase letters, numbers and underscores are allowed"
        ),

    bio: z
        .string()
        .max(160, "Bio must be at most 160 characters"),
});

type EditProfileFormValues = z.infer<typeof editProfileFormSchema>;

type UsernameStatus =
    | "idle"
    | "checking"
    | "available"
    | "taken"
    | "error";

// --------------------------------------------------
// Component
// --------------------------------------------------

export default function EditProfileCard({
    formId,
    onProfileUpdated,
    onHasChangesChange,
    onDiscardCleanupReady,
}: EditProfileCardProps) {

    const { status: sessionStatus } = useSession();

    const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
    const [avatarFiles, setAvatarFiles] = useState<UploadedFile[]>([]);
    const [avatarBusy, setAvatarBusy] = useState(false);

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [usernameStatus, setUsernameStatus] =
        useState<UsernameStatus>("idle");
    const [usernameMessage, setUsernameMessage] = useState("");
    const pendingAvatarUploadsRef = useRef<Set<string>>(new Set());

    // --------------------------------------------------
    // Form
    // --------------------------------------------------

    const {
        register,
        handleSubmit,
        reset,
        watch,
        setValue,
        formState: { errors, isValid, isSubmitting },
    } = useForm<EditProfileFormValues>({
        resolver: zodResolver(editProfileFormSchema),
        mode: "onChange",
        defaultValues: {
            name: "",
            username: "",
            bio: "",
        },
    });

    const name = watch("name");
    const username = watch("username");
    const bio = watch("bio");

    // --------------------------------------------------
    // Fetch current user
    // --------------------------------------------------

    useEffect(() => {
        if (sessionStatus === "loading") return;

        if (sessionStatus === "unauthenticated") {
            setLoadError("You must be logged in to edit your profile.");
            setLoading(false);
            return;
        }

        let active = true;

        async function fetchCurrentUser() {
            try {
                setLoading(true);
                setLoadError("");

                const response =
                    await axios.get<CurrentUserResponse>(
                        "/api/user/current-user",
                        {
                            headers: {
                                "Cache-Control": "no-cache",
                            },
                        }
                    );

                if (!response.data.success) {
                    throw new Error(
                        response.data.message || "Unable to fetch profile."
                    );
                }

                const user = response.data.data.user;

                if (!active) return;

                setCurrentUser(user);

                reset({
                    name: user.name,
                    username: user.username,
                    bio: user.bio ?? "",
                });

                setAvatarFiles(
                    user.avatar
                        ? [
                            {
                                url: user.avatar.url,
                                fileId: user.avatar.fileId,
                                type: "image",
                            },
                        ]
                        : []
                );
            } catch (error) {
                console.error("Fetch current user error:", error);

                if (!active) return;

                setLoadError(
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Unable to fetch your profile."
                        : error instanceof Error
                            ? error.message
                            : "Something went wrong."
                );
            } finally {
                if (active) setLoading(false);
            }
        }

        fetchCurrentUser();

        return () => {
            active = false;
        };
    }, [sessionStatus, reset]);


    // --------------------------------------------------
    // Username availability with debounce
    // --------------------------------------------------

    useEffect(() => {
        if (!currentUser) return;

        const normalizedUsername = username.trim().toLowerCase();

        if (normalizedUsername === currentUser.username) {
            setUsernameStatus("idle");
            setUsernameMessage("");
            return;
        }

        const validation =
            editProfileFormSchema.shape.username.safeParse(
                normalizedUsername
            );

        if (!validation.success) {
            setUsernameStatus("idle");
            setUsernameMessage("");
            return;
        }

        const controller = new AbortController();

        setUsernameStatus("checking");
        setUsernameMessage("Checking username availability...");

        const timeout = setTimeout(async () => {
            try {
                const response = await axios.get(
                    "/api/user/check-username",
                    {
                        params: {
                            username: normalizedUsername,
                        },
                        signal: controller.signal,
                    }
                );

                if (controller.signal.aborted) return;

                const available =
                    response.data.success &&
                    response.data.data?.available === true;

                setUsernameStatus(available ? "available" : "taken");

                setUsernameMessage(
                    available
                        ? "Username is available."
                        : response.data.message || "Username is already taken."
                );
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    axios.isCancel(error)
                ) {
                    return;
                }

                console.error("Username check error:", error);

                setUsernameStatus("error");
                setUsernameMessage(
                    "Unable to check username. Please try again."
                );
            }
        }, 500);

        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [username, currentUser]);

    // --------------------------------------------------
    // Avatar handling
    // --------------------------------------------------

    const handleAvatarChange = useCallback(
        (files: UploadedFile[]) => {
            setAvatarFiles(files);

            const originalFileId = currentUser?.avatar?.fileId;

            files.forEach((file) => {
                if (file.fileId !== originalFileId) {
                    pendingAvatarUploadsRef.current.add(file.fileId);
                }
            });
        },
        [currentUser]
    );

    const cleanupPendingAvatarUploads = useCallback(
        async (preserveFileId?: string) => {
            const fileIds = Array.from(
                pendingAvatarUploadsRef.current
            ).filter((id) => id !== preserveFileId);

            if (fileIds.length === 0) return;

            const results = await Promise.allSettled(
                fileIds.map((fileId) =>
                    axios.delete("/api/upload/delete", {
                        data: { fileId },
                    })
                )
            );

            let failedCount = 0;

            results.forEach((result, index) => {
                if (result.status === "fulfilled") {
                    pendingAvatarUploadsRef.current.delete(fileIds[index]);
                } else {
                    failedCount++;
                    console.error(
                        "Failed to delete temporary avatar:",
                        fileIds[index],
                        result.reason
                    );
                }
            });

            if (failedCount > 0) {
                toast.add({
                    title: "Some temporary images could not be deleted.",
                    description: "Please try again later.",
                });
            }
        },
        []
    );

    useEffect(() => {
        onDiscardCleanupReady?.(
            () => cleanupPendingAvatarUploads()
        );

        return () => {
            onDiscardCleanupReady?.(null);
        };
    }, [onDiscardCleanupReady, cleanupPendingAvatarUploads]);

    const initialAvatarFiles = useMemo<UploadedFile[]>(
        () =>
            currentUser?.avatar
                ? [
                    {
                        url: currentUser.avatar.url,
                        fileId: currentUser.avatar.fileId,
                        type: "image",
                    },
                ]
                : [],
        [currentUser]
    );

    const avatarChanged =
        !!currentUser &&
        (avatarFiles[0]?.fileId ?? null) !==
        (currentUser.avatar?.fileId ?? null);

    // --------------------------------------------------
    // Check whether anything changed
    // --------------------------------------------------

    const hasChanges = useMemo(() => {
        if (!currentUser) return false;

        return (
            name.trim() !== currentUser.name ||
            username.trim().toLowerCase() !== currentUser.username ||
            bio !== (currentUser.bio ?? "") ||
            avatarChanged
        );
    }, [currentUser, name, username, bio, avatarChanged]);

    useEffect(() => {
        onHasChangesChange?.(hasChanges);
    }, [hasChanges, onHasChangesChange]);

    const usernameChanged =
        !!currentUser &&
        username.trim().toLowerCase() !== currentUser.username;

    const usernameValid =
        !usernameChanged || usernameStatus === "available";

    // --------------------------------------------------
    // Submit
    // --------------------------------------------------

    const onSubmit = async (values: EditProfileFormValues) => {
        if (!currentUser || !hasChanges || !usernameValid || avatarBusy) {
            return;
        }

        const payload: {
            name?: string;
            username?: string;
            bio?: string;
            avatar?: { url: string; fileId: string } | null;
        } = {};

        if (values.name.trim() !== currentUser.name) {
            payload.name = values.name.trim();
        }

        const normalizedUsername = values.username.trim().toLowerCase();

        if (normalizedUsername !== currentUser.username) {
            payload.username = normalizedUsername;
        }

        if (values.bio !== (currentUser.bio ?? "")) {
            payload.bio = values.bio;
        }

        if (avatarChanged) {
            payload.avatar = avatarFiles[0]
                ? {
                    url: avatarFiles[0].url,
                    fileId: avatarFiles[0].fileId,
                }
                : null;
        }

        try {
            const response = await axios.patch(
                `/api/user/edit/${currentUser.id}`,
                payload
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to update profile."
                );
            }

            // Delete temporary uploads that were replaced before saving.
            // Preserve the avatar that was successfully saved.
            await cleanupPendingAvatarUploads(avatarFiles[0]?.fileId);

            // The remaining pending avatar is now permanently saved.
            if (avatarFiles[0]) {
                pendingAvatarUploadsRef.current.delete(
                    avatarFiles[0].fileId
                );
            }

            const updatedUser: UpdatedProfile =
                response.data.data.user;

            setCurrentUser((previous) =>
                previous
                    ? {
                        ...previous,
                        name: updatedUser.name,
                        username: updatedUser.username,
                        bio: updatedUser.bio,
                        avatar: updatedUser.avatar
                            ? {
                                url: updatedUser.avatar,
                                fileId:
                                    avatarFiles[0]?.fileId ?? "",
                            }
                            : null,
                    }
                    : previous
            );

            reset({
                name: updatedUser.name,
                username: updatedUser.username,
                bio: updatedUser.bio,
            });

            setAvatarFiles(
                updatedUser.avatar && avatarFiles[0]
                    ? [avatarFiles[0]]
                    : []
            );

            setUsernameStatus("idle");
            setUsernameMessage("");

            onProfileUpdated?.(updatedUser);

            toast.add({
                title: "Profile updated successfully.",
            });
        } catch (error) {
            console.error("Update profile error:", error);

            toast.add({
                title: "Profile update failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message ||
                    "Something went wrong."
                    : error instanceof Error
                        ? error.message
                        : "Unable to update profile.",
            });
        }
    };

    // --------------------------------------------------
    // Loading and error states
    // --------------------------------------------------

    if (loading) {
        return (
            <div className="flex min-h-60 items-center justify-center">
                <Loader2 className="size-7 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (loadError || !currentUser) {
        return (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
                <p className="text-sm text-red-500">
                    {loadError || "Unable to load your profile."}
                </p>

                <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.location.reload()}
                >
                    Try again
                </Button>
            </div>
        );
    }

    // --------------------------------------------------
    // UI
    // --------------------------------------------------

    return (
        <form
            id={formId}
            onSubmit={handleSubmit(onSubmit)}
            className="w-full space-y-6"
        >
            {/* Heading */}
            <div className="space-y-2 text-center">
                <h2 className="text-2xl font-bold tracking-tight">
                    Edit Profile
                </h2>

                <p className="text-sm text-muted-foreground">
                    Update your personal information and profile picture.
                </p>
            </div>

            {/* Name */}
            <div className="space-y-2">
                <label
                    htmlFor="edit-name"
                    className="text-sm font-medium"
                >
                    Name
                </label>

                <Input
                    id="edit-name"
                    maxLength={50}
                    placeholder="Your name"
                    {...register("name")}
                />

                {errors.name && (
                    <p className="text-sm text-red-500">
                        {errors.name.message}
                    </p>
                )}
            </div>

            {/* Username */}
            <div className="space-y-2">
                <label
                    htmlFor="edit-username"
                    className="text-sm font-medium"
                >
                    Username
                </label>

                <Input
                    id="edit-username"
                    maxLength={10}
                    placeholder="username"
                    value={username}
                    onChange={(event) => {
                        setValue(
                            "username",
                            event.target.value.toLowerCase(),
                            {
                                shouldDirty: true,
                                shouldValidate: true,
                            }
                        );
                    }}
                />

                {errors.username && (
                    <p className="text-sm text-red-500">
                        {errors.username.message}
                    </p>
                )}

                {!errors.username && usernameMessage && (
                    <p
                        className={`text-sm ${usernameStatus === "available"
                            ? "text-green-600"
                            : usernameStatus === "checking"
                                ? "text-muted-foreground"
                                : "text-red-500"
                            }`}
                    >
                        {usernameMessage}
                    </p>
                )}
            </div>

            {/* Bio */}
            <div className="space-y-2">
                <label
                    htmlFor="edit-bio"
                    className="text-sm font-medium"
                >
                    Bio
                </label>

                <Textarea
                    id="edit-bio"
                    maxLength={160}
                    rows={4}
                    placeholder="Write something about yourself..."
                    {...register("bio")}
                />

                <div className="flex items-center justify-between gap-3">
                    {errors.bio ? (
                        <p className="text-sm text-red-500">
                            {errors.bio.message}
                        </p>
                    ) : (
                        <span />
                    )}

                    <span className="text-xs text-muted-foreground">
                        {bio.length}/160
                    </span>
                </div>
            </div>

            {/* Avatar */}
            <div className="space-y-2">
                <label className="text-sm font-medium">
                    Profile picture
                </label>

                <FileUpload
                    type="image"
                    maxFiles={1}
                    initialFiles={initialAvatarFiles}
                    replaceExisting
                    deleteFromStorage={false}
                    onChange={handleAvatarChange}
                    onBusyChange={setAvatarBusy}
                />
            </div>

            {/* Submit */}
            <div className="pt-2">
                <Button
                    type="submit"
                    disabled={
                        !hasChanges ||
                        !isValid ||
                        !usernameValid ||
                        avatarBusy ||
                        isSubmitting
                    }
                    className="h-11 w-full bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                >
                    {isSubmitting ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : (
                        <Save className="mr-2 size-4" />
                    )}

                    {isSubmitting ? "Saving..." : "Save Changes"}
                </Button>
            </div>
        </form>
    );
}