"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";

import PostUpdateCard from "./PostUpdateCard";
import { PostResult } from "./PostCard";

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

export type UpdatedPost = {
    id: string;
    caption: string;
    assets: {
        images: string[];
        video: string | null;
        thumbnail: string | null;
    };
    updatedAt: string;
};

type PostUpdateDialogProps = {
    open: boolean;
    post: PostResult | null;
    onClose: () => void;
    onUpdated: (post: UpdatedPost) => void;
};

export default function PostUpdateDialog({
    open,
    post,
    onClose,
    onUpdated,
}: PostUpdateDialogProps) {
    const [isDirty, setIsDirty] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

    // Reset dialog state when opening a different post.
    useEffect(() => {
        if (open) {
            setIsDirty(false);
            setIsBusy(false);
            setDiscardDialogOpen(false);
        }
    }, [open, post?.id]);

    // Handle close requests.
    const handleCloseRequest = useCallback(() => {
        if (isBusy) return;

        if (isDirty) {
            setDiscardDialogOpen(true);
            return;
        }

        onClose();
    }, [isBusy, isDirty, onClose]);

    // Discard changes and close.
    const handleDiscard = useCallback(() => {
        setDiscardDialogOpen(false);
        setIsDirty(false);
        onClose();
    }, [onClose]);

    // Handle successful update.
    const handleUpdated = useCallback(
        (updatedPost: UpdatedPost) => {
            setIsDirty(false);
            onUpdated(updatedPost);
        },
        [onUpdated]
    );

    if (!post) return null;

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
                    className="z-[10002] max-h-[90dvh] max-w-xl overflow-y-auto border border-border bg-white p-0 shadow-2xl sm:max-w-xl dark:bg-neutral-950"
                    showCloseButton={false}
                >
                    {/* Close button */}
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isBusy}
                        onClick={handleCloseRequest}
                        className="absolute left-3 top-3 z-10 size-8 rounded-full"
                        aria-label="Close update dialog"
                    >
                        <X className="size-5" />
                    </Button>

                    <DialogTitle className="sr-only">
                        Update Post
                    </DialogTitle>

                    <DialogDescription className="sr-only">
                        Edit your post caption and media.
                    </DialogDescription>

                    {/* Update form */}
                    <PostUpdateCard
                        key={post.id}
                        postId={post.id}
                        onUpdated={handleUpdated}
                        onCancel={handleCloseRequest}
                        onDirtyChange={setIsDirty}
                        onBusyChange={setIsBusy}
                    />
                </DialogContent>
            </Dialog>

            {/* Discard confirmation */}
            <AlertDialog
                open={discardDialogOpen}
                onOpenChange={(open) => {
                    if (!isBusy) {
                        setDiscardDialogOpen(open);
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Discard changes?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            You have unsaved changes. Are you sure you want
                            to discard them?
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isBusy}>
                            Keep editing
                        </AlertDialogCancel>

                        <AlertDialogAction
                            disabled={isBusy}
                            onClick={(event) => {
                                event.preventDefault();
                                handleDiscard();
                            }}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Discard changes
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}