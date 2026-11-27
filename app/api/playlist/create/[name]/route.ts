import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist, { MAX_PLAYLISTS_PER_USER } from "@/model/playlist.model";

const NAME_COLLATION = { locale: "en", strength: 2 } as const;

const nameSchema = z
    .string()
    .trim()
    .min(1, "Playlist name cannot be empty")
    .max(50, "Playlist name must be at most 50 characters")
    .refine((value) => !value.includes("/"), "Playlist name cannot contain /");

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ name: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { name: rawName } = await params;

        let decodedName = rawName;
        try {
            decodedName = decodeURIComponent(rawName);
        } catch {
            // not an encoded value, use it as it is
        }

        const parsedName = nameSchema.safeParse(decodedName);
        if (!parsedName.success) {
            return NextResponse.json(
                { success: false, message: parsedName.error.issues[0].message },
                { status: 400 }
            );
        }

        const name = parsedName.data;
        const userObjectId = new Types.ObjectId(session.user.id);

        await dbConnect();

        // the user must not already have a playlist with this name
        const alreadyExists = await Playlist.exists({
            owner: userObjectId,
            name,
        }).collation(NAME_COLLATION);

        if (alreadyExists) {
            return NextResponse.json(
                { success: false, message: `You already have a playlist named ${name}` },
                { status: 409 }
            );
        }

        // a user can have a limited number of playlists
        const playlistCount = await Playlist.countDocuments({ owner: userObjectId });
        if (playlistCount >= MAX_PLAYLISTS_PER_USER) {
            return NextResponse.json(
                {
                    success: false,
                    message: `You can have at most ${MAX_PLAYLISTS_PER_USER} playlists`,
                },
                { status: 400 }
            );
        }

        // create the playlist (empty, items are added later)
        const playlist = await Playlist.create({ owner: userObjectId, name });

        return NextResponse.json(
            {
                success: true,
                message: "Playlist created successfully",
                data: {
                    playlist: {
                        id: playlist._id.toString(),
                        name: playlist.name,
                        createdAt: playlist.createdAt,
                    },
                },
            },
            { status: 201 }
        );
    } catch (error: unknown) {
        // two requests created the same name at the same moment,
        // the unique index blocked the second one
        if ((error as { code?: number }).code === 11000) {
            return NextResponse.json(
                { success: false, message: "You already have a playlist with this name" },
                { status: 409 }
            );
        }

        console.error("create playlist error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}