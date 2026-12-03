import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Notification from "@/model/notification.model";

// export const runtime = "nodejs";

export async function GET() {
    try {
        const session = await auth();

        if (!session?.user?.id || !Types.ObjectId.isValid(session.user.id)) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        await dbConnect();

        const hasUnread = Boolean(
            await Notification.exists({
                recipient: new Types.ObjectId(session.user.id),
                isRead: false,
            })
        );

        return NextResponse.json({
            success: true,
            message: "Unread notification status fetched successfully",
            data: { hasUnread },
        });
    } catch (error) {
        console.error("fetch unread notifications error:", error);

        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}