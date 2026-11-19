import { NextResponse } from "next/server";
import { getUploadAuthParams } from "@imagekit/next/server";
import { auth } from "../[...nextauth]/option";

export async function GET() {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
        const publicKey = process.env.NEXT_PUBLIC_PUBLIC_KEY;

        if (!privateKey || !publicKey) {
            console.error("upload-auth: ImageKit env variables are missing");
            return NextResponse.json(
                { success: false, message: "Upload service is not configured" },
                { status: 500 }
            );
        }

        const { token, expire, signature } = getUploadAuthParams({
            privateKey,
            publicKey,
        });

        return Response.json({ token, expire, signature, publicKey: process.env.NEXT_PUBLIC_PUBLIC_KEY });
    } catch (error) {
        console.error("upload-auth error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}



