import { NextRequest, NextResponse } from "next/server";
import { Types, PipelineStage } from "mongoose";
import { z } from "zod";
import { auth } from "../../../auth/[...nextauth]/option";
import dbConnect from "@/db/db";
import Tweet from "@/model/tweet.model";
import User from "@/model/user.model";
import Like from "@/model/like.model";
import Comment from "@/model/comment.model";
import Follow from "@/model/follow.model";
import PlaylistItem from "@/model/playlistItem.model";

const userIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid user id");

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  // cursor looks like "<createdAtMs>_<tweetId>"
  cursor: z
    .string()
    .regex(/^\d+_[0-9a-fA-F]{24}$/, "Invalid cursor")
    .optional(),
});

type TweetResult = {
  id: Types.ObjectId;
  content: string;
  createdAt: Date;
  media: { type: "image" | "video"; url: string } | null;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isSaved: boolean;
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userid: string }> }
) {
  try {
    const { userid } = await params;

    const parsedId = userIdSchema.safeParse(userid);

    if (!parsedId.success) {
      return NextResponse.json(
        { success: false, message: parsedId.error.issues[0].message },
        { status: 400 }
      );
    }

    const parsedQuery = querySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams)
    );
    if (!parsedQuery.success) {
      return NextResponse.json(
        { success: false, message: parsedQuery.error.issues[0].message },
        { status: 400 }
      );
    }

    const { limit, cursor } = parsedQuery.data;
    const profileUserId = new Types.ObjectId(parsedId.data);

    const session = await auth();
    const userObjectId = session?.user?.id
      ? new Types.ObjectId(session.user.id)
      : null;

    await dbConnect();

    const match: Record<string, unknown> = { author: profileUserId };

    if (cursor) {
      const [time, id] = cursor.split("_");
      const cursorDate = new Date(Number(time));

      match.$or = [
        { createdAt: { $lt: cursorDate } },
        { createdAt: cursorDate, _id: { $lt: new Types.ObjectId(id) } },
      ];
    }

    const pipeline: PipelineStage[] = [
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: limit + 1 }, // one extra to know if there is a next page
      {
        $lookup: {
          from: Like.collection.name,
          localField: "_id",
          foreignField: "tweet",
          pipeline: [{ $count: "count" }],
          as: "likes",
        },
      },
      // number of top-level comments on each tweet (replies are not counted)
      {
        $lookup: {
          from: Comment.collection.name,
          localField: "_id",
          foreignField: "tweet",
          pipeline: [{ $match: { parentComment: null } }, { $count: "count" }],
          as: "comments",
        },
      },
    ];


    if (userObjectId) {
      pipeline.push({
        $lookup: {
          from: Like.collection.name,
          localField: "_id",
          foreignField: "tweet",
          pipeline: [{ $match: { user: userObjectId } }, { $limit: 1 }],
          as: "myLike",
        },
      });

      // did the current user save each tweet in any playlist
      pipeline.push({
        $lookup: {
          from: PlaylistItem.collection.name,
          localField: "_id",
          foreignField: "tweet",
          pipeline: [{ $match: { owner: userObjectId } }, { $limit: 1 }],
          as: "mySave",
        },
      });
    }

    pipeline.push({
      $project: {
        _id: 0,
        id: "$_id",
        content: { $ifNull: ["$content", ""] },
        createdAt: 1,
        media: {
          $cond: [
            { $ifNull: ["$media.url", false] },
            { type: "$media.type", url: "$media.url" },
            null,
          ],
        },
        likesCount: { $ifNull: [{ $first: "$likes.count" }, 0] },
        commentsCount: { $ifNull: [{ $first: "$comments.count" }, 0] },
        isLiked: { $gt: [{ $size: { $ifNull: ["$myLike", []] } }, 0] },
        isSaved: { $gt: [{ $size: { $ifNull: ["$mySave", []] } }, 0] },
      },
    });

    const [user, follow, found] = await Promise.all([
      User.findById(profileUserId).select("username avatar").lean(),
      userObjectId
        ? Follow.exists({ follower: userObjectId, following: profileUserId })
        : null,
      Tweet.aggregate<TweetResult>(pipeline),
    ]);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "User not found" },
        { status: 404 }
      );
    }

    const author = {
      id: user._id.toString(),
      username: user.username,
      avatar: user.avatar?.url ?? null,
    };
    const isFollowing = Boolean(follow);

    const hasMore = found.length > limit;
    const page = hasMore ? found.slice(0, limit) : found;
    const tweets = page.map((tweet) => ({ ...tweet, author, isFollowing }));

    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? `${new Date(last.createdAt).getTime()}_${last.id.toString()}`
        : null;

    return NextResponse.json({
      success: true,
      message: "Tweets fetched successfully",
      data: { tweets, nextCursor, hasMore },
    });
  } catch (error) {
    console.error("fetch user tweets error:", error);
    return NextResponse.json(
      { success: false, message: "Something went wrong" },
      { status: 500 }
    );
  }
}