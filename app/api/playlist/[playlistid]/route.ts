import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist, { DEFAULT_PLAYLIST_NAME } from "@/model/playlist.model";

const playlistIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid playlist id");

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ playlistid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { playlistid } = await params;
        const parsedId = playlistIdSchema.safeParse(playlistid);
        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        await dbConnect();

        const playlist = await Playlist.findById(parsedId.data)
            .select("owner name")
            .lean();

        if (!playlist) {
            return NextResponse.json(
                { success: false, message: "Playlist not found" },
                { status: 404 }
            );
        }

        // the playlist exists but it is someone else's
        if (playlist.owner.toString() !== session.user.id) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This playlist does not belong to the current logged in user",
                },
                { status: 403 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Playlist fetched successfully",
            data: {
                playlist: {
                    id: playlist._id.toString(),
                    name: playlist.name,
                    isDefault: playlist.name.toLowerCase() === DEFAULT_PLAYLIST_NAME,
                },
            },
        });
    } catch (error) {
        console.error("fetch playlist error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}