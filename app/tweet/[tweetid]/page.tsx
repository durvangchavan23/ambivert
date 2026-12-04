"use client";

import { useEffect, useState, Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft } from "lucide-react";

import TweetCard, { type TweetResult } from "@/components/Tweet/TweetCard";
import SingleTweetCard from "@/components/Tweet/SingleTweetCard";

function TweetDetailContent() {
    const { tweetid } = useParams<{ tweetid: string }>();

    const [tweet, setTweet] = useState<TweetResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        const fetchTweet = async () => {
            setLoading(true);
            setError("");

            try {
                const response = await axios.get(
                    `/api/tweet/${tweetid}`,
                    { signal: controller.signal }
                );

                if (!response.data.success) {
                    throw new Error(
                        response.data.message || "Unable to fetch tweet"
                    );
                }

                setTweet(response.data.data.tweet);
            } catch (error) {
                if (axios.isCancel(error)) return;

                setError(
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Unable to load this tweet."
                        : error instanceof Error
                            ? error.message
                            : "Something went wrong."
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        fetchTweet();

        return () => controller.abort();
    }, [tweetid]);

    return (
        <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-6">
            <Link
                href="/"
                className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft className="h-4 w-4" />
                Back
            </Link>

            <h1 className="mb-6 text-2xl font-bold">
                Tweet
            </h1>

            {loading ? (
                <div className="animate-pulse rounded-xl border border-border p-5">
                    <div className="mb-5 flex items-center gap-3">
                        <div className="h-11 w-11 rounded-full bg-muted" />
                        <div className="space-y-2">
                            <div className="h-3 w-28 rounded bg-muted" />
                            <div className="h-3 w-20 rounded bg-muted" />
                        </div>
                    </div>

                    <div className="h-20 rounded-lg bg-muted" />
                    <div className="mt-5 h-48 rounded-lg bg-muted" />
                </div>
            ) : error ? (
                <div className="rounded-xl border border-border p-8 text-center">
                    <p className="font-medium">{error}</p>
                </div>
            ) : tweet ? (
                <SingleTweetCard
                    key={tweet.id}
                    tweet={tweet}
                />
            ) : (
                <div className="rounded-xl border border-border p-8 text-center">
                    <p className="font-medium">
                        This tweet is no longer available.
                    </p>
                </div>
            )}
        </main>
    );
}

export default function TweetDetailPage() {
    return (
        <Suspense
            fallback={
                <div className="mx-auto min-h-screen w-full max-w-3xl px-4 py-6">
                    <div className="animate-pulse rounded-xl border border-border p-5">
                        <div className="h-5 w-32 rounded bg-muted" />
                        <div className="mt-6 h-64 rounded-lg bg-muted" />
                    </div>
                </div>
            }
        >
            <TweetDetailContent />
        </Suspense>
    );
}