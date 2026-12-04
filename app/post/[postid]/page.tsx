"use client";

import { Suspense, useEffect, useState } from "react";import { useParams } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import PostCard, { type PostResult } from "@/components/Post/PostCard";
import SinglePostCard from "@/components/Post/SinglePostCard";

function PostDetailContent() {
    const { postid } = useParams<{ postid: string }>();

    const [post, setPost] = useState<PostResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        const fetchPost = async () => {
            setLoading(true);
            setError("");

            try {
                const response = await axios.get(
                    `/api/post/${postid}`,
                    { signal: controller.signal }
                );

                if (!response.data.success) {
                    throw new Error(
                        response.data.message || "Unable to fetch post"
                    );
                }

                setPost(response.data.data.post);
            } catch (error) {
                if (axios.isCancel(error)) return;

                setError(
                    axios.isAxiosError(error)
                        ? error.response?.data?.message ||
                        "Unable to load this post."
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

        fetchPost();

        return () => controller.abort();
    }, [postid]);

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
                Post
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

                    <div className="h-64 rounded-lg bg-muted" />

                    <div className="mt-5 h-4 w-32 rounded bg-muted" />
                </div>
            ) : error ? (
                <div className="rounded-xl border border-border p-8 text-center">
                    <p className="font-medium">{error}</p>
                </div>
            ) : post ? (
                <SinglePostCard
                    key={post.id}
                    post={post}
                />
            ) : (
                <div className="rounded-xl border border-border p-8 text-center">
                    <p className="font-medium">
                        This post is no longer available.
                    </p>
                </div>
            )}
        </main>
    );
}

export default function PostDetailPage() {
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
            <PostDetailContent />
        </Suspense>
    );
}