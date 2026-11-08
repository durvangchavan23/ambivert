import mongoose, { Schema, Model, Types } from "mongoose";

export interface IFollow {
    follower: Types.ObjectId;
    following: Types.ObjectId;
    createdAt?: Date;
    updatedAt?: Date;
}

const followSchema = new Schema<IFollow>(
    {
        follower: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        following: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

// Prevent duplicate follow relationships
followSchema.index(
    { follower: 1, following: 1 },
    { unique: true }
);

// Retrieve users followed by a particular user
followSchema.index({
    follower: 1,
    createdAt: -1,
});

// Retrieve followers of a particular user
followSchema.index({
    following: 1,
    createdAt: -1,
});

const Follow: Model<IFollow> =
    mongoose.models.Follow ||
    mongoose.model<IFollow>("Follow", followSchema);

export default Follow;