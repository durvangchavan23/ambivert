import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist from "@/model/playlist.model";
import PlaylistItem from "@/model/playlistItem.model";
import Post from "@/model/post.model";
import Tweet from "@/model/tweet.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";

const playlistIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid playlist id");

const querySchema = z.object({
    type: z
        .enum(["post", "tweet"], { message: "Type must be post or tweet" })
        .default("post"),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    // cursor looks like "<savedAtMs>_<playlistItemId>"
    cursor: z
        .string()
        .regex(/^\d+_[0-9a-fA-F]{24}$/, "Invalid cursor")
        .optional(),
});

type SavedItemResult = {
    id: Types.ObjectId;
    itemId: Types.ObjectId;
    savedAt: Date;
    createdAt: Date;
    // only on a post
    caption?: string;
    assets?: {
        images: string[];
        video: string | null;
        thumbnail: string | null;
    };
    // only on a tweet
    content?: string;
    media?: { type: "image" | "video"; url: string } | null;
    
    author: { id: Types.ObjectId; username: string; avatar: string | null } | null;
    likesCount: number;
    commentsCount: number;
    isLiked: boolean;
    isSaved: boolean;
    isFollowing: boolean;
};

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ playlistid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { playlistid } = await params;
        const parsedId = playlistIdSchema.safeParse(playlistid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        const parsedQuery = querySchema.safeParse(
            Object.fromEntries(req.nextUrl.searchParams)
        );
        if (!parsedQuery.success) {
            return NextResponse.json(
                { success: false, message: parsedQuery.error.issues[0].message },
                { status: 400 }
            );
        }

        const { type, limit, cursor } = parsedQuery.data;
        const isPost = type === "post";
        const playlistObjectId = new Types.ObjectId(parsedId.data);
        const userObjectId = new Types.ObjectId(session.user.id);

        await dbConnect();

        // items of this playlist that are a post (or a tweet), newest saved first
        const match: Record<string, unknown> = {
            playlist: playlistObjectId,
            [type]: { $exists: true },
        };

        // cursor pagination (matches the { playlist, createdAt, _id } index)
        if (cursor) {
            const [time, id] = cursor.split("_");
            const cursorDate = new Date(Number(time));

            match.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: new Types.ObjectId(id) } },
            ];
        }

        // the fields that are different for a post and a tweet
        const typeFields = isPost
            ? {
                caption: { $ifNull: ["$target.caption", ""] },
                assets: {
                    images: {
                        $map: {
                            input: { $ifNull: ["$target.images", []] },
                            as: "image",
                            in: "$$image.url",
                        },
                    },
                    video: { $ifNull: ["$target.video.url", null] },
                    thumbnail: { $ifNull: ["$target.thumbnail.url", null] },
                },
            }
            : {
                content: { $ifNull: ["$target.content", ""] },
                media: {
                    $cond: [
                        { $ifNull: ["$target.media.url", false] },
                        { type: "$target.media.type", url: "$target.media.url" },
                        null,
                    ],
                },
            };

        const pipeline: PipelineStage[] = [
            { $match: match },
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: limit + 1 }, // one extra to know if there is a next page

            // the saved post or tweet itself
            {
                $lookup: {
                    from: isPost ? Post.collection.name : Tweet.collection.name,
                    localField: type,
                    foreignField: "_id",
                    as: "target",
                },
            },
            { $unwind: "$target" },

            // author (only username and avatar url, never password)
            {
                $lookup: {
                    from: User.collection.name,
                    localField: "target.author",
                    foreignField: "_id",
                    pipeline: [{ $project: { username: 1, "avatar.url": 1 } }],
                    as: "author",
                },
            },
            { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } },

            // number of likes
            {
                $lookup: {
                    from: Like.collection.name,
                    localField: "target._id",
                    foreignField: type,
                    pipeline: [{ $count: "count" }],
                    as: "likes",
                },
            },

            // number of top-level comments (replies are not counted)
            {
                $lookup: {
                    from: Comment.collection.name,
                    localField: "target._id",
                    foreignField: type,
                    pipeline: [{ $match: { parentComment: null } }, { $count: "count" }],
                    as: "comments",
                },
            },

            // did the current user like it
            {
                $lookup: {
                    from: Like.collection.name,
                    localField: "target._id",
                    foreignField: type,
                    pipeline: [{ $match: { user: userObjectId } }, { $limit: 1 }],
                    as: "myLike",
                },
            },

            // does the current user follow the author
            {
                $lookup: {
                    from: Follow.collection.name,
                    localField: "author._id",
                    foreignField: "following",
                    pipeline: [{ $match: { follower: userObjectId } }, { $limit: 1 }],
                    as: "myFollow",
                },
            },

            {
                $project: {
                    _id: 0,
                    id: "$target._id",
                    itemId: "$_id",
                    savedAt: "$createdAt",
                    createdAt: "$target.createdAt",
                    ...typeFields,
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
                    isLiked: { $gt: [{ $size: "$myLike" }, 0] },
                    isSaved: { $literal: true },
                    isFollowing: { $gt: [{ $size: "$myFollow" }, 0] },
                },
            },
        ];

        // the playlist must belong to the logged in user, checked in parallel with the items
        const [playlist, found] = await Promise.all([
            Playlist.exists({ _id: playlistObjectId, owner: userObjectId }),
            PlaylistItem.aggregate<SavedItemResult>(pipeline),
        ]);

        if (!playlist) {
            return NextResponse.json(
                { success: false, message: "Playlist not found" },
                { status: 404 }
            );
        }

        const hasMore = found.length > limit;
        const items = hasMore ? found.slice(0, limit) : found;

        const last = items[items.length - 1];
        const nextCursor =
            hasMore && last
                ? `${new Date(last.savedAt).getTime()}_${last.itemId.toString()}`
                : null;

        return NextResponse.json({
            success: true,
            message: "Playlist items fetched successfully",
            data: { type, items, nextCursor, hasMore },
        });
    } catch (error) {
        console.error("fetch playlist items error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}