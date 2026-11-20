import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Post from "@/model/post.model";
import User from "@/model/user.model";

const MAX_IMAGES = 3;

// how long we treat the same upload as an accidental double submit

const DUPLICATE_WINDOW_MS = 10 * 1000; // 10 seconds

const imageKitUrl = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");

const isImageKitUrl = (url: string) =>
  Boolean(imageKitUrl) && url.startsWith(`${imageKitUrl}/`);

const mediaSchema = z.object({
  url: z
    .string()
    .url("Invalid media url")
    .refine(isImageKitUrl, "Media must be uploaded to ImageKit"),
  fileId: z.string().min(1, "Media fileId is required"),
});

const createPostSchema = z
  .object({
    caption: z
      .string()
      .trim()
      .max(300, "Caption must be at most 300 characters")
      .optional(),
    images: z
      .array(mediaSchema)
      .max(MAX_IMAGES, `A post cannot contain more than ${MAX_IMAGES} images`)
      .optional(),
    video: mediaSchema.optional(),
    thumbnail: mediaSchema.optional(),
  })
  .refine((data) => Boolean(data.images?.length) !== Boolean(data.video), {
    message: `A post must contain either 1 to ${MAX_IMAGES} images or one video, not both`,
    path: ["images"],
  })
  .refine((data) => !data.thumbnail || Boolean(data.video), {
    message: "A thumbnail can only be added to a video post",
    path: ["thumbnail"],
  });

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

    if (!imageKitUrl) {
      console.error("create post: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is missing");
      return NextResponse.json(
        { success: false, message: "Upload service is not configured" },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = createPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { caption, images, video, thumbnail } = parsed.data;

    // block the same upload posted again a moment ago (double click / retry)

    const fileIds = [
      ...(images ?? []).map((image) => image.fileId),
      video?.fileId,
      thumbnail?.fileId,
    ].filter((fileId): fileId is string => Boolean(fileId));

    await dbConnect();

    const [user, duplicate] = await Promise.all([
      User.findById(userId).select("username avatar").lean(),
      Post.exists({
        author: userId,
        createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
        $or: [
          { "images.fileId": { $in: fileIds } },
          { "video.fileId": { $in: fileIds } },
          { "thumbnail.fileId": { $in: fileIds } },
        ],
      }),
    ]);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "User not found" },
        { status: 401 }
      );
    }

    if (duplicate) {
      return NextResponse.json(
        { success: false, message: "You already posted this" },
        { status: 409 }
      );
    }

    const post = await Post.create({
      author: userId,
      caption: caption ?? "",
      images: images ?? [],
      video: video ?? null,
      thumbnail: thumbnail ?? null,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Post created successfully",
        data: {
          post: {
            id: post._id.toString(),
            caption: post.caption ?? "",
            createdAt: post.createdAt,
            assets: {
              images: post.images.map((image) => image.url),
              video: post.video?.url ?? null,
              thumbnail: post.thumbnail?.url ?? null,
            },
            author: {
              id: user._id.toString(),
              username: user.username,
              avatar: user.avatar?.url ?? null,
            },
            likesCount: 0,
            commentsCount: 0,
            isLiked: false,
            isFollowing: false,
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return NextResponse.json(
        { success: false, message: Object.values(error.errors)[0].message },
        { status: 400 }
      );
    }

    console.error("create post error:", error);
    return NextResponse.json(
      { success: false, message: "Something went wrong" },
      { status: 500 }
    );
  }
}