import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Comment from "@/model/comment.model";
import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";
import Like from "@/model/like.model";

const commentIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid comment id");

// only text and image can be edited, any other field in the body is ignored
const updateCommentSchema = z.object({
    text: z.string().trim().max(2200, "Comment must be at most 2200 characters").optional(),
    image: z
        .object({
            url: z.string().url("Invalid image url"),
            fileId: z.string().min(1, "Image fileId is required"),
        })
        .nullable()
        .optional(),
});

export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ commentid: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { commentid } = await params;

        const parsedId = commentIdSchema.safeParse(commentid);

        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        const body = await req.json().catch(() => null);

        const parsed = updateCommentSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { text, image } = parsed.data;

        await dbConnect();

        const comment = await Comment.findById(parsedId.data);

        if (!comment) {
            return NextResponse.json(
                { success: false, message: "Comment not found" },
                { status: 404 }
            );
        }

        if (comment.author.toString() !== session.user.id) {
            return NextResponse.json(
                { success: false, message: "You can only edit your own comments" },
                { status: 403 }
            );
        }

        const oldFileId = comment.image?.fileId ?? null;

        const textChanged = text !== undefined && text !== (comment.text ?? "");
        const imageChanged =
            image !== undefined && (image?.fileId ?? null) !== oldFileId;

        if (!textChanged && !imageChanged) {
            return NextResponse.json(
                { success: false, message: "Nothing to update" },
                { status: 400 }
            );
        }

        if (textChanged) comment.text = text;
        if (imageChanged) comment.image = image ?? null;

        const updatedText = textChanged ? text! : (comment.text ?? "");
        const updatedImage = imageChanged ? (image ?? null) : comment.image;

        if (!updatedText.trim() && !updatedImage) {
            return NextResponse.json(
                {
                    success: false,
                    message: "A comment must contain text or an image",
                },
                { status: 400 }
            );
        }

        await comment.save();

        if (imageChanged && oldFileId) {
            try {
                await deleteImageKitFiles([oldFileId]);
            } catch (error) {
                console.error("Old comment image deletion failed:", error);
            }
        }

        // Populate the comment author
        await comment.populate({
            path: "author",
            select: "username avatar",
        });

        const author = comment.author as unknown as {
            _id: mongoose.Types.ObjectId;
            username: string;
            avatar?: {
                url?: string;
            } | null;
        };

        // Get the updated comment's like information
        const [likesCount, isLiked] = await Promise.all([
            Like.countDocuments({ comment: comment._id }),
            Like.exists({
                comment: comment._id,
                user: session.user.id,
            }),
        ]);

        return NextResponse.json({
            success: true,
            message: "Comment updated successfully",
            data: {
                comment: {
                    id: comment._id.toString(),
                    text: comment.text ?? "",
                    image: comment.image?.url ?? null,
                    createdAt: comment.createdAt,
                    author: author
                        ? {
                            id: author._id.toString(),
                            username: author.username,
                            avatar: author.avatar?.url ?? null,
                        }
                        : null,
                    likesCount,
                    isLiked: !!isLiked,
                },
            },
        });
    } catch (error) {
        if (error instanceof mongoose.Error.ValidationError) {
            return NextResponse.json(
                { success: false, message: Object.values(error.errors)[0].message },
                { status: 400 }
            );
        }

        console.error("update comment error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}