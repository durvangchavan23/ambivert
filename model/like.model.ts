import mongoose, { Schema, Model, Types } from "mongoose";

export interface ILike {
    user: Types.ObjectId;
    tweet?: Types.ObjectId;
    post?: Types.ObjectId;
    comment?: Types.ObjectId;
    createdAt?: Date;
    updatedAt?: Date;
}

const likeSchema = new Schema<ILike>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        tweet: {
            type: Schema.Types.ObjectId,
            ref: "Tweet",
        },

        post: {
            type: Schema.Types.ObjectId,
            ref: "Post",
        },

        comment: {
            type: Schema.Types.ObjectId,
            ref: "Comment",
        },
    },
    {
        timestamps: true,
    }
);

// Exactly one content reference must exist
likeSchema.pre("validate", function () {
    const hasTweet = this.tweet != null;
    const hasPost = this.post != null;

    if (hasTweet === hasPost) {
        this.invalidate(
            "tweet",
            "A like must reference exactly one tweet or post."
        );
    }
});

// Prevent duplicate likes on tweets
likeSchema.index(
    { tweet: 1, user: 1 },
    {
        unique: true,
        partialFilterExpression: {
            tweet: { $type: "objectId" },
        },
    }
);

// Prevent duplicate likes on posts
likeSchema.index(
    { post: 1, user: 1 },
    {
        unique: true,
        partialFilterExpression: {
            post: { $type: "objectId" },
        },
    }
);

// Prevent duplicate likes on comments
likeSchema.index(
    { comment: 1, user: 1 },
    {
        unique: true,
        partialFilterExpression: {
            comment: { $type: "objectId" },
        },
    }
);

const Like: Model<ILike> =
    mongoose.models.Like ||
    mongoose.model<ILike>("Like", likeSchema);

export default Like;