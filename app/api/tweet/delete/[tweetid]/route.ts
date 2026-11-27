import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Tweet from "@/model/tweet.model";
import Comment from "@/model/comment.model";
import Like from "@/model/like.model";
import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";
import PlaylistItem from "@/model/playlistItem.model";

const tweetIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid tweet id");

export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ tweetid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { tweetid } = await params;
        const parsedId = tweetIdSchema.safeParse(tweetid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        await dbConnect();

        const tweet = await Tweet.findById(parsedId.data)
            .select("author media")
            .lean();

        if (!tweet) {
            return NextResponse.json(
                { success: false, message: "Tweet not found" },
                { status: 404 }
            );
        }

        // only the author or admin can delete
        const isAuthor = tweet.author.toString() === session.user.id;
        const isAdmin = session.user.role === "admin";

        if (!isAuthor && !isAdmin) {
            return NextResponse.json(
                { success: false, message: "You are not allowed to delete this tweet" },
                { status: 403 }
            );
        }

        // collect all comments of this tweet (top-level comments and replies)
        const comments = await Comment.find({ tweet: tweet._id })
            .select("image")
            .lean();

        const commentIds = comments.map((comment) => comment._id);

        const fileIds = [
            tweet.media?.fileId,
            ...comments.map((comment) => comment.image?.fileId),
        ].filter((fileId): fileId is string => Boolean(fileId));

        // delete from the DB, the tweet goes last so a failed delete can be retried
        if (commentIds.length > 0) {
            await Like.deleteMany({ comment: { $in: commentIds } });
            await Comment.deleteMany({ _id: { $in: commentIds } });
        }
        await Like.deleteMany({ tweet: tweet._id });
        await PlaylistItem.deleteMany({ tweet: tweet._id });
        await Tweet.deleteOne({ _id: tweet._id });

        // delete media from ImageKit (best effort, logs on failure)
        await deleteImageKitFiles(fileIds);

        return NextResponse.json({
            success: true,
            message: "Tweet deleted successfully",
            data: { deletedComments: commentIds.length },
        });
    } catch (error) {
        console.error("delete tweet error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}