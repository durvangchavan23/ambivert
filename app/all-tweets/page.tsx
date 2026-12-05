"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import TweetUpdateDialog from "@/components/Tweet/TweetUpdateDialog";

import TweetCard, {
  type TweetResult,
} from "@/components/Tweet/TweetCard";

import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";
import TweetSkeleton from "@/components/Tweet/TweetSkeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/components/ui/toast";

type TweetsResponse = {
  success: boolean;
  message: string;
  data: {
    tweets: TweetResult[];
    nextCursor: string | null;
  };
};



function AllTweetsPage() {
  const [tweets, setTweets] = useState<TweetResult[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedTweet, setSelectedTweet] =
    useState<TweetResult | null>(null);

  const [deleting, setDeleting] = useState(false);

  const [editingTweet, setEditingTweet] = useState<TweetResult | null>(null);
  // const [isUpdateDirty, setIsUpdateDirty] = useState(false);
  // const [isUpdateBusy, setIsUpdateBusy] = useState(false);

  const handleTweetUpdated = (updatedTweet: {
    id: string;
    content: string;
    media: {
      type: "image" | "video";
      url: string;
    } | null;
    updatedAt: string;
  }) => {
    setTweets((previous) =>
      previous.map((tweet) =>
        tweet.id === updatedTweet.id
          ? {
            ...tweet,
            content: updatedTweet.content,
            media: updatedTweet.media,
          }
          : tweet
      )
    );
  };

  // Synchronize follow status across all fetched tweets by the same author.
  const handleFollowChange = useCallback(
    (userId: string, isFollowing: boolean) => {
      setTweets((previous) =>
        previous.map((tweet) =>
          tweet.author?.id === userId
            ? { ...tweet, isFollowing }
            : tweet
        )
      );
    },
    []
  );

  const handleDeleteTweet = async () => {
    if (!selectedTweet || deleting) return;

    setDeleting(true);

    try {
      const response = await axios.delete(
        `/api/tweet/delete/${selectedTweet.id}`
      );

      if (!response.data.success) {
        throw new Error(response.data.message);
      }

      setTweets((previous) =>
        previous.filter((tweet) => tweet.id !== selectedTweet.id)
      );

      toast.add({
        title: "Tweet deleted",
        description: "Your tweet was deleted successfully.",
        type: "success",
      });

      setSelectedTweet(null);
    } catch (error) {
      toast.add({
        title: "Delete failed",
        description: axios.isAxiosError(error)
          ? error.response?.data?.message || "Something went wrong"
          : error instanceof Error
            ? error.message
            : "Something went wrong",
        type: "error",
      });
    } finally {
      setDeleting(false);
    }
  };



  const loadingRef = useRef(false);

  const fetchTweets = useCallback(
    async (cursor?: string) => {
      if (loadingRef.current) return;

      loadingRef.current = true;
      setError(null);

      if (cursor) {
        setLoadingMore(true);
      } else {
        setInitialLoading(true);
      }

      try {
        const response = await axios.get<TweetsResponse>("/api/tweet", {
          params: {
            limit: 10,
            ...(cursor ? { cursor } : {}),
          },
        });

        if (!response.data.success) {
          throw new Error(response.data.message);
        }

        const { tweets: newTweets, nextCursor: newCursor } =
          response.data.data;

        setTweets((previous) =>
          cursor ? [...previous, ...newTweets] : newTweets
        );

        setNextCursor(newCursor);
      } catch (err) {
        setError(
          axios.isAxiosError(err)
            ? err.response?.data?.message || "Failed to fetch tweets"
            : err instanceof Error
              ? err.message
              : "Something went wrong"
        );
      } finally {
        loadingRef.current = false;
        setInitialLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  // Fetch initial tweets
  useEffect(() => {
    fetchTweets();
  }, [fetchTweets]);

  const handleLoadMore = () => {
    if (nextCursor && !loadingRef.current) {
      fetchTweets(nextCursor);
    }
  };


  // Initial fetch error
  if (error && tweets.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-muted-foreground">{error}</p>

        <Button onClick={() => fetchTweets()}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-background px-3 py-6 sm:px-5 sm:py-8">
      <div className="mx-auto w-full max-w-3xl">

        {/* Heading */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl text-center">
            All Tweets
          </h1>

          <p className="mt-1 text-sm text-muted-foreground text-center">
            Discover what the community is sharing.
          </p>
        </div>

        {/* Tweets */}
        {initialLoading ? (
          <div className="flex flex-col gap-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <TweetSkeleton key={index} />
            ))}
          </div>
        ) : tweets.length === 0 ? (
          <div className="rounded-xl border border-border bg-card px-4 py-12 text-center">
            <h2 className="text-lg font-semibold text-foreground">
              No tweets yet
            </h2>

            <p className="mt-2 text-sm text-muted-foreground">
              Be the first to share something with the community!
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {tweets.map((tweet) => (
              <TweetCard
                key={tweet.id}
                tweet={tweet}
                onDelete={setSelectedTweet}
                onEdit={setEditingTweet}
                onFollowChange={handleFollowChange}
              />
            ))}
          </div>
        )}

        {/* Load More / Pagination */}
        {nextCursor && (
          <div className="mt-8 flex flex-col items-center gap-3">
            <Button
              onClick={handleLoadMore}
              disabled={loadingMore}
              variant="outline"
              className="min-w-36"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading...
                </>
              ) : (
                "Load More"
              )}
            </Button>

            {error && (
              <div className="flex flex-col items-center gap-2">
                <p className="text-sm text-destructive">{error}</p>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLoadMore}
                >
                  Try Again
                </Button>
              </div>
            )}
          </div>
        )}

        {/* End of tweets */}
        {!nextCursor && tweets.length > 0 && (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            You've reached the end!
          </p>
        )}
      </div>
      <AlertDialog
        open={!!selectedTweet}
        onOpenChange={(open) => {
          if (!open && !deleting) setSelectedTweet(null);
        }}
      >
        <AlertDialogContent className="border border-neutral-300 bg-white opacity-100 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete this tweet?
            </AlertDialogTitle>

            <AlertDialogDescription>
              This action cannot be undone. Are you sure you want
              to permanently delete this tweet?
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                handleDeleteTweet();
              }}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <TweetUpdateDialog
        open={!!editingTweet}
        tweet={editingTweet}
        onClose={() => setEditingTweet(null)}
        onUpdated={handleTweetUpdated}
      />
    </main>
  );
}

export default AllTweetsPage;