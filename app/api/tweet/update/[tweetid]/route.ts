import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Tweet from "@/model/tweet.model";
import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";

const imageKitUrl = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");

const isImageKitUrl = (url: string) =>
    Boolean(imageKitUrl) && url.startsWith(`${imageKitUrl}/`);

const tweetIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid tweet id");

const updateTweetSchema = z.object({
    content: z
        .string()
        .trim()
        .min(1, "Tweet cannot be empty")
        .max(280, "Tweet must be at most 280 characters")
        .optional(),
    media: z
        .object({
            type: z.enum(["image", "video"], {
                message: "Media type must be image or video",
            }),
            url: z
                .string()
                .url("Invalid media url")
                .refine(isImageKitUrl, "Media must be uploaded to ImageKit"),
            fileId: z.string().min(1, "Media fileId is required"),
        })
        .nullable()
        .optional(),
});

export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ tweetid: string }> }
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
            console.error("update tweet: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is missing");
            return NextResponse.json(
                { success: false, message: "Upload service is not configured" },
                { status: 500 }
            );
        }

        const { tweetid } = await params;
        const parsedId = tweetIdSchema.safeParse(tweetid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        const body = await req.json().catch(() => null);
        const parsed = updateTweetSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { content, media } = parsed.data;

        await dbConnect();

        const tweet = await Tweet.findById(parsedId.data);
        if (!tweet) {
            return NextResponse.json(
                { success: false, message: "Tweet not found" },
                { status: 404 }
            );
        }

        const isAuthor = tweet.author.toString() === session.user.id;
        const isAdmin = session.user.role === "admin";

        if (!isAuthor && !isAdmin) {
            return NextResponse.json(
                { success: false, message: "You are not allowed to update this tweet" },
                { status: 403 }
            );
        }

        const oldFileId = tweet.media?.fileId ?? null;

        const contentChanged = content !== undefined && content !== tweet.content;
        const mediaChanged =
            media !== undefined && (media?.fileId ?? null) !== oldFileId;

        if (!contentChanged && !mediaChanged) {
            return NextResponse.json(
                { success: false, message: "Nothing to update" },
                { status: 400 }
            );
        }

        if (contentChanged) tweet.content = content;
        if (mediaChanged) tweet.media = media ?? null; // null removes the media

        await tweet.save();

        // the old file is no longer used, delete it from ImageKit
        if (mediaChanged && oldFileId) {
            await deleteImageKitFiles([oldFileId]);
        }

        return NextResponse.json({
            success: true,
            message: "Tweet updated successfully",
            data: {
                tweet: {
                    id: tweet._id.toString(),
                    content: tweet.content,
                    media: tweet.media
                        ? { type: tweet.media.type, url: tweet.media.url }
                        : null,
                    updatedAt: tweet.updatedAt,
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

        console.error("update tweet error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}