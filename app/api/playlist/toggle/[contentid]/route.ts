import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist, { DEFAULT_PLAYLIST_NAME } from "@/model/playlist.model";
import PlaylistItem from "@/model/playlistItem.model";
import Post from "@/model/post.model";
import Tweet from "@/model/tweet.model";

// playlist names are compared ignoring case, same as the unique index
const NAME_COLLATION = { locale: "en", strength: 2 } as const;

const paramsSchema = z.object({
    contentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid content id"),
    type: z.enum(["post", "tweet"], {
        message: "Type must be post or tweet",
    }),
});

// the body is optional, without a name it uses the "saved" playlist
const bodySchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Playlist name cannot be empty")
        .max(50, "Playlist name must be at most 50 characters")
        .refine((value) => !value.includes("/"), "Playlist name cannot contain /")
        .default(DEFAULT_PLAYLIST_NAME),
});

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ contentid: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const { contentid } = await params;
        const parsedParams = paramsSchema.safeParse({
            contentId: contentid,
            type: req.nextUrl.searchParams.get("type"),
        });
        if (!parsedParams.success) {
            return NextResponse.json(
                { success: false, message: parsedParams.error.issues[0].message },
                { status: 400 }
            );
        }

        const body = await req.json().catch(() => null);
        const parsedBody = bodySchema.safeParse(body ?? {});
        if (!parsedBody.success) {
            return NextResponse.json(
                { success: false, message: parsedBody.error.issues[0].message },
                { status: 400 }
            );
        }

        const { type } = parsedParams.data;
        const { name } = parsedBody.data;
        const isDefaultPlaylist = name.toLowerCase() === DEFAULT_PLAYLIST_NAME;
        const contentObjectId = new Types.ObjectId(parsedParams.data.contentId);
        const userObjectId = new Types.ObjectId(session.user.id);

        await dbConnect();

        let playlist = await Playlist.findOne({
            owner: userObjectId,
            name,
        }).collation(NAME_COLLATION);

        // only the saved playlist is created automatically,
        // any other playlist has to be made with the create API first
        if (!playlist && !isDefaultPlaylist) {
            return NextResponse.json(
                { success: false, message: "Playlist not found" },
                { status: 404 }
            );
        }

        // playlist exists and the item is in it -> remove it (unsave)
        if (playlist) {
            const removed = await PlaylistItem.findOneAndDelete({
                playlist: playlist._id,
                [type]: contentObjectId,
            });

            if (removed) {
                // is it still saved in another playlist of this user?
                const isSaved = Boolean(
                    await PlaylistItem.exists({
                        owner: userObjectId,
                        [type]: contentObjectId,
                    })
                );

                return NextResponse.json({
                    success: true,
                    message: `Removed from ${playlist.name}`,
                    data: {
                        saved: false,
                        isSaved,
                        playlist: { id: playlist._id.toString(), name: playlist.name },
                    },
                });
            }
        }

        // not saved yet, the post or tweet must exist
        const contentExists =
            type === "post"
                ? await Post.exists({ _id: contentObjectId })
                : await Tweet.exists({ _id: contentObjectId });

        if (!contentExists) {
            return NextResponse.json(
                {
                    success: false,
                    message: type === "post" ? "Post not found" : "Tweet not found",
                },
                { status: 404 }
            );
        }

        // first save: create the saved playlist
        if (!playlist) {
            try {
                playlist = await Playlist.create({
                    owner: userObjectId,
                    name: DEFAULT_PLAYLIST_NAME,
                });
            } catch (error: unknown) {
                // two requests created it at the same moment,
                // the unique index blocked the second one, so just read the existing one
                if ((error as { code?: number }).code !== 11000) throw error;

                playlist = await Playlist.findOne({
                    owner: userObjectId,
                    name: DEFAULT_PLAYLIST_NAME,
                }).collation(NAME_COLLATION);

                if (!playlist) throw error;
            }
        }

        // add the item to the playlist
        try {
            await PlaylistItem.create({
                playlist: playlist._id,
                owner: userObjectId,
                [type]: contentObjectId,
            });
        } catch (error: unknown) {
            // double click: the unique index blocked the duplicate, it is already saved
            if ((error as { code?: number }).code !== 11000) throw error;
        }

        return NextResponse.json({
            success: true,
            message: `Saved to ${playlist.name}`,
            data: {
                saved: true,
                isSaved: true,
                playlist: { id: playlist._id.toString(), name: playlist.name },
            },
        });
    } catch (error) {
        console.error("save to playlist error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}