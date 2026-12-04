"use client";

import { useState } from "react";
import axios from "axios";
import {
    Bookmark,
    Loader2,
    Pencil,
    Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "../ui/toast";
import type { UpdatedProfile } from "@/components/Edit/EditProfileCard";
import EditProfileDialog from "@/components/Edit/EditProfileDialog";
import { useRouter } from "next/navigation";

type ProfileUser = {
    id: string;
    username: string;
    name: string;
    bio: string;
    avatar: string | null;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    defaultPlaylistId: string | null;
};

type UserProfileInfoProps = {
    user: ProfileUser;
    isOwnProfile: boolean;
    isLoggedIn: boolean;
    onFollowChange: (isFollowing: boolean) => void;
    onProfileUpdated: (user: UpdatedProfile) => void;
};

const DEFAULT_AVATAR =
    "https://upload.wikimedia.org/wikipedia/commons/0/03/Twitter_default_profile_400x400.png";

export default function UserProfileInfo({
    user,
    isOwnProfile,
    isLoggedIn,
    onFollowChange,
    onProfileUpdated,
}: UserProfileInfoProps) {
    const [followLoading, setFollowLoading] = useState(false);
    const [editProfileOpen, setEditProfileOpen] = useState(false);

    const router = useRouter();

    const handleFollow = async () => {
        if (followLoading) return;

        try {
            setFollowLoading(true);

            const response = await axios.post(
                `/api/follow/toggle/${user.id}`
            );

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to update follow status."
                );
            }

            const newIsFollowing =
                response.data.data.isFollowing as boolean;

            onFollowChange(newIsFollowing);

            toast.add({
                title: newIsFollowing
                    ? "You are now following this user."
                    : "You unfollowed this user.",
            });
        } catch (error) {
            console.error("Follow toggle error:", error);

            toast.add({
                title: "Follow update failed",
                description: axios.isAxiosError(error)
                    ? error.response?.data?.message || "Something went wrong."
                    : "Unable to update follow status.",
            });
        } finally {
            setFollowLoading(false);
        }
    };

    return (
        <section className="w-full space-y-6">
            {/* Profile information */}
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                {/* Avatar */}
                <img
                    src={user.avatar || DEFAULT_AVATAR}
                    alt={`${user.username}'s avatar`}
                    className="size-24 shrink-0 rounded-full border object-cover sm:size-28"
                />

                {/* Details */}
                <div className="w-full min-w-0 flex-1 space-y-3">
                    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 text-center sm:text-left">
                            <h1 className="break-words text-2xl font-bold">
                                {user.name}
                            </h1>

                            <p className="text-sm text-muted-foreground">
                                @{user.username}
                            </p>
                        </div>

                        {/* Profile actions */}
                        {isOwnProfile ? (
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setEditProfileOpen(true)}
                                >
                                    <Pencil className="mr-2 size-4" />
                                    Edit Profile
                                </Button>

                                {user.defaultPlaylistId && (
                                    <Button
                                        variant="outline"
                                        onClick={() => router.push(`/playlist/${user.defaultPlaylistId}`)}
                                    >
                                        <Bookmark className="mr-2 h-4 w-4" />
                                        Saved
                                    </Button>
                                )}
                            </div>
                        ) : (
                            isLoggedIn && (
                                <Button
                                    onClick={handleFollow}
                                    disabled={followLoading}
                                    variant={user.isFollowing ? "outline" : "default"}
                                    size="sm"
                                    className={"bg-black dark:bg-white text-white dark:text-black cursor-pointer font-bold"}
                                >
                                    {followLoading ? (
                                        <Loader2 className="mr-2 size-4 animate-spin" />
                                    ) : null}

                                    {user.isFollowing ? "Following" : "Follow"}
                                </Button>
                            )
                        )}
                    </div>

                    {/* Followers and following */}
                    <div className="flex flex-wrap items-center justify-center gap-5 text-sm sm:justify-start">
                        <div>
                            <span className="font-semibold">
                                {user.followersCount}
                            </span>{" "}
                            <span className="text-muted-foreground">
                                Followers
                            </span>
                        </div>

                        <div>
                            <span className="font-semibold">
                                {user.followingCount}
                            </span>{" "}
                            <span className="text-muted-foreground">
                                Following
                            </span>
                        </div>
                    </div>

                    {/* Bio */}
                    {user.bio && (
                        <p className="whitespace-pre-wrap break-words text-sm">
                            {user.bio}
                        </p>
                    )}
                </div>
            </div>

            {/* Visitor view — only on own profile */}
            {isOwnProfile && (
                <div className="rounded-xl border bg-muted/40 p-4">
                    <div className="flex items-start gap-3">
                        <Users className="mt-0.5 size-5 shrink-0 text-muted-foreground" />

                        <div>
                            <h2 className="text-sm font-semibold">
                                Visitor View
                            </h2>

                            <p className="mt-1 text-sm text-muted-foreground">
                                This is your profile. Visitors can see your
                                profile information and public content.
                            </p>
                        </div>
                    </div>
                </div>
            )}
            <EditProfileDialog
                open={editProfileOpen}
                onOpenChange={setEditProfileOpen}
                onProfileUpdated={onProfileUpdated}
            />
        </section>
    );
}