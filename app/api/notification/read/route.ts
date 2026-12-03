import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Notification from "@/model/notification.model";

// export const runtime = "nodejs";

export async function PATCH() {
    try {
        const session = await auth();

        if (!session?.user?.id || !Types.ObjectId.isValid(session.user.id)) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        await dbConnect();

        const result = await Notification.updateMany(
            {
                recipient: new Types.ObjectId(session.user.id),
                isRead: false,
            },
            {
                $set: { isRead: true },
            }
        );

        return NextResponse.json({
            success: true,
            message: "Notifications marked as read",
            data: {
                modifiedCount: result.modifiedCount,
            },
        });
    } catch (error) {
        console.error("mark notifications as read error:", error);

        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}