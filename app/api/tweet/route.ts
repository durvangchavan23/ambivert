import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Tweet from "@/model/tweet.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";
import PlaylistItem from "@/model/playlistItem.model";

const querySchema = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(10),
    // cursor looks like "<createdAtMs>_<tweetId>"
    cursor: z
        .string()
        .regex(/^\d+_[0-9a-fA-F]{24}$/, "Invalid cursor")
        .optional(),
});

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

export async function GET(req: NextRequest) {
    try {
        const parsedQuery = querySchema.safeParse(
            Object.fromEntries(req.nextUrl.searchParams)
        );
        if (!parsedQuery.success) {
            return NextResponse.json(
                { success: false, message: parsedQuery.error.issues[0].message },
                { status: 400 }
            );
        }

        const { limit, cursor } = parsedQuery.data;

        const session = await auth();

        const userObjectId = session?.user?.id
            ? new Types.ObjectId(session.user.id)
            : null;

        await dbConnect();

        // one pipeline: tweets + author + likes + comments + follow status
        const pipeline: PipelineStage[] = [];

        // cursor pagination (newest first, matches the tweet index)
        if (cursor) {
            const [time, id] = cursor.split("_");
            const cursorDate = new Date(Number(time));

            pipeline.push({
                $match: {
                    $or: [
                        { createdAt: { $lt: cursorDate } },
                        { createdAt: cursorDate, _id: { $lt: new Types.ObjectId(id) } },
                    ],
                },
            });
        }

        pipeline.push(
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: limit + 1 }, // one extra to know if there is a next page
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
            {
                $lookup: {
                    from: Comment.collection.name,
                    localField: "_id",
                    foreignField: "tweet",
                    pipeline: [{ $match: { parentComment: null } }, { $count: "count" }],
                    as: "comments",
                },
            }
        );

        if (userObjectId) {
            pipeline.push({
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "tweet",
                    pipeline: [{ $match: { user: userObjectId } }, { $limit: 1 }],
                    as: "myLike",
                },
            });

            // does the current user follow each author
            pipeline.push({
                $lookup: {
                    from: Follow.collection.name,
                    localField: "author._id",
                    foreignField: "following",
                    pipeline: [{ $match: { follower: userObjectId } }, { $limit: 1 }],
                    as: "myFollow",
                },
            });

            // did the current user save each tweet in any playlist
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

        const found = await Tweet.aggregate<TweetResult>(pipeline);

        const hasMore = found.length > limit;
        const tweets = hasMore ? found.slice(0, limit) : found;

        const last = tweets[tweets.length - 1];
        const nextCursor =
            hasMore && last
                ? `${new Date(last.createdAt).getTime()}_${last.id.toString()}`
                : null;

        return NextResponse.json({
            success: true,
            message: "Tweets fetched successfully",
            data: { tweets, nextCursor },
        });
    } catch (error) {
        console.error("fetch tweets error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}