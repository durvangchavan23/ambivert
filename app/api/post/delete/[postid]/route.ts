import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Post from "@/model/post.model";
import Comment from "@/model/comment.model";
import Like from "@/model/like.model";
import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";
import PlaylistItem from "@/model/playlistItem.model";

const postIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid post id");

export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ postid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { postid } = await params;

        const parsedId = postIdSchema.safeParse(postid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        await dbConnect();

        const post = await Post.findById(parsedId.data)
            .select("author images video thumbnail")
            .lean();

        if (!post) {
            return NextResponse.json(
                { success: false, message: "Post not found" },
                { status: 404 }
            );
        }

        const isAuthor = post.author.toString() === session.user.id;
        const isAdmin = session.user.role === "admin";

        if (!isAuthor && !isAdmin) {
            return NextResponse.json(
                { success: false, message: "You are not allowed to delete this post" },
                { status: 403 }
            );
        }

        // collect all comments of this post (top-level comments and replies)
        const comments = await Comment.find({ post: post._id })
            .select("image")
            .lean();

        const commentIds = comments.map((comment) => comment._id);

        // collect all ImageKit file ids (post media + comment images)
        const fileIds = [
            ...post.images.map((image) => image.fileId),
            post.video?.fileId,
            post.thumbnail?.fileId,
            ...comments.map((comment) => comment.image?.fileId),
        ].filter((fileId): fileId is string => Boolean(fileId));

        // delete from the DB, the post goes last so a failed delete can be retried

        if (commentIds.length > 0) {
            await Like.deleteMany({ comment: { $in: commentIds } });
            await Comment.deleteMany({ _id: { $in: commentIds } });
        }

        await Like.deleteMany({ post: post._id });

        await PlaylistItem.deleteMany({ post: post._id });
        
        await Post.deleteOne({ _id: post._id });

        await deleteImageKitFiles(fileIds);

        return NextResponse.json({
            success: true,
            message: "Post deleted successfully",
            data: { deletedComments: commentIds.length },
        });
    } catch (error) {
        console.error("delete post error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}