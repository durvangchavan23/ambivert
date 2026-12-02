import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import User from "@/model/user.model";
import { usernameSchema } from "@/schemas/signup";
import { deleteImageKitFiles } from "@/lib/deleteImageKitFiles";

const imageKitUrl = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(
    /\/+$/,
    ""
);

const isImageKitUrl = (url: string) =>
    Boolean(imageKitUrl) && url.startsWith(`${imageKitUrl}/`);

const userIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid user id");

// every field is optional, email and everything else that is sent is ignored
const editProfileSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Name is required")
        .max(50, "Name must be at most 50 characters")
        .optional(),
    username: usernameSchema.optional(),
    bio: z
        .string()
        .trim()
        .max(160, "Bio must be at most 160 characters")
        .optional(),
    // an object sets or replaces the avatar, null removes it
    avatar: z
        .object({
            url: z
                .string()
                .url("Invalid avatar url")
                .refine(isImageKitUrl, "Avatar must be uploaded to ImageKit"),
            fileId: z.string().min(1, "Avatar fileId is required"),
        })
        .nullable()
        .optional(),
});

export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ userid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        // the ImageKit url check needs this variable
        if (!imageKitUrl) {
            console.error("edit profile: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is missing");
            return NextResponse.json(
                { success: false, message: "Upload service is not configured" },
                { status: 500 }
            );
        }

        const { userid } = await params;
        const parsedId = userIdSchema.safeParse(userid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        // only the owner of the profile or an admin can edit it
        const targetId = new Types.ObjectId(parsedId.data);
        const isOwner = targetId.toString() === session.user.id;
        const isAdmin = session.user.role === "admin";

        if (!isOwner && !isAdmin) {
            return NextResponse.json(
                { success: false, message: "You are not allowed to edit this profile" },
                { status: 403 }
            );
        }

        const body = await req.json().catch(() => null);
        const parsed = editProfileSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { name, username, bio, avatar } = parsed.data;

        await dbConnect();

        const user = await User.findById(targetId)
            .select("name username bio avatar")
            .lean();

        if (!user) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        // only the fields that really changed go into the update
        const updates: Record<string, unknown> = {};

        if (name !== undefined && name !== user.name) {
            updates.name = name;
        }

        if (bio !== undefined && bio !== (user.bio ?? "")) {
            updates.bio = bio;
        }

        if (username !== undefined && username !== user.username) {
            const usernameTaken = await User.exists({
                username,
                _id: { $ne: targetId },
            });

            if (usernameTaken) {
                return NextResponse.json(
                    { success: false, message: "Username already taken" },
                    { status: 409 }
                );
            }

            updates.username = username;
        }

        const oldAvatarFileId = user.avatar?.fileId ?? null;
        const avatarChanged =
            avatar !== undefined && (avatar?.fileId ?? null) !== oldAvatarFileId;

        if (avatarChanged) {
            updates.avatar = avatar ?? null;
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json(
                { success: false, message: "Nothing to save" },
                { status: 400 }
            );
        }

        const updated = await User.findByIdAndUpdate(
            targetId,
            { $set: updates },
            { new: true, runValidators: true }
        ).select("name username bio avatar");

        if (!updated) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        // the old avatar file is no longer used, delete it from ImageKit
        if (avatarChanged && oldAvatarFileId) {
            await deleteImageKitFiles([oldAvatarFileId]);
        }

        return NextResponse.json({
            success: true,
            message: "Profile updated successfully",
            data: {
                user: {
                    id: updated._id.toString(),
                    username: updated.username,
                    name: updated.name,
                    bio: updated.bio ?? "",
                    avatar: updated.avatar?.url ?? null,
                },
            },
        });
    } catch (error: unknown) {
        // two requests took the same username at the same moment,
        // the unique index blocked the second one
        if ((error as { code?: number }).code === 11000) {
            return NextResponse.json(
                { success: false, message: "Username already taken" },
                { status: 409 }
            );
        }

        console.error("edit profile error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}