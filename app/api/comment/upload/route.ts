import { NextRequest, NextResponse } from "next/server";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Comment from "@/model/comment.model";
import Tweet from "@/model/tweet.model";
import Post from "@/model/post.model";
import { createNotification } from "@/lib/notification";

// export const runtime = "nodejs";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

const createCommentSchema = z
  .object({
    text: z
      .string()
      .trim()
      .max(2200, "Comment must be at most 2200 characters")
      .optional(),
    image: z
      .object({
        url: z.string().url("Invalid image url"),
        fileId: z.string().min(1, "Image fileId is required"),
      })
      .optional(),
    tweet: objectId.optional(),
    post: objectId.optional(),
    parentComment: objectId.optional(),
  })
  .refine((data) => Boolean(data.tweet) !== Boolean(data.post), {
    message: "A comment must belong to exactly one tweet or post",
    path: ["tweet"],
  })
  .refine((data) => Boolean(data.text) || Boolean(data.image), {
    message: "A comment must contain text, an image, or both",
    path: ["text"],
  });

// How long we treat an identical comment as an accidental double submit.
const DUPLICATE_WINDOW_MS = 10 * 1000;

export async function POST(req: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const userId = session.user.id;

    const body = await req.json().catch(() => null);
    const parsed = createCommentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0].message,
        },
        { status: 400 }
      );
    }

    const { image, tweet, post, parentComment } = parsed.data;
    const text = parsed.data.text || undefined;

    await dbConnect();

    // Fetch the original content and its owner.
    const target = tweet
      ? await Tweet.findById(tweet).select("author").lean()
      : await Post.findById(post).select("author").lean();

    if (!target) {
      return NextResponse.json(
        {
          success: false,
          message: tweet ? "Tweet not found" : "Post not found",
        },
        { status: 404 }
      );
    }

    if (parentComment) {
      const parent = await Comment.findById(parentComment)
        .select("tweet post parentComment")
        .lean();

      if (!parent) {
        return NextResponse.json(
          { success: false, message: "Parent comment not found" },
          { status: 404 }
        );
      }

      if (parent.parentComment) {
        return NextResponse.json(
          {
            success: false,
            message: "You can only reply to a top-level comment",
          },
          { status: 400 }
        );
      }

      const sameTarget = tweet
        ? parent.tweet?.toString() === tweet
        : parent.post?.toString() === post;

      if (!sameTarget) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Parent comment does not belong to this tweet or post",
          },
          { status: 400 }
        );
      }
    }

    const duplicate = await Comment.exists({
      author: userId,
      tweet: tweet ?? null,
      post: post ?? null,
      parentComment: parentComment ?? null,
      text: text ?? null,
      "image.fileId": image?.fileId ?? null,
      createdAt: {
        $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS),
      },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          success: false,
          message: "You already posted this comment",
        },
        { status: 409 }
      );
    }

    // Create the comment.
    const comment = await Comment.create({
      author: userId,
      text,
      image: image ?? null,
      tweet: tweet ?? null,
      post: post ?? null,
      parentComment: parentComment ?? null,
    });

    // Create notification after successful comment creation.
    try {
      if (target.author) {
        await createNotification({
          recipientId: target.author,
          actorId: userId,
          type: "comment",
          target: {
            contentType: tweet ? "tweet" : "post",
            contentId: tweet ?? post!,
          },
          message: `commented on your ${tweet ? "tweet" : "post"}`,
        });
      }
    } catch (error) {
      console.error("create comment notification error:", error);
    }

    await comment.populate({
      path: "author",
      select: "username avatar",
    });

    const author = comment.author as unknown as {
      _id: Types.ObjectId;
      username: string;
      avatar?: {
        url?: string;
      };
    };

    return NextResponse.json(
      {
        success: true,
        message: "Comment added successfully",
        data: {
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
          likesCount: 0,
          isLiked: false,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return NextResponse.json(
        {
          success: false,
          message: Object.values(error.errors)[0].message,
        },
        { status: 400 }
      );
    }

    console.error("create comment error:", error);

    return NextResponse.json(
      { success: false, message: "Something went wrong" },
      { status: 500 }
    );
  }
}