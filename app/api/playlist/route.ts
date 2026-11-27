import { NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { auth } from "../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Playlist, { DEFAULT_PLAYLIST_NAME } from "@/model/playlist.model";
import PlaylistItem from "@/model/playlistItem.model";

type PlaylistResult = {
    id: Types.ObjectId;
    name: string;
    isDefault: boolean;
    itemsCount: number;
    createdAt: Date;
};

export async function GET() {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const userObjectId = new Types.ObjectId(session.user.id);

        await dbConnect();

        // only the playlists of the logged in user, the saved playlist first, then newest first
        const pipeline: PipelineStage[] = [
            { $match: { owner: userObjectId } },
            {
                $addFields: {
                    isDefault: { $eq: [{ $toLower: "$name" }, DEFAULT_PLAYLIST_NAME] },
                },
            },
            { $sort: { isDefault: -1, createdAt: -1 } },

            // number of items saved in each playlist
            {
                $lookup: {
                    from: PlaylistItem.collection.name,
                    localField: "_id",
                    foreignField: "playlist",
                    pipeline: [{ $count: "count" }],
                    as: "items",
                },
            },

            {
                $project: {
                    _id: 0,
                    id: "$_id",
                    name: 1,
                    isDefault: 1,
                    createdAt: 1,
                    itemsCount: { $ifNull: [{ $first: "$items.count" }, 0] },
                },
            },
        ];

        const playlists = await Playlist.aggregate<PlaylistResult>(pipeline);

        return NextResponse.json({
            success: true,
            message: "Playlists fetched successfully",
            data: { playlists },
        });
    } catch (error) {
        console.error("fetch playlists error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong" },
            { status: 500 }
        );
    }
}