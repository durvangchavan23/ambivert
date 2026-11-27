import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist, { DEFAULT_PLAYLIST_NAME } from "@/model/playlist.model";
import PlaylistItem from "@/model/playlistItem.model";

// playlist names are compared ignoring case, same as the unique index
const NAME_COLLATION = { locale: "en", strength: 2 } as const;

const nameSchema = z
  .string()
  .trim()
  .min(1, "Playlist name cannot be empty")
  .max(50, "Playlist name must be at most 50 characters");

export async function DELETE(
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

    // read the name from the url (spaces and special characters arrive encoded)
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

    // the default playlist cannot be deleted
    if (name.toLowerCase() === DEFAULT_PLAYLIST_NAME) {
      return NextResponse.json(
        { success: false, message: "The saved playlist cannot be deleted" },
        { status: 400 }
      );
    }

    await dbConnect();

    const userObjectId = new Types.ObjectId(session.user.id);

    // find the playlist, only this user's playlists can match,
    // so someone else's playlist with the same name gives "not found"
    const playlist = await Playlist.findOne({ owner: userObjectId, name })
      .collation(NAME_COLLATION)
      .select("_id")
      .lean();

    if (!playlist) {
      return NextResponse.json(
        { success: false, message: "Playlist not found" },
        { status: 404 }
      );
    }

    // delete the items first, the playlist goes last so a failed delete can be retried
    const firstDelete = await PlaylistItem.deleteMany({ playlist: playlist._id });
    await Playlist.deleteOne({ _id: playlist._id, owner: userObjectId });

    // sweep once more, in case something was saved into it while it was being deleted
    const secondDelete = await PlaylistItem.deleteMany({ playlist: playlist._id });

    return NextResponse.json({
      success: true,
      message: "Playlist deleted successfully",
      data: { deletedItems: firstDelete.deletedCount + secondDelete.deletedCount },
    });
  } catch (error) {
    console.error("delete playlist error:", error);
    return NextResponse.json(
      { success: false, message: "Something went wrong" },
      { status: 500 }
    );
  }
}