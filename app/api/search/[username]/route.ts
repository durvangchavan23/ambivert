import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/db/db";
import User from "@/model/user.model";

// at most this many users come back, fewer (or none) if fewer match
const SEARCH_LIMIT = 15;

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ username: string }> }
) {
    try {
        const { username: rawUsername } = await params;
        const username = rawUsername.trim().toLowerCase();

        // text a username can't contain can't match anyone, so it is an empty list, not an error
        if (!/^[a-z0-9_]{1,10}$/.test(username)) {
            return NextResponse.json({
                success: true,
                message: "Users fetched successfully",
                data: { users: [] },
            });
        }

        await dbConnect();

        // usernames that start with the text, alphabetical (uses the username index)
        const users = await User.find({ username: { $regex: `^${username}` } })
            .select("username name avatar")
            .sort({ username: 1 })
            .limit(SEARCH_LIMIT)
            .lean();

        return NextResponse.json({
            success: true,
            message: "Users fetched successfully",
            data: {
                users: users.map((user) => ({
                    id: user._id.toString(),
                    username: user.username,
                    name: user.name,
                    avatar: user.avatar?.url ?? null,
                })),
            },
        });
    } catch (error) {
        console.error("search users error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}