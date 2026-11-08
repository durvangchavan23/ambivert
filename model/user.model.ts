import mongoose, { Schema, Model } from "mongoose";

export interface IUserAvatar {
    url: string;
    fileId: string;
}

export interface IUser {
    name: string;
    username: string;
    email: string;
    password: string;
    bio?: string;
    avatar?: IUserAvatar | null;
    role: "user" | "admin";
    createdAt?: Date;
    updatedAt?: Date;
}

const avatarSchema = new Schema<IUserAvatar>(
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

const userSchema = new Schema<IUser>(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },

        username: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            minlength: 3,
            maxlength: 10,
            match: /^[a-z0-9_]+$/,
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },

        password: {
            type: String,
            required: true,
            select: false,
        },

        bio: {
            type: String,
            trim: true,
            maxlength: 160,
            default: "",
        },

        avatar: {
            type: avatarSchema,
            default: null,
        },

        role: {
            type: String,
            enum: ["user", "admin"],
            default: "user",
        },
    },
    {
        timestamps: true,
    }
);

const User: Model<IUser> =
    mongoose.models.User ||
    mongoose.model<IUser>("User", userSchema);

export default User;