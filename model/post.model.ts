import mongoose, { Schema, Model, Types } from "mongoose";

export interface IPostImage {
    url: string;
    fileId: string;
}

export interface IPostVideo {
    url: string;
    fileId: string;
}

export interface IPostThumbnail {
    url: string;
    fileId: string;
}

export interface IPost {
    caption?: string;
    author: Types.ObjectId;
    images: IPostImage[];
    video?: IPostVideo | null;
    thumbnail?: IPostThumbnail | null;
    createdAt?: Date;
    updatedAt?: Date;
}

const postImageSchema = new Schema<IPostImage>(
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

const postVideoSchema = new Schema<IPostVideo>(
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

const postThumbnailSchema = new Schema<IPostThumbnail>(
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

const postSchema = new Schema<IPost>(
    {
        caption: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "",
        },

        author: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        images: {
            type: [postImageSchema],
            default: [],
        },

        video: {
            type: postVideoSchema,
            default: null,
        },

        thumbnail: {
            type: postThumbnailSchema,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Validate media requirements
postSchema.pre("validate", function () {
    const hasImages = this.images.length > 0;
    const hasVideo = this.video !== null;

    if (hasImages && hasVideo) {
        this.invalidate(
            "images",
            "A post cannot contain both images and a video."
        );
    }

    if (!hasImages && !hasVideo) {
        this.invalidate(
            "images",
            "A post must contain either images or a video."
        );
    }

    if (hasImages && this.images.length > 3) {
        this.invalidate(
            "images",
            "A post cannot contain more than 3 images."
        );
    }

    if (!hasVideo && this.thumbnail) {
        this.invalidate(
            "thumbnail",
            "A thumbnail can only be added to a video post."
        );
    }
});

// Fetch all posts, newest first
postSchema.index({
    createdAt: -1,
    _id: -1,
});

postSchema.index({
    author: 1,
    createdAt: -1,
    _id: -1,
});



const Post: Model<IPost> =
    mongoose.models.Post ||
    mongoose.model<IPost>("Post", postSchema);

export default Post;