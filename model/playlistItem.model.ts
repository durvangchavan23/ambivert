import mongoose, { Schema, Model, Types } from "mongoose";

export interface IPlaylistItem {
    playlist: Types.ObjectId;
    owner: Types.ObjectId;
    post?: Types.ObjectId;
    tweet?: Types.ObjectId;
    createdAt?: Date;
    updatedAt?: Date;
}

const playlistItemSchema = new Schema<IPlaylistItem>(
    {
        playlist: {
            type: Schema.Types.ObjectId,
            ref: "Playlist",
            required: true,
        },

        // same as the playlist owner, so "is it saved?" is one cheap lookup
        owner: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        post: {
            type: Schema.Types.ObjectId,
            ref: "Post",
        },

        tweet: {
            type: Schema.Types.ObjectId,
            ref: "Tweet",
        },
    },
    {
        timestamps: true,
    }
);

// Exactly one of post or tweet must exist
playlistItemSchema.pre("validate", function () {
    const hasPost = this.post != null;
    const hasTweet = this.tweet != null;

    if (hasPost === hasTweet) {
        this.invalidate(
            "post",
            "A saved item must reference exactly one post or tweet."
        );
    }
});

// Prevent saving the same post twice in the same playlist
playlistItemSchema.index(
    { playlist: 1, post: 1 },
    {
        unique: true,
        partialFilterExpression: {
            post: { $type: "objectId" },
        },
    }
);

// Prevent saving the same tweet twice in the same playlist
playlistItemSchema.index(
    { playlist: 1, tweet: 1 },
    {
        unique: true,
        partialFilterExpression: {
            tweet: { $type: "objectId" },
        },
    }
);

// Is this post saved by this user (in any playlist)?
// Also used to delete the saved entries when a post is deleted
playlistItemSchema.index(
    { post: 1, owner: 1 },
    {
        partialFilterExpression: {
            post: { $type: "objectId" },
        },
    }
);

// Is this tweet saved by this user (in any playlist)?
// Also used to delete the saved entries when a tweet is deleted
playlistItemSchema.index(
    { tweet: 1, owner: 1 },
    {
        partialFilterExpression: {
            tweet: { $type: "objectId" },
        },
    }
);

// Items of a playlist, newest first (cursor pagination)
playlistItemSchema.index({
    playlist: 1,
    createdAt: -1,
    _id: -1,
});

const PlaylistItem: Model<IPlaylistItem> =
    mongoose.models.PlaylistItem ||
    mongoose.model<IPlaylistItem>("PlaylistItem", playlistItemSchema);

export default PlaylistItem;