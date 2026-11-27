import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Post from "@/model/post.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";
import PlaylistItem from "@/model/playlistItem.model";

const postIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid post id");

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

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ postid: string }> }
) {
    try {
        const { postid } = await params;

        const parsedId = postIdSchema.safeParse(postid);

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
                    foreignField: "post",
                    pipeline: [{ $count: "count" }],
                    as: "likes",
                },
            },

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
            pipeline.push({
                $lookup: {
                    from: Follow.collection.name,
                    localField: "author._id",
                    foreignField: "following",
                    pipeline: [{ $match: { follower: userObjectId } }, { $limit: 1 }],
                    as: "myFollow",
                },
            });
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

        const [post] = await Post.aggregate<PostResult>(pipeline);

        if (!post) {
            return NextResponse.json(
                { success: false, message: "Post not found" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Post fetched successfully",
            data: { post },
        });
    } catch (error) {
        console.error("fetch post error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}