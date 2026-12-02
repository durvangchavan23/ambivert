import { Suspense } from "react";
import UserProfile from "@/components/Profile/UserProfile";

type ProfilePageProps = {
    params: Promise<{ userid: string }>;
};

async function ProfileContent({ params }: ProfilePageProps) {
    const { userid } = await params;

    return <UserProfile userId={userid} />;
}

export default function ProfilePage({ params }: ProfilePageProps) {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-[60vh] items-center justify-center">
                    Loading profile...
                </div>
            }
        >
            <ProfileContent params={params} />
        </Suspense>
    );
}