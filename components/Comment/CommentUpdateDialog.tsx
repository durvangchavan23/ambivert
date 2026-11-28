"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";

import CommentUpdate from "@/components/Comment/CommentUpdate";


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
import { CommentResult } from "./AllCommentCard";

type CommentUpdateDialogProps = {
    open: boolean;
    comment: CommentResult | null;
    onClose: () => void;
    onUpdated: (comment: CommentResult) => void;
};

export default function CommentUpdateDialog({
    open,
    comment,
    onClose,
    onUpdated,
}: CommentUpdateDialogProps) {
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

    const handleUpdated = (updatedComment: CommentResult) => {
        setIsDirty(false);
        onUpdated(updatedComment);
        onClose();
    };

    useEffect(() => {
        if (open) {
            setIsDirty(false);
            setIsBusy(false);
            setDiscardDialogOpen(false);
        }
    }, [open, comment?.id]);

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
                    showCloseButton={false}
                    className="max-h-[90dvh] max-w-xl overflow-y-auto border border-border bg-background p-0 shadow-2xl sm:max-w-xl"
                >
                    <DialogTitle className="sr-only">
                        Update Comment
                    </DialogTitle>

                    <DialogDescription className="sr-only">
                        Edit your comment text and image.
                    </DialogDescription>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isBusy}
                        onClick={handleCloseRequest}
                        aria-label="Close update dialog"
                        className="absolute right-3 top-3 z-20 cursor-pointer"
                    >
                        <X className="size-5 cursor-pointer" />
                    </Button>

                    {comment && (
                        <CommentUpdate
                            key={comment.id}
                            comment={comment}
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