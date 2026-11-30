import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Post from "@/model/post.model";
import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";

const MAX_IMAGES = 3;

const imageKitUrl = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");

const isImageKitUrl = (url: string) =>
    Boolean(imageKitUrl) && url.startsWith(`${imageKitUrl}/`);

const postIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid post id");

const mediaSchema = z.object({
    url: z
        .string()
        .url("Invalid media url")
        .refine(isImageKitUrl, "Media must be uploaded to ImageKit"),
    fileId: z.string().min(1, "Media fileId is required"),
});

const updatePostSchema = z.object({
    caption: z
        .string()
        .trim()
        .max(300, "Caption must be at most 300 characters")
        .optional(),
    images: z
        .array(mediaSchema)
        .min(1, "A post must contain at least 1 image")
        .max(MAX_IMAGES, `A post cannot contain more than ${MAX_IMAGES} images`)
        .refine(
            (images) => new Set(images.map((image) => image.fileId)).size === images.length,
            "The same image cannot be added twice"
        )
        .optional(),
    video: mediaSchema.optional(),
    thumbnail: mediaSchema.nullable().optional(), // null removes the thumbnail
});
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ postid: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Unauthorized",
                },
                { status: 401 }
            );
        }

        const { postid } = await params;

        if (!mongoose.Types.ObjectId.isValid(postid)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid post ID",
                },
                { status: 400 }
            );
        }

        await dbConnect();

        const post = await Post.findById(postid)
            .select("caption author images video thumbnail")
            .lean();

        if (!post) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Post not found",
                },
                { status: 404 }
            );
        }

        // 5. Authorization
        const isAuthor = post.author.toString() === session.user.id;
        const isAdmin = session.user.role === "admin";

        if (!isAuthor && !isAdmin) {
            return NextResponse.json(
                {
                    success: false,
                    message: "You are not allowed to edit this post",
                },
                { status: 403 }
            );
        }

        // 6. Determine post type
        const isVideoPost = Boolean(post.video);

        // 7. Return editing data
        return NextResponse.json({
            success: true,
            message: "Post editing data fetched successfully",
            data: {
                post: {
                    id: post._id.toString(),
                    type: isVideoPost ? "video" : "image",
                    caption: post.caption ?? "",

                    images: isVideoPost
                        ? []
                        : (post.images ?? []).map((image) => ({
                            url: image.url,
                            fileId: image.fileId,
                        })),

                    video: post.video
                        ? {
                            url: post.video.url,
                            fileId: post.video.fileId,
                        }
                        : null,

                    thumbnail: post.thumbnail
                        ? {
                            url: post.thumbnail.url,
                            fileId: post.thumbnail.fileId,
                        }
                        : null,
                },
            },
        });
    } catch (error) {
        console.error("Fetch post editing data error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Something went wrong while fetching post",
            },
            { status: 500 }
        );
    }
}

export async function PATCH(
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

        if (!imageKitUrl) {
            console.error("update post: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is missing");
            return NextResponse.json(
                { success: false, message: "Upload service is not configured" },
                { status: 500 }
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

        const body = await req.json().catch(() => null);
        const parsed = updatePostSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { caption, images, video, thumbnail } = parsed.data;

        await dbConnect();

        const post = await Post.findById(parsedId.data);
        if (!post) {
            return NextResponse.json(
                { success: false, message: "Post not found" },
                { status: 404 }
            );
        }

        // only the author or an admin can update
        const isAuthor = post.author.toString() === session.user.id;
        const isAdmin = session.user.role === "admin";

        if (!isAuthor && !isAdmin) {
            return NextResponse.json(
                { success: false, message: "You are not allowed to update this post" },
                { status: 403 }
            );
        }

        // 7. apply the changes, following the rules for image posts and video posts
        const isVideoPost = Boolean(post.video);
        const removedFileIds: string[] = []; // files no longer used, deleted from ImageKit later
        let changed = false;

        if (caption !== undefined && caption !== (post.caption ?? "")) {
            post.caption = caption;
            changed = true;
        }

        if (isVideoPost) {
            // video post: no images, video and thumbnail are optional
            if (images !== undefined) {
                return NextResponse.json(
                    { success: false, message: "Images cannot be added to a video post" },
                    { status: 400 }
                );
            }

            if (video && video.fileId !== post.video?.fileId) {
                if (post.video) removedFileIds.push(post.video.fileId);
                post.video = video;
                changed = true;
            }

            if (
                thumbnail !== undefined &&
                (thumbnail?.fileId ?? null) !== (post.thumbnail?.fileId ?? null)
            ) {
                if (post.thumbnail) removedFileIds.push(post.thumbnail.fileId);
                post.thumbnail = thumbnail;
                changed = true;
            }
        } else {
            // image post: no video and no thumbnail, only the full list of images
            if (video !== undefined || thumbnail !== undefined) {
                return NextResponse.json(
                    { success: false, message: "A video or thumbnail cannot be added to an image post" },
                    { status: 400 }
                );
            }

            if (images) {
                const oldIds = post.images.map((image) => image.fileId);
                const newIds = images.map((image) => image.fileId);

                if (oldIds.join(",") !== newIds.join(",")) {
                    removedFileIds.push(...oldIds.filter((id) => !newIds.includes(id)));
                    post.images = images;
                    changed = true;
                }
            }
        }

        if (!changed) {
            return NextResponse.json(
                { success: false, message: "Nothing to update" },
                { status: 400 }
            );
        }

        await post.save();

        await deleteImageKitFiles(removedFileIds);

        return NextResponse.json({
            success: true,
            message: "Post updated successfully",
            data: {
                post: {
                    id: post._id.toString(),
                    caption: post.caption ?? "",
                    assets: {
                        images: post.images.map((image) => image.url),
                        video: post.video?.url ?? null,
                        thumbnail: post.thumbnail?.url ?? null,
                    },
                    updatedAt: post.updatedAt,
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

        console.error("update post error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}