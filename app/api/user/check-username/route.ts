import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/db/db";
import { usernameSchema } from "@/schemas/signup";
import User from "@/model/user.model";

export async function GET(req: NextRequest) {
    try {
        const username = req.nextUrl.searchParams.get("username") ?? "";

        // validate
        const parsed = usernameSchema.safeParse(username);
        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: parsed.error.issues[0].message,
                    data: { available: false },
                },
                { status: 400 }
            );
        }

        await dbConnect();
        
        const taken = await User.exists({ username: parsed.data });

        return NextResponse.json({
            success: true,
            message: taken ? "Username is already taken" : "Username is available",
            data: { available: !taken },
        });
    } catch (error) {
        console.error("check-username error:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Something went wrong",
                data: null,
            },
            { status: 500 }
        );
    }
}