import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import dbConnect from "@/db/db";
import { signupSchema } from "@/schemas/signup";
import User from "@/model/user.model";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => null);

        if (!body) {
            return NextResponse.json(
                { success: false, message: "Invalid request body" },
                { status: 400 }
            );
        }

        const parsed = signupSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { name, username, email, password } = parsed.data;

        await dbConnect();

        const existing = await User.findOne({ $or: [{ email }, { username }] })
            .select("email username")
            .lean();

        if (existing) {
            const message =
                existing.email === email
                    ? "Email already in use"
                    : "Username already taken";

            return NextResponse.json({ success: false, message }, { status: 409 });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name,
            username,
            email,
            password: hashedPassword,
        });

        return NextResponse.json(
            {
                success: true,
                message: "Account created successfully",
                data: {
                    user: {
                        id: user._id.toString(),
                        name: user.name,
                        username: user.username,
                        email: user.email,
                    },
                },
            },
            { status: 201 }
        );
    } catch (error: unknown) {
        const mongoError = error as {
            code?: number;
            keyPattern?: Record<string, number>;
        };

        if (mongoError.code === 11000) {
            const message = mongoError.keyPattern?.email
                ? "Email already in use"
                : "Username already taken";

            return NextResponse.json({ success: false, message }, { status: 409 });
        }

        console.error("signup error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}