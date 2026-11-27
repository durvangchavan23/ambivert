import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist, { DEFAULT_PLAYLIST_NAME } from "@/model/playlist.model";

// playlist names are compared ignoring case, same as the unique index
const NAME_COLLATION = { locale: "en", strength: 2 } as const;

const bodySchema = z.object({
    playlistId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid playlist id"),
    name: z
        .string()
        .trim()
        .min(1, "Playlist name cannot be empty")
        .max(50, "Playlist name must be at most 50 characters")
        .refine((value) => !value.includes("/"), "Playlist name cannot contain /"),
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
        const parsed = bodySchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { success: false, message: parsed.error.issues[0].message },
                { status: 400 }
            );
        }

        const { name } = parsed.data;
        const playlistObjectId = new Types.ObjectId(parsed.data.playlistId);
        const userObjectId = new Types.ObjectId(session.user.id);

        await dbConnect();

        // only the owner can find the playlist, someone else's playlist gives "not found"
        const playlist = await Playlist.findOne({
            _id: playlistObjectId,
            owner: userObjectId,
        });

        if (!playlist) {
            return NextResponse.json(
                { success: false, message: "Playlist not found" },
                { status: 404 }
            );
        }

        // the default playlist cannot be renamed, and no other playlist can take its name
        if (playlist.name.toLowerCase() === DEFAULT_PLAYLIST_NAME) {
            return NextResponse.json(
                { success: false, message: "The saved playlist cannot be renamed" },
                { status: 400 }
            );
        }

        if (name.toLowerCase() === DEFAULT_PLAYLIST_NAME) {
            return NextResponse.json(
                { success: false, message: "The name saved is reserved" },
                { status: 400 }
            );
        }

        // same name as now, nothing to change
        if (name === playlist.name) {
            return NextResponse.json(
                { success: false, message: "Nothing to update" },
                { status: 400 }
            );
        }

        // another playlist of this user already has this name (ignoring case)
        const alreadyExists = await Playlist.exists({
            owner: userObjectId,
            name,
            _id: { $ne: playlistObjectId },
        }).collation(NAME_COLLATION);

        if (alreadyExists) {
            return NextResponse.json(
                { success: false, message: `You already have a playlist named ${name}` },
                { status: 409 }
            );
        }

        // only the name changes, the saved items point to the playlist by id
        playlist.name = name;
        await playlist.save();

        return NextResponse.json({
            success: true,
            message: "Playlist renamed successfully",
            data: {
                playlist: {
                    id: playlist._id.toString(),
                    name: playlist.name,
                    updatedAt: playlist.updatedAt,
                },
            },
        });
    } catch (error: unknown) {
        // two requests took the same name at the same moment,
        // the unique index blocked the second one
        if ((error as { code?: number }).code === 11000) {
            return NextResponse.json(
                { success: false, message: "You already have a playlist with this name" },
                { status: 409 }
            );
        }

        console.error("rename playlist error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}