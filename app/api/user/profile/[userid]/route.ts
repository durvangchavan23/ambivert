import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import User from "@/model/user.model";
import Follow from "@/model/follow.model";
import Post from "@/model/post.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import PlaylistItem from "@/model/playlistItem.model";
import Playlist, { DEFAULT_PLAYLIST_NAME } from "@/model/playlist.model";

const POSTS_LIMIT = 10;

const userIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid user id");

type PostItem = {
    id: Types.ObjectId;
    caption: string;
    createdAt: Date;
    assets: {
        images: string[];
        video: string | null;
        thumbnail: string | null;
    };
    likesCount: number;
    commentsCount: number;
    isLiked: boolean;
    isSaved: boolean;
};

type ProfileResult = {
    id: Types.ObjectId;
    username: string;
    name: string;
    bio: string;
    avatar: string | null;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    defaultPlaylistId: Types.ObjectId | null;
    posts: PostItem[];
};

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ userid: string }> }
) {
    console.log("🔥 PROFILE API ROUTE HIT 🔥");

    try {
        const { userid } = await params;

        const parsedId = userIdSchema.safeParse(userid);

        if (!parsedId.success) {
            return NextResponse.json(
                { success: false, message: parsedId.error.issues[0].message },
                { status: 400 }
            );
        }

        const session = await auth();
        const viewerId = session?.user?.id
            ? new Types.ObjectId(session.user.id)
            : null;

        await dbConnect();

        const postsPipeline: PipelineStage.FacetPipelineStage[] = [
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: POSTS_LIMIT + 1 }, // one extra to know if there are more posts

            // number of likes on each post
            {
                $lookup: {
                    from: Like.collection.name,
                    localField: "_id",
                    foreignField: "post",
                    pipeline: [{ $count: "count" }],
                    as: "likes",
                },
            },

            // number of top-level comments on each post (replies are not counted)
            {
                $lookup: {
                    from: Comment.collection.name,
                    localField: "_id",
                    foreignField: "post",
                    pipeline: [{ $match: { parentComment: null } }, { $count: "count" }],
                    as: "comments",
                },
            },
        ];

        // did the current user like and save each post (saved in any playlist)
        if (viewerId) {
            postsPipeline.push(
                {
                    $lookup: {
                        from: Like.collection.name,
                        localField: "_id",
                        foreignField: "post",
                        pipeline: [{ $match: { user: viewerId } }, { $limit: 1 }],
                        as: "myLike",
                    },
                },
                {
                    $lookup: {
                        from: PlaylistItem.collection.name,
                        localField: "_id",
                        foreignField: "post",
                        pipeline: [{ $match: { owner: viewerId } }, { $limit: 1 }],
                        as: "mySave",
                    },
                }
            );
        }

        postsPipeline.push({
            $project: {
                _id: 0,
                id: "$_id",
                caption: { $ifNull: ["$caption", ""] },
                createdAt: 1,
                assets: {
                    images: {
                        $map: {
                            input: { $ifNull: ["$images", []] },
                            as: "image",
                            in: "$$image.url",
                        },
                    },
                    video: { $ifNull: ["$video.url", null] },
                    thumbnail: { $ifNull: ["$thumbnail.url", null] },
                },
                likesCount: { $ifNull: [{ $first: "$likes.count" }, 0] },
                commentsCount: { $ifNull: [{ $first: "$comments.count" }, 0] },
                isLiked: { $gt: [{ $size: { $ifNull: ["$myLike", []] } }, 0] },
                isSaved: { $gt: [{ $size: { $ifNull: ["$mySave", []] } }, 0] },
            },
        });

        // one pipeline on the user: profile + counts + follow status + posts
        const pipeline: PipelineStage[] = [
            { $match: { _id: new Types.ObjectId(parsedId.data) } },

            // followers count
            {
                $lookup: {
                    from: Follow.collection.name,
                    localField: "_id",
                    foreignField: "following",
                    pipeline: [{ $count: "count" }],
                    as: "followers",
                },
            },

            // following count
            {
                $lookup: {
                    from: Follow.collection.name,
                    localField: "_id",
                    foreignField: "follower",
                    pipeline: [{ $count: "count" }],
                    as: "followingList",
                },
            },

            // find the user's default saved playlist
            {
                $lookup: {
                    from: Playlist.collection.name,
                    let: { profileUserId: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$owner", "$$profileUserId"] },
                                        {
                                            $eq: [
                                                { $toLower: "$name" },
                                                DEFAULT_PLAYLIST_NAME.toLowerCase(),
                                            ],
                                        },
                                    ],
                                },
                            },
                        },
                        { $limit: 1 },
                        { $project: { _id: 1 } },
                    ],
                    as: "defaultPlaylist",
                },
            },
        ];

        // does the current user follow this profile
        if (viewerId) {
            pipeline.push({
                $lookup: {
                    from: Follow.collection.name,
                    localField: "_id",
                    foreignField: "following",
                    pipeline: [{ $match: { follower: viewerId } }, { $limit: 1 }],
                    as: "myFollow",
                },
            });
        }

        pipeline.push(
            // first posts of this user
            {
                $lookup: {
                    from: Post.collection.name,
                    localField: "_id",
                    foreignField: "author",
                    pipeline: postsPipeline,
                    as: "posts",
                },
            },

            {
                $project: {
                    _id: 0,
                    id: "$_id",
                    username: 1,
                    name: 1,
                    bio: { $ifNull: ["$bio", ""] },
                    avatar: { $ifNull: ["$avatar.url", null] },
                    followersCount: { $ifNull: [{ $first: "$followers.count" }, 0] },
                    followingCount: { $ifNull: [{ $first: "$followingList.count" }, 0] },
                    isFollowing: { $gt: [{ $size: { $ifNull: ["$myFollow", []] } }, 0] },
                    defaultPlaylistId: {
                        $ifNull: [{ $first: "$defaultPlaylist._id" }, null],
                    },
                    posts: 1,
                },
            }
        );

        const [profile] = await User.aggregate<ProfileResult>(pipeline);

        if (!profile) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        const hasMore = profile.posts.length > POSTS_LIMIT;
        const page = hasMore ? profile.posts.slice(0, POSTS_LIMIT) : profile.posts;

        const last = page[page.length - 1];
        const postsNextCursor =
            hasMore && last
                ? `${new Date(last.createdAt).getTime()}_${last.id.toString()}`
                : null;

        // the same author goes on every post
        const author = {
            id: profile.id.toString(),
            username: profile.username,
            avatar: profile.avatar,
        };

        const posts = page.map((post) => ({
            ...post,
            author,
            isFollowing: profile.isFollowing,
        }));

        return NextResponse.json({
            success: true,
            message: "Profile fetched successfully",
            data: {
                user: {
                    id: profile.id.toString(),
                    username: profile.username,
                    name: profile.name,
                    bio: profile.bio,
                    avatar: profile.avatar,
                    followersCount: profile.followersCount,
                    followingCount: profile.followingCount,
                    isFollowing: profile.isFollowing,
                    defaultPlaylistId: profile.defaultPlaylistId?.toString() ?? null,
                },
                posts,
                postsNextCursor,
                hasMorePosts: hasMore,
            },
        });
    } catch (error) {
        console.error("fetch profile error:", error);
        return NextResponse.json(
            { success: false, message: "Something went wrong while fetching profile" },
            { status: 500 }
        );
    }
}