import { NextResponse } from "next/server";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import User from "@/model/user.model";

export async function GET() {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        await dbConnect();

        // only these fields are read, so the email and the password are never touched
        const user = await User.findById(session.user.id)
            .select("name username bio avatar role")
            .lean();

        if (!user) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        return NextResponse.json(
            {
                success: true,
                message: "User fetched successfully",
                data: {
                    user: {
                        id: user._id.toString(),
                        username: user.username,
                        name: user.name,
                        bio: user.bio ?? "",
                        avatar: user.avatar ?? null,
                        role: user.role,
                    },
                },
            },
            // this is the logged in user's own data, it must never be cached
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        console.error("fetch current user error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}