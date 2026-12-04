"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";

import TweetUpdate from "@/components/Tweet/TweetUpdate";
import type { TweetResult } from "@/components/Tweet/TweetCard";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";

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

export type UpdatedTweet = {
    id: string;
    content: string;
    media: {
        type: "image" | "video";
        url: string;
    } | null;
    updatedAt: string;
};

type TweetUpdateDialogProps = {
    open: boolean;
    tweet: TweetResult | null;
    onClose: () => void;
    onUpdated: (tweet: UpdatedTweet) => void;
};

export default function TweetUpdateDialog({
    open,
    tweet,
    onClose,
    onUpdated,
}: TweetUpdateDialogProps) {
    const [isDirty, setIsDirty] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

    const handleCloseRequest = useCallback(() => {
        if (isBusy) return;

        if (isDirty) {
            setDiscardDialogOpen(true);
            return;
        }

        onClose();
    }, [isBusy, isDirty, onClose]);

    const handleDiscard = () => {
        setDiscardDialogOpen(false);
        setIsDirty(false);
        onClose();
    };

    const handleUpdated = (updatedTweet: UpdatedTweet) => {
        setIsDirty(false);
        onUpdated(updatedTweet);
        onClose();
    };

    useEffect(() => {
        if (open) {
            setIsDirty(false);
            setIsBusy(false);
            setDiscardDialogOpen(false);
        }
    }, [open, tweet?.id]);

    return (
        <>
            <Dialog
                open={open}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) {
                        handleCloseRequest();
                    }
                }}
            >
                <DialogContent
                    overlayClassName="z-[10000]"
                    className="z-[10002] isolate max-h-[90dvh] max-w-xl overflow-y-auto border border-neutral-300 !bg-white p-0 opacity-100 shadow-2xl dark:border-neutral-700 dark:!bg-neutral-900 sm:max-w-xl"
                    showCloseButton={false}
                >
                    <DialogTitle className="sr-only">
                        Update Tweet
                    </DialogTitle>

                    <DialogDescription className="sr-only">
                        Edit your tweet content and media.
                    </DialogDescription>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isBusy}
                        onClick={handleCloseRequest}
                        aria-label="Close update dialog"
                        className="absolute left-3 top-3 z-20 cursor-pointer"
                    >
                        <X className="size-5 font-bold cursor-pointer" />
                    </Button>

                    {tweet && (
                        <TweetUpdate
                            key={tweet.id}
                            tweet={tweet}
                            onUpdated={handleUpdated}
                            onCancel={handleCloseRequest}
                            onDirtyChange={setIsDirty}
                            onBusyChange={setIsBusy}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <AlertDialog
                open={discardDialogOpen}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) {
                        setDiscardDialogOpen(false);
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Discard your changes?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            You have unsaved changes. Are you sure you want
                            to close the editor and discard them?
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            Keep Editing
                        </AlertDialogCancel>

                        <AlertDialogAction
                            onClick={handleDiscard}
                            className="bg-red-600 text-white hover:bg-red-700"
                        >
                            Discard Changes
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}