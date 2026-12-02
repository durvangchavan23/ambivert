"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { Images, Bird, Loader2, RefreshCw } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import PlaylistPostContainer from "@/components/Post/PlaylistPostContainer";
import PlaylistTweetContainer from "@/components/Tweet/PlaylistTweetContainer";

import type { PostResult } from "@/components/Post/PostCard";
import type { TweetResult } from "@/components/Tweet/TweetCard";

import { Button } from "@/components/ui/button";

type PlaylistResponse = {
    success: boolean;
    message: string;
    data: {
        playlist: {
            id: string;
            name: string;
            isDefault: boolean;
        };
    };
};

type ActiveTab = "posts" | "tweets";

type PlaylistPageProps = {
    playlistId: string;
};

export default function PlaylistPageClient({
    playlistId,
}: PlaylistPageProps) {

    const [playlistName, setPlaylistName] = useState("");
    const [playlistLoading, setPlaylistLoading] = useState(true);
    const [playlistError, setPlaylistError] = useState("");

    const [activeTab, setActiveTab] = useState<ActiveTab>("posts");

    // Posts state
    const [posts, setPosts] = useState<PostResult[]>([]);
    const [postHasMore, setPostHasMore] = useState(false);
    const [postNextCursor, setPostNextCursor] = useState<string | null>(null);
    const [postsFetched, setPostsFetched] = useState(false);

    // Tweets state
    const [tweets, setTweets] = useState<TweetResult[]>([]);
    const [tweetHasMore, setTweetHasMore] = useState(false);
    const [tweetNextCursor, setTweetNextCursor] = useState<string | null>(null);
    const [tweetsFetched, setTweetsFetched] = useState(false);

    // Fetch playlist details and reset content when playlist changes
    useEffect(() => {
        const controller = new AbortController();

        setPlaylistName("");
        setPlaylistError("");
        setPlaylistLoading(true);

        setActiveTab("posts");

        setPosts([]);
        setPostHasMore(false);
        setPostNextCursor(null);
        setPostsFetched(false);

        setTweets([]);
        setTweetHasMore(false);
        setTweetNextCursor(null);
        setTweetsFetched(false);

        const fetchPlaylist = async () => {
            try {
                const response = await axios.get<PlaylistResponse>(
                    `/api/playlist/${playlistId}`,
                    { signal: controller.signal }
                );

                setPlaylistName(response.data.data.playlist.name);
            } catch (error) {
                if (controller.signal.aborted) return;

                const message = axios.isAxiosError(error)
                    ? error.response?.data?.message
                    : null;

                setPlaylistError(message || "Unable to fetch playlist.");
            } finally {
                if (!controller.signal.aborted) {
                    setPlaylistLoading(false);
                }
            }
        };

        fetchPlaylist();

        return () => controller.abort();
    }, [playlistId]);

    if (playlistLoading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <Loader2 className="size-7 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (playlistError) {
        return (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 px-4 text-center">
                <p className="text-sm text-muted-foreground">
                    {playlistError}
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

    return (
        <main className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-5 sm:py-8">
            {/* Playlist heading */}
            <h1 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
                {playlistName} Playlist
            </h1>

            {/* Posts and Tweets tabs */}
            <div className="mt-6 flex items-center justify-center gap-3">
                <Button
                    variant={activeTab === "posts" ? "default" : "outline"}
                    onClick={() => setActiveTab("posts")}
                    className="min-w-28 gap-2"
                >
                    <Images className="size-4" />
                    Posts
                </Button>

                <Button
                    variant={activeTab === "tweets" ? "default" : "outline"}
                    onClick={() => setActiveTab("tweets")}
                    className="min-w-28 gap-2"
                >
                    <Bird className="size-4" />
                    Tweets
                </Button>
            </div>

            {/* Playlist content */}
            <div className="mt-5">
                {activeTab === "posts" ? (
                    <PlaylistPostContainer
                        playlistId={playlistId}
                        posts={posts}
                        setPosts={setPosts}
                        hasMore={postHasMore}
                        setHasMore={setPostHasMore}
                        nextCursor={postNextCursor}
                        setNextCursor={setPostNextCursor}
                        isFetched={postsFetched}
                        setIsFetched={setPostsFetched}
                    />
                ) : (
                    <PlaylistTweetContainer
                        playlistId={playlistId}
                        tweets={tweets}
                        setTweets={setTweets}
                        hasMore={tweetHasMore}
                        setHasMore={setTweetHasMore}
                        nextCursor={tweetNextCursor}
                        setNextCursor={setTweetNextCursor}
                        isFetched={tweetsFetched}
                        setIsFetched={setTweetsFetched}
                    />
                )}
            </div>
        </main>
    );
}