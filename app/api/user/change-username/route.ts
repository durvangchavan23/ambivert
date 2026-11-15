import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/db/db";
import { usernameSchema } from "@/schemas/signup";
import { z } from "zod";

import { auth } from "../../auth/[...nextauth]/option";
import User from "@/model/user.model";
const changeUsernameSchema = z.object({
    username: usernameSchema,
});

export async function PATCH(req: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const body = await req.json().catch(() => null);
        const parsed = changeUsernameSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { username } = parsed.data;

        if (username === session.user.username) {
            return NextResponse.json(
                { success: false, message: "This is already your username" },
                { status: 400 }
            );
        }

        await dbConnect();
        const taken = await User.exists({ username });
        if (taken) {
            return NextResponse.json(
                { success: false, message: "Username already taken" },
                { status: 409 }
            );
        }

        const user = await User.findByIdAndUpdate(
            session.user.id,
            { username },
            { new: true, runValidators: true }
        ).select("username");

        if (!user) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Username updated successfully",
            data: { username: user.username },
        });
    } catch (error: unknown) {
        if ((error as { code?: number }).code === 11000) {
            return NextResponse.json(
                { success: false, message: "Username already taken" },
                { status: 409 }
            );
        }

        console.error("change-username error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong while updating username" },
            { status: 500 }
        );
    }
}