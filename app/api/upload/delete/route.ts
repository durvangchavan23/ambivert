import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";

const bodySchema = z.object({
    fileId: z.string().regex(/^[a-zA-Z0-9]+$/, "Invalid file id"),
});

export async function DELETE(req: NextRequest) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const body = await req.json().catch(() => null);
        const parsed = bodySchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
        if (!privateKey) {
            console.error("upload delete: IMAGEKIT_PRIVATE_KEY is missing");
            return NextResponse.json(
                { success: false, message: "Upload service is not configured" },
                { status: 500 }
            );
        }

        // ImageKit uses basic auth: private key as username, empty password
        const res = await fetch(`https://api.imagekit.io/v1/files/${parsed.data.fileId}`, {
            method: "DELETE",
            headers: {
                Authorization: `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`,
            },
        });

        // a 404 means the file is already gone, which is fine for the user
        if (!res.ok && res.status !== 404) {
            console.error("ImageKit delete failed:", res.status, await res.text());
            return NextResponse.json(
                { success: false, message: "Could not delete the file" },
                { status: 502 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "File deleted successfully",
        });
    } catch (error) {
        console.error("upload delete error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}