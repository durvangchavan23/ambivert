export function PostSkeleton() {
    return (
        <div className="w-full animate-pulse rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-neutral-200 dark:bg-neutral-800" />

                <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 rounded bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-3 w-20 rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>
            </div>

            <div className="mt-5 space-y-2">
                <div className="h-3 w-full rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="h-3 w-3/4 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>

            <div className="mt-4 h-80 w-full rounded-lg bg-neutral-200 dark:bg-neutral-800" />

            <div className="mt-4 flex gap-6">
                <div className="h-5 w-12 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="h-5 w-12 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>
        </div>
    );
}