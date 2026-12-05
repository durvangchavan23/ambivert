export default function TweetSkeleton() {
    return (
        <div className="w-full animate-pulse rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="h-11 w-11 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-800" />

                    <div className="space-y-2">
                        <div className="h-3 w-24 rounded bg-neutral-200 dark:bg-neutral-800" />
                        <div className="h-2.5 w-16 rounded bg-neutral-200 dark:bg-neutral-800" />
                    </div>
                </div>

                {/* Delete / Edit */}
                <div className="flex shrink-0 gap-2">
                    <div className="h-8 w-16 rounded-md bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-8 w-14 rounded-md bg-neutral-200 dark:bg-neutral-800" />
                </div>
            </div>

            {/* Tweet Content */}
            <div className="mt-4 space-y-2">
                <div className="h-3 w-4/5 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="h-3 w-2/5 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>

            {/* Square Media */}
            <div className="mt-4 flex justify-center">
                <div className="aspect-square w-full max-w-[400px] rounded-xl bg-neutral-200 dark:bg-neutral-800" />
            </div>

            {/* Engagement Actions */}
            <div className="mt-5 flex items-end gap-8">
                <div className="flex flex-col items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-2.5 w-4 rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>

                <div className="flex flex-col items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-2.5 w-4 rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>

                <div className="ml-auto">
                    <div className="h-6 w-6 rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>
            </div>
        </div>
    );
}