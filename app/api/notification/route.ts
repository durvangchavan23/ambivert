import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Notification from "@/model/notification.model";

// export const runtime = "nodejs";

const querySchema = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    // cursor looks like "<createdAtMs>_<notificationId>"
    cursor: z
        .string()
        .regex(/^\d+_[0-9a-fA-F]{24}$/, "Invalid cursor")
        .optional(),
});

type PopulatedActor = {
    username: string;
    avatar?: {
        url?: string;
    };
};

export async function GET(req: NextRequest) {
    try {
        // Authentication is required.
        const session = await auth();

        if (!session?.user?.id || !Types.ObjectId.isValid(session.user.id)) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const parsedQuery = querySchema.safeParse(
            Object.fromEntries(req.nextUrl.searchParams)
        );

        if (!parsedQuery.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: parsedQuery.error.issues[0].message,
                },
                { status: 400 }
            );
        }

        const { limit, cursor } = parsedQuery.data;
        const userObjectId = new Types.ObjectId(session.user.id);

        await dbConnect();

        // Only fetch notifications belonging to the authenticated user.
        const filter: Record<string, unknown> = {
            recipient: userObjectId,
        };

        // Cursor pagination: newest first.
        if (cursor) {
            const [time, id] = cursor.split("_");
            const cursorDate = new Date(Number(time));

            if (Number.isNaN(cursorDate.getTime())) {
                return NextResponse.json(
                    { success: false, message: "Invalid cursor" },
                    { status: 400 }
                );
            }

            filter.$or = [
                { createdAt: { $lt: cursorDate } },
                {
                    createdAt: cursorDate,
                    _id: { $lt: new Types.ObjectId(id) },
                },
            ];
        }

        const found = await Notification.find(filter)
            .populate<{ actor: PopulatedActor | null }>(
                "actor",
                "username avatar.url"
            )
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit + 1)
            .lean();

        const hasMore = found.length > limit;
        const page = hasMore ? found.slice(0, limit) : found;

        const notifications = page.map((notification) => ({
            id: notification._id.toString(),

            actor: notification.actor
                ? {
                    username: notification.actor.username,
                    avatar: notification.actor.avatar?.url ?? null,
                }
                : null,

            type: notification.type,

            target: {
                contentType: notification.target.contentType,
                contentId: notification.target.contentId.toString(),
            },

            message: notification.message,
            isRead: notification.isRead,
            createdAt: notification.createdAt,
        }));

        const last = page[page.length - 1];

        const nextCursor =
            hasMore && last?.createdAt
                ? `${new Date(last.createdAt).getTime()}_${last._id.toString()}`
                : null;

        return NextResponse.json({
            success: true,
            message: "Notifications fetched successfully",
            data: {
                notifications,
                nextCursor,
                hasMore,
            },
        });
    } catch (error) {
        console.error("fetch notifications error:", error);

        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}