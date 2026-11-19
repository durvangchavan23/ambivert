import mongoose, { Schema, Model, Types } from "mongoose";

export interface ICommentImage {
    url: string;
    fileId: string;
}

export interface IComment {
    author: Types.ObjectId;
    text?: string;
    image?: ICommentImage | null;
    tweet?: Types.ObjectId | null;
    post?: Types.ObjectId | null;
    parentComment?: Types.ObjectId | null;
    createdAt?: Date;
    updatedAt?: Date;
}

const commentImageSchema = new Schema<ICommentImage>(
    {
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

const commentSchema = new Schema<IComment>(
    {
        author: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        text: {
            type: String,
            trim: true,
            maxlength: 2200,
        },

        image: {
            type: commentImageSchema,
            default: null,
        },

        tweet: {
            type: Schema.Types.ObjectId,
            ref: "Tweet",
            default: null,
        },

        post: {
            type: Schema.Types.ObjectId,
            ref: "Post",
            default: null,
        },

        parentComment: {
            type: Schema.Types.ObjectId,
            ref: "Comment",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Validate comment content and relationships
commentSchema.pre("validate", function () {
    const hasTweet = this.tweet != null;
    const hasPost = this.post != null;

    // Exactly one content reference
    if (hasTweet === hasPost) {
        this.invalidate(
            "tweet",
            "A comment must belong to exactly one tweet or post."
        );
    }

    // Text or image is required
    if (!this.text?.trim() && !this.image) {
        this.invalidate(
            "text",
            "A comment must contain text, an image, or both."
        );
    }
});

// Fetch tweet comments
commentSchema.index({
    tweet: 1,
    parentComment: 1,
    createdAt: -1,
    _id: -1,
});

// Fetch post comments
commentSchema.index({
    post: 1,
    parentComment: 1,
    createdAt: -1,
    _id: -1,
});

// Fetch replies
commentSchema.index({
    parentComment: 1,
    createdAt: -1,
    _id: -1,
});

const Comment: Model<IComment> =
    mongoose.models.Comment ||
    mongoose.model<IComment>("Comment", commentSchema);

export default Comment;