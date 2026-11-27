import mongoose, { Schema, Model, Types } from "mongoose";

export interface ITweetMedia {
    type: "image" | "video";
    url: string;
    fileId: string;
}

export interface ITweet {
    content: string;
    author: Types.ObjectId;
    media?: ITweetMedia | null;
    createdAt?: Date;
    updatedAt?: Date;
}

const tweetMediaSchema = new Schema<ITweetMedia>(
    {
        type: {
            type: String,
            enum: ["image", "video"],
            default: "image",
            // required: true,
        },

        url: {
            type: String,
            required: true,
        },

        fileId: {
            type: String,
            required: true,
        },
    },
    {
        _id: false,
    }
);

const tweetSchema = new Schema<ITweet>(
    {
        content: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 280,
        },

        author: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        media: {
            type: tweetMediaSchema,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Fetch all tweets, newest first
tweetSchema.index({
    createdAt: -1,
    _id: -1,
});

// Retrieve a user's tweets in latest-first order
tweetSchema.index({
    author: 1,
    createdAt: -1,
    _id: -1,
});

const Tweet: Model<ITweet> =
    mongoose.models.Tweet ||
    mongoose.model<ITweet>("Tweet", tweetSchema);

export default Tweet;