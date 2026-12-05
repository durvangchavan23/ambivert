"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import AllCommentsCard from "./AllCommentCard";

type AllCommentsDialogProps = {
    contentType: "tweet" | "post";
    contentId: string;
    onClose: () => void;
    onCommentsCountChange: (change: 1 | -1) => void;
};

export default function AllCommentsDialog({
    contentType,
    contentId,
    onClose,
    onCommentsCountChange,
}: AllCommentsDialogProps) {
    const [mounted, setMounted] = useState(false);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        setMounted(true);

        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = "hidden";

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onCloseRef.current();
            }
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    if (!mounted) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            {/* Close button outside the card */}
            <button
                type="button"
                onClick={onClose}
                aria-label="Close comments"
                className="fixed right-4 top-4 z-[10001] rounded-full bg-background p-2 text-foreground shadow-lg transition-colors hover:bg-muted sm:right-6 sm:top-6"
            >
                <X className="h-5 w-5" />
            </button>

            {/* Comments card */}
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="comments-title"
                className="relative z-[10000] isolate flex h-[92dvh] max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border !bg-white text-black shadow-2xl dark:!bg-neutral-950 dark:text-white sm:h-[85dvh] sm:max-h-[85dvh]"
            >
                {/* Header */}
                <div className="shrink-0 border-b border-border px-4 py-3">
                    <h2
                        id="comments-title"
                        className="text-center font-semibold"
                    >
                        Comments
                    </h2>
                </div>

                {/* Comments content */}
                <div className="min-h-0 flex-1">
                    <AllCommentsCard
                        contentType={contentType}
                        contentId={contentId}
                        onCommentsCountChange={onCommentsCountChange}
                    />
                </div>
            </div>
        </div>,
        document.body
    );
}