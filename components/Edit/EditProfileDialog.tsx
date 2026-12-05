"use client";

import { useCallback, useRef, useState } from "react";

import {
    Dialog,
    DialogContent,
} from "@/components/ui/dialog";

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { Button } from "@/components/ui/button";

import EditProfileCard, {
    type UpdatedProfile,
} from "./EditProfileCard";

type EditProfileDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onProfileUpdated?: (user: UpdatedProfile) => void;
};

const EDIT_PROFILE_FORM_ID = "edit-profile-form";

export default function EditProfileDialog({
    open,
    onOpenChange,
    onProfileUpdated,
}: EditProfileDialogProps) {
    const [hasChanges, setHasChanges] = useState(false);
    const [showUnsavedAlert, setShowUnsavedAlert] = useState(false);

    const pendingSaveRef = useRef(false);

    const cleanupPendingUploadsRef = useRef<
        (() => Promise<void>) | null
    >(null);

    const handleCleanupReady = useCallback(
        (cleanup: (() => Promise<void>) | null) => {
            cleanupPendingUploadsRef.current = cleanup;
        },
        []
    );

    const handleHasChangesChange = useCallback((changed: boolean) => {
        setHasChanges(changed);
    }, []);

    const handleDialogOpenChange = (nextOpen: boolean) => {
        if (nextOpen) {
            onOpenChange(true);
            return;
        }

        if (hasChanges) {
            setShowUnsavedAlert(true);
            return;
        }

        onOpenChange(false);
    };

    const handleDiscardChanges = async () => {
        pendingSaveRef.current = false;

        try {
            await cleanupPendingUploadsRef.current?.();
        } finally {
            setShowUnsavedAlert(false);
            setHasChanges(false);
            onOpenChange(false);
        }
    };

    const handleSaveChanges = () => {
        pendingSaveRef.current = true;

        const form = document.getElementById(
            EDIT_PROFILE_FORM_ID
        ) as HTMLFormElement | null;

        form?.requestSubmit();
    };

    const handleProfileUpdated = (user: UpdatedProfile) => {
        onProfileUpdated?.(user);

        pendingSaveRef.current = false;
        setShowUnsavedAlert(false);
        setHasChanges(false);
        onOpenChange(false);
    };

    return (
        <>
            <Dialog
                open={open}
                onOpenChange={handleDialogOpenChange}
            >
                <DialogContent
                    showCloseButton
                    className="
                        fixed inset-0 left-0 top-0 z-50
                        h-[100dvh] w-screen max-w-none sm:max-w-none
                        translate-x-0 translate-y-0
                        overflow-y-auto rounded-none border-0
                       !bg-transparent p-4 text-foreground
                        sm:p-6
                    "
                >
                    <div className="flex min-h-full w-full items-center justify-center">
                        <div className="my-auto w-full max-w-lg rounded-xl border border-border !bg-white p-5 text-black shadow-2xl dark:!bg-neutral-950 dark:text-white sm:p-8">
                            <EditProfileCard
                                formId={EDIT_PROFILE_FORM_ID}
                                onHasChangesChange={handleHasChangesChange}
                                onProfileUpdated={handleProfileUpdated}
                                onDiscardCleanupReady={handleCleanupReady}
                            />
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <AlertDialog
                open={showUnsavedAlert}
                onOpenChange={(nextOpen) => {
                    setShowUnsavedAlert(nextOpen);

                    if (!nextOpen) {
                        pendingSaveRef.current = false;
                    }
                }}
            >
                <AlertDialogContent className="!bg-white text-black dark:!bg-neutral-950 dark:text-white">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Unsaved Changes
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            You have unsaved changes to your profile.
                            Would you like to save them before leaving?
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <Button
                            type="button"
                            onClick={handleSaveChanges}
                            className="bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                        >
                            Save Changes
                        </Button>

                        <AlertDialogAction
                            onClick={handleDiscardChanges}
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