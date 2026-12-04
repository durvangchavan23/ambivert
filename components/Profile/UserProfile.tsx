"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";
import { Loader2, RefreshCw, Bird } from "lucide-react";
import { Button } from "@/components/ui/button";

import UserProfileInfo from "@/components/Profile/UserProfileInfo";
import UserPostContainer from "@/components/Profile/UserPostContainer";
import UserTweetContainer from "@/components/Profile/UserTweetContainer";

import type { PostResult } from "@/components/Post/PostCard";
import type { TweetResult } from "@/components/Tweet/TweetCard";

const DEFAULT_AVATAR =
    "https://upload.wikimedia.org/wikipedia/commons/0/03/Twitter_default_profile_400x400.png";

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

type ProfileResponse = {
    success: boolean;
    message: string;
    data: {
        user: ProfileUser;
        posts: PostResult[];
        postsNextCursor: string | null;
        hasMorePosts: boolean;
    };
};

type UserProfileProps = {
    userId: string;
};

type ProfileTab = "posts" | "tweets";

export default function UserProfile({ userId }: UserProfileProps) {
    const { data: session, status } = useSession();

    // Profile state
    const [profile, setProfile] = useState<ProfileUser | null>(null);
    const [profileLoading, setProfileLoading] = useState(true);
    const [profileError, setProfileError] = useState("");

    // Post state
    const [posts, setPosts] = useState<PostResult[]>([]);
    const [hasMorePosts, setHasMorePosts] = useState(false);
    const [postsNextCursor, setPostsNextCursor] = useState<string | null>(
        null
    );

    // Tweet state
    const [tweets, setTweets] = useState<TweetResult[]>([]);
    const [hasMoreTweets, setHasMoreTweets] = useState(false);
    const [tweetsNextCursor, setTweetsNextCursor] = useState<string | null>(
        null
    );
    const [tweetsFetched, setTweetsFetched] = useState(false);

    // Active tab
    const [activeTab, setActiveTab] = useState<ProfileTab>("posts");

    // Prevent outdated profile requests from updating state.
    const requestVersionRef = useRef(0);

    useEffect(() => {
        const requestVersion = ++requestVersionRef.current;

        const fetchProfile = async () => {
            setProfile(null);
            setProfileLoading(true);
            setProfileError("");

            // Reset profile-specific data.
            setPosts([]);
            setHasMorePosts(false);
            setPostsNextCursor(null);

            setTweets([]);
            setHasMoreTweets(false);
            setTweetsNextCursor(null);
            setTweetsFetched(false);

            setActiveTab("posts");

            try {
                const response = await axios.get<ProfileResponse>(
                    `/api/user/profile/${userId}`
                );

                if (requestVersion !== requestVersionRef.current) return;

                const data = response.data;

                if (!data.success) {
                    throw new Error(
                        data.message || "Unable to fetch profile."
                    );
                }

                setProfile({
                    ...data.data.user,
                    avatar: data.data.user.avatar || DEFAULT_AVATAR,
                });

                setPosts(data.data.posts);
                setHasMorePosts(data.data.hasMorePosts);
                setPostsNextCursor(data.data.postsNextCursor);
            } catch (error) {
                if (requestVersion !== requestVersionRef.current) return;

                const message = axios.isAxiosError(error)
                    ? error.response?.data?.message
                    : error instanceof Error
                        ? error.message
                        : null;

                console.error("Error fetching user profile:", error);

                setProfileError(
                    message || "Something went wrong while fetching profile."
                );
            } finally {
                if (requestVersion === requestVersionRef.current) {
                    setProfileLoading(false);
                }
            }
        };

        fetchProfile();

        return () => {
            requestVersionRef.current += 1;
        };
    }, [userId]);

    // Current logged-in user's profile?
    const isOwnProfile =
        !!session?.user?.id && session.user.id === userId;

    // Profile loading
    if (profileLoading || status === "loading") {
        return (
            <div className="flex min-h-[60vh] items-center justify-center">
                <Loader2 className="size-8 animate-spin text-muted-foreground" />
            </div>
        );
    }

    // Profile error
    if (profileError) {
        return (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 text-center">
                <p className="text-sm text-muted-foreground">
                    {profileError}
                </p>

                <Button
                    variant="outline"
                    onClick={() => window.location.reload()}
                >
                    <RefreshCw className="mr-2 size-4" />
                    Try again
                </Button>
            </div>
        );
    }

    // User not found
    if (!profile) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center px-4">
                <p className="text-muted-foreground">
                    User profile not found.
                </p>
            </div>
        );
    }

    return (
        <div className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-5 sm:py-8">

            {/* Profile information */}
            <UserProfileInfo
                user={profile}
                isOwnProfile={isOwnProfile}
                isLoggedIn={!!session?.user?.id}
                onFollowChange={(isFollowing) => {
                    setProfile((previous) => {
                        if (!previous || previous.isFollowing === isFollowing) {
                            return previous;
                        }

                        return {
                            ...previous,
                            isFollowing,
                            followersCount: Math.max(
                                0,
                                previous.followersCount + (isFollowing ? 1 : -1)
                            ),
                        };
                    });
                }}
                onProfileUpdated={(updatedUser) => {
                    setProfile((previous) => {
                        if (!previous) return previous;

                        return {
                            ...previous,
                            username: updatedUser.username,
                            name: updatedUser.name,
                            bio: updatedUser.bio,
                            avatar: updatedUser.avatar || DEFAULT_AVATAR,
                        };
                    });
                }}
            />

            {/* Posts / Tweets tabs */}
            <div className="mt-8">

                <div
                    role="tablist"
                    aria-label="Profile content"
                    className="flex w-full border-b"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "posts"}
                        onClick={() => setActiveTab("posts")}
                        className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-4 text-sm font-bold cursor-pointer transition-colors sm:text-base ${activeTab === "posts"
                            ? "border-foreground text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <span className="text-lg">▦</span>
                        Posts
                    </button>

                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "tweets"}
                        onClick={() => setActiveTab("tweets")}
                        className={`flex flex-1 items-center font-bold justify-center gap-2 cursor-pointer border-b-2 py-4 text-sm transition-colors sm:text-base ${activeTab === "tweets"
                            ? "border-foreground text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <Bird className="size-4 fill-current" />
                        Tweets
                    </button>
                </div>

                {/* Posts */}
                {activeTab === "posts" && (
                    <div
                        role="tabpanel"
                        className="pt-5"
                    >
                        <UserPostContainer
                            userId={userId}
                            posts={posts}
                            setPosts={setPosts}
                            hasMore={hasMorePosts}
                            setHasMore={setHasMorePosts}
                            nextCursor={postsNextCursor}
                            setNextCursor={setPostsNextCursor}
                        />
                    </div>
                )}

                {/* Tweets */}
                {activeTab === "tweets" && (
                    <div
                        role="tabpanel"
                        className="pt-5"
                    >
                        <UserTweetContainer
                            key={userId}
                            userId={userId}
                            tweets={tweets}
                            setTweets={setTweets}
                            hasMore={hasMoreTweets}
                            setHasMore={setHasMoreTweets}
                            nextCursor={tweetsNextCursor}
                            setNextCursor={setTweetsNextCursor}
                            isFetched={tweetsFetched}
                            setIsFetched={setTweetsFetched}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}