import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/db/db";
import { auth } from "../../auth/[...nextauth]/option";
import Like from "@/model/like.model";

const likeParamsSchema = z.object({
    contentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid content id"),
    type: z.enum(["tweet", "post", "comment"], {
        message: "Type must be tweet, post or comment",
    }),
});

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ contentid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { contentid } = await params;
        const parsed = likeParamsSchema.safeParse({
            contentId: contentid,
            type: req.nextUrl.searchParams.get("type"),
        });
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { contentId, type } = parsed.data;
        const filter = { user: session.user.id, [type]: contentId };

        await dbConnect();

        const removed = await Like.findOneAndDelete(filter);

        if (!removed) {
            try {
                await Like.create(filter);
            } catch (error: unknown) {
                if ((error as { code?: number }).code !== 11000) throw error;
            }
        }

        const liked = !removed;
        const likesCount = await Like.countDocuments({ [type]: contentId });

        return NextResponse.json({
            success: true,
            message: liked ? "Liked" : "Like removed",
            data: { liked, likesCount },
        });
    } catch (error) {
        console.error("like toggle error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}