import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import dbConnect from "@/db/db";
import User from "@/model/user.model";
import Follow from "@/model/follow.model";
import { auth } from "@/app/api/auth/[...nextauth]/option";

const userIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid user id");

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ userid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { userid } = await params;
        const parsedId = userIdSchema.safeParse(userid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        const followerId = new Types.ObjectId(session.user.id);
        const followingId = new Types.ObjectId(parsedId.data);

        // nobody can follow themselves
        if (followerId.equals(followingId)) {
            return NextResponse.json(
                { success: false, message: "You cannot follow yourself" },
                { status: 400 }
            );
        }

        await dbConnect();

        // follow exists -> delete it (unfollow)
        const removed = await Follow.findOneAndDelete({
            follower: followerId,
            following: followingId,
        });

        if (removed) {
            return NextResponse.json({
                success: true,
                message: "Unfollowed",
                data: { isFollowing: false },
            });
        }

        // follow doesn't exist -> create it
        try {
            await Follow.create({ follower: followerId, following: followingId });
        } catch (error: unknown) {
            // double click: the unique index blocked the duplicate, you already follow them
            if ((error as { code?: number }).code !== 11000) throw error;
        }

        return NextResponse.json({
            success: true,
            message: "Followed",
            data: { isFollowing: true },
        });
    } catch (error) {
        console.error("follow toggle error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}