import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Post from "@/model/post.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";
import PlaylistItem from "@/model/playlistItem.model";

const userIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid user id");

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
    likesCount: number;
    commentsCount: number;
    isLiked: boolean;
    isSaved: boolean;
};

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ userid: string }> }
) {
    try {
        const { userid } = await params;

        const parsedId = userIdSchema.safeParse(userid);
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

        const { limit, cursor } = parsedQuery.data;
        const profileUserId = new Types.ObjectId(parsedId.data);

        // logged in user is optional, used for "isLiked" and "isFollowing"
        const session = await auth();
        const userObjectId = session?.user?.id
            ? new Types.ObjectId(session.user.id)
            : null;

        await dbConnect();

        // posts of this user, newest first
        const match: Record<string, unknown> = { author: profileUserId };

        // cursor pagination (matches the { author, createdAt, _id } index)
        if (cursor) {
            const [time, id] = cursor.split("_");
            const cursorDate = new Date(Number(time));

            match.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: new Types.ObjectId(id) } },
            ];
        }

        const pipeline: PipelineStage[] = [
            { $match: match },
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: limit + 1 }, // one extra to know if there is a next page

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
        ];

        // did the current user like each post
        if (userObjectId) {
            pipeline.push({
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "post",
                    pipeline: [{ $match: { user: userObjectId } }, { $limit: 1 }],
                    as: "myLike",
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
                likesCount: { $ifNull: [{ $first: "$likes.count" }, 0] },
                commentsCount: { $ifNull: [{ $first: "$comments.count" }, 0] },
                isLiked: { $gt: [{ $size: { $ifNull: ["$myLike", []] } }, 0] },
                isSaved: { $gt: [{ $size: { $ifNull: ["$mySave", []] } }, 0] },
            },
        });

        // run everything in parallel: the user, the follow status and the posts
        const [user, follow, found] = await Promise.all([
            User.findById(profileUserId).select("username avatar").lean(),
            userObjectId
                ? Follow.exists({ follower: userObjectId, following: profileUserId })
                : null,
            Post.aggregate<PostResult>(pipeline),
        ]);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        // the same author and follow status go on every post
        const author = {
            id: user._id.toString(),
            username: user.username,
            avatar: user.avatar?.url ?? null,
        };
        const isFollowing = Boolean(follow);

        const hasMore = found.length > limit;
        const page = hasMore ? found.slice(0, limit) : found;
        const posts = page.map((post) => ({ ...post, author, isFollowing }));

        const last = page[page.length - 1];
        const nextCursor =
            hasMore && last
                ? `${new Date(last.createdAt).getTime()}_${last.id.toString()}`
                : null;

        return NextResponse.json({
            success: true,
            message: "Posts fetched successfully",
            data: { posts, nextCursor, hasMore },
        });
    } catch (error) {
        console.error("fetch user posts error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}