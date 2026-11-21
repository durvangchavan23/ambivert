import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Tweet from "@/model/tweet.model";
import User from "@/model/user.model";

const DUPLICATE_WINDOW_MS = 10 * 1000;

const imageKitUrl = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");

const isImageKitUrl = (url: string) =>
    Boolean(imageKitUrl) && url.startsWith(`${imageKitUrl}/`);

const createTweetSchema = z.object({
    content: z
        .string()
        .trim()
        .min(1, "Tweet cannot be empty")
        .max(280, "Tweet must be at most 280 characters"),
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
        .optional(),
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
            console.error("create tweet: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is missing");
            return NextResponse.json(
                { success: false, message: "Upload service is not configured" },
                { status: 500 }
            );
        }

        const body = await req.json().catch(() => null);
        const parsed = createTweetSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { content, media } = parsed.data;

        await dbConnect();

        const [user, duplicate] = await Promise.all([
            User.findById(userId).select("username avatar").lean(),
            Tweet.exists({
                author: userId,
                content,
                "media.fileId": media?.fileId ?? null,
                createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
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
                { success: false, message: "You already posted this tweet" },
                { status: 409 }
            );
        }

        const tweet = await Tweet.create({
            author: userId,
            content,
            media: media ?? null,
        });

        return NextResponse.json(
            {
                success: true,
                message: "Tweet created successfully",
                data: {
                    tweet: {
                        id: tweet._id.toString(),
                        content: tweet.content,
                        createdAt: tweet.createdAt,
                        media: tweet.media
                            ? { type: tweet.media.type, url: tweet.media.url }
                            : null,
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

        console.error("create tweet error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}