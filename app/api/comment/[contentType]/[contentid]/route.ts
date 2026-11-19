import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Comment from "@/model/comment.model";
import Like from "@/model/like.model";
import User from "@/model/user.model";

const paramsSchema = z.object({
    contentType: z.enum(["tweet", "post"], {
        message: "Content type must be tweet or post",
    }),
    contentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid content id"),
});

const querySchema = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(10),
    // cursor looks like "<createdAtMs>_<commentId>"
    cursor: z
        .string()
        .regex(/^\d+_[0-9a-fA-F]{24}$/, "Invalid cursor")
        .optional(),
});

type CommentResult = {
    id: Types.ObjectId;
    text: string;
    image: string | null;
    createdAt: Date;
    author: { id: Types.ObjectId; username: string; avatar: string | null } | null;
    likesCount: number;
    isLiked: boolean;
};

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ contentType: string; contentid: string }> }
) {
    try {
        const { contentType, contentid } = await params;

        const parsedParams = paramsSchema.safeParse({
            contentType,
            contentId: contentid,
        });
        if (!parsedParams.success) {
            return NextResponse.json(
                { success: false, message: parsedParams.error.issues[0].message },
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

        const session = await auth();
        const userObjectId = session?.user?.id
            ? new Types.ObjectId(session.user.id)
            : null;

        await dbConnect();

        const match: Record<string, unknown> = {
            [parsedParams.data.contentType]: new Types.ObjectId(parsedParams.data.contentId),
            parentComment: null,
        };

        if (cursor) {
            const [time, id] = cursor.split("_");
            const cursorDate = new Date(Number(time));

            match.$or = [
                { createdAt: { $lt: cursorDate } },
                { createdAt: cursorDate, _id: { $lt: new Types.ObjectId(id) } },
            ];
        }

        // one pipeline: comments + author + likes
        const pipeline: PipelineStage[] = [
            { $match: match },
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: limit + 1 }, // one extra to know if there is a next page

            // author (only username and avatar url, never password)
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

            // number of likes on each comment
            {
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "comment",
                    pipeline: [{ $count: "count" }],
                    as: "likes",
                },
            },
        ];

        // did the current user like each comment (only if logged in)
        if (userObjectId) {
            pipeline.push({
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "comment",
                    pipeline: [{ $match: { user: userObjectId } }, { $limit: 1 }],
                    as: "myLike",
                },
            });
        }

        // final shape of each comment
        pipeline.push({
            $project: {
                _id: 0,
                id: "$_id",
                text: { $ifNull: ["$text", ""] },
                image: { $ifNull: ["$image.url", null] },
                createdAt: 1,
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
                isLiked: { $gt: [{ $size: { $ifNull: ["$myLike", []] } }, 0] },
            },
        });

        const found = await Comment.aggregate<CommentResult>(pipeline);

        const hasMore = found.length > limit;
        const comments = hasMore ? found.slice(0, limit) : found;

        const last = comments[comments.length - 1];
        const nextCursor =
            hasMore && last
                ? `${new Date(last.createdAt).getTime()}_${last.id.toString()}`
                : null;

        return NextResponse.json({
            success: true,
            message: "Comments fetched successfully",
            data: { comments, nextCursor },
        });
    } catch (error) {
        console.error("fetch comments error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}