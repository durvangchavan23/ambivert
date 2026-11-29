import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Post from "@/model/post.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";
import PlaylistItem from "@/model/playlistItem.model";

const querySchema = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(10),
    // cursor looks like "<createdAtMs>_<postId>"
    cursor: z
        .string()
        .regex(/^\d+_[0-9a-fA-F]{24}$/, "Invalid cursor")
        .optional(),
});

type PostResult = {
    id: Types.ObjectId;
    caption: string;
    createdAt: Date;
    assets: {
        images: string[];
        video: string | null;
        thumbnail: string | null;
    };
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

        // logged in user is optional, used for "isLiked" and "isFollowing"
        const session = await auth();
        const userObjectId = session?.user?.id
            ? new Types.ObjectId(session.user.id)
            : null;

        await dbConnect();

        // one pipeline: posts + author + likes + comments + follow status
        const pipeline: PipelineStage[] = [];

        // cursor pagination (newest first, matches the post index)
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

            // number of likes on each post
            {
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "post",
                    pipeline: [{ $count: "count" }],
                    as: "likes",
                },
            },

            // number of top-level comments on each post (replies are not counted)
            {
                $lookup: {
                    from: Comment.collection.name,
                    localField: "_id",
                    foreignField: "post",
                    pipeline: [{ $match: { parentComment: null } }, { $count: "count" }],
                    as: "comments",
                },
            },
        );

        if (userObjectId) {
            // did the current user like each post
            pipeline.push({
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "post",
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

            // did the current user save each post in any playlist
            pipeline.push({
                $lookup: {
                    from: PlaylistItem.collection.name,
                    localField: "_id",
                    foreignField: "post",
                    pipeline: [{ $match: { owner: userObjectId } }, { $limit: 1 }],
                    as: "mySave",
                },
            });
        }

        // final shape of each post
        pipeline.push({
            $project: {
                _id: 0,
                id: "$_id",
                caption: { $ifNull: ["$caption", ""] },
                createdAt: 1,
                assets: {
                    images: {
                        $map: {
                            input: { $ifNull: ["$images", []] },
                            as: "image",
                            in: "$$image.url",
                        },
                    },
                    video: { $ifNull: ["$video.url", null] },
                    thumbnail: { $ifNull: ["$thumbnail.url", null] },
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

        const found = await Post.aggregate<PostResult>(pipeline);

        const hasMore = found.length > limit;
        const posts = hasMore ? found.slice(0, limit) : found;

        const last = posts[posts.length - 1];
        const nextCursor =
            hasMore && last
                ? `${new Date(last.createdAt).getTime()}_${last.id.toString()}`
                : null;

        return NextResponse.json({
            success: true,
            message: "Posts fetched successfully",
            posts,
            hasMore,
            nextCursor,
        });
    } catch (error) {
        console.error("fetch posts error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}