import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";
import { auth } from "@/app/api/auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Comment from "@/model/comment.model";
import Like from "@/model/like.model";

const commentIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid comment id");

export async function DELETE(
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

    await dbConnect();

    const comment = await Comment.findById(parsedId.data)
      .select("author image")
      .lean();

    if (!comment) {
      return NextResponse.json(
        { success: false, message: "Comment not found" },
        { status: 404 }
      );
    }

    if (comment.author.toString() !== session.user.id) {
      return NextResponse.json(
        { success: false, message: "You can only delete your own comments" },
        { status: 403 }
      );
    }

    const replies = await Comment.find({ parentComment: comment._id })
      .select("image")
      .lean();

    const commentIds = [comment._id, ...replies.map((reply) => reply._id)];

    const fileIds = [comment, ...replies]
      .map((item) => item.image?.fileId)
      .filter((fileId): fileId is string => Boolean(fileId));

    await Comment.deleteMany({ _id: { $in: commentIds } });
    await Like.deleteMany({ comment: { $in: commentIds } });

    await deleteImageKitFiles(fileIds);

    return NextResponse.json({
      success: true,
      message: "Comment deleted successfully",
      data: { deletedCount: commentIds.length },
    });
  } catch (error) {
    console.error("delete comment error:", error);
    return NextResponse.json(
      { success: false, message: "Something went wrong" },
      { status: 500 }
    );
  }
}