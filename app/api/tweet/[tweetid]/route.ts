import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Tweet from "@/model/tweet.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";
import PlaylistItem from "@/model/playlistItem.model";

const tweetIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid tweet id");

type TweetResult = {
    id: Types.ObjectId;
    content: string;
    createdAt: Date;
    media: { type: "image" | "video"; url: string } | null;
    author: { id: Types.ObjectId; username: string; avatar: string | null } | null;
    likesCount: number;
    commentsCount: number;
    isLiked: boolean;
    isFollowing: boolean;
    isSaved: boolean;
};

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ tweetid: string }> }
) {
    try {
        const { tweetid } = await params;

        const parsedId = tweetIdSchema.safeParse(tweetid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        const session = await auth();
        const userObjectId = session?.user?.id
            ? new Types.ObjectId(session.user.id)
            : null;

        await dbConnect();

        // one pipeline: tweet + author + likes + comments + follow status
        const pipeline: PipelineStage[] = [
            { $match: { _id: new Types.ObjectId(parsedId.data) } },
            {
                $lookup: {
                    from: User.collection.name,
                    localField: "author",
                    foreignField: "_id",
                    pipeline: [{ $project: { username: 1, "avatar.url": 1 } }],
                    as: "author",
                },
            },
            { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } },
            {
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "tweet",
                    pipeline: [{ $count: "count" }],
                    as: "likes",
                },
            },
            // number of top-level comments on this tweet (replies are not counted)
            {
                $lookup: {
                    from: Comment.collection.name,
                    localField: "_id",
                    foreignField: "tweet",
                    pipeline: [{ $match: { parentComment: null } }, { $count: "count" }],
                    as: "comments",
                },
            },
        ];

        if (userObjectId) {
            // did the current user like this tweet
            pipeline.push({
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "tweet",
                    pipeline: [{ $match: { user: userObjectId } }, { $limit: 1 }],
                    as: "myLike",
                },
            });

            // does the current user follow the author
            pipeline.push({
                $lookup: {
                    from: Follow.collection.name,
                    localField: "author._id",
                    foreignField: "following",
                    pipeline: [{ $match: { follower: userObjectId } }, { $limit: 1 }],
                    as: "myFollow",
                },
            });

            // did the current user save this tweet in any playlist
            pipeline.push({
                $lookup: {
                    from: PlaylistItem.collection.name,
                    localField: "_id",
                    foreignField: "tweet",
                    pipeline: [{ $match: { owner: userObjectId } }, { $limit: 1 }],
                    as: "mySave",
                },
            });
        }

        pipeline.push({
            $project: {
                _id: 0,
                id: "$_id",
                content: { $ifNull: ["$content", ""] },
                createdAt: 1,
                media: {
                    $cond: [
                        { $ifNull: ["$media.url", false] },
                        { type: "$media.type", url: "$media.url" },
                        null,
                    ],
                },
                author: {
                    $cond: [
                        { $ifNull: ["$author._id", false] },
                        {
                            id: "$author._id",
                            username: "$author.username",
                            avatar: { $ifNull: ["$author.avatar.url", null] },
                        },
                        null,
                    ],
                },
                likesCount: { $ifNull: [{ $first: "$likes.count" }, 0] },
                commentsCount: { $ifNull: [{ $first: "$comments.count" }, 0] },
                isLiked: { $gt: [{ $size: { $ifNull: ["$myLike", []] } }, 0] },
                isFollowing: { $gt: [{ $size: { $ifNull: ["$myFollow", []] } }, 0] },
                isSaved: { $gt: [{ $size: { $ifNull: ["$mySave", []] } }, 0] },
            },
        });

        const [tweet] = await Tweet.aggregate<TweetResult>(pipeline);

        if (!tweet) {
            return NextResponse.json(
                { success: false, message: "Tweet not found" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Tweet fetched successfully",
            data: { tweet },
        });
    } catch (error) {
        console.error("fetch tweet error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}