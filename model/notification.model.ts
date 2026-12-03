import mongoose, { Schema, Model, Types } from "mongoose";

export type NotificationType = "follow" | "like" | "comment";

export type NotificationTargetType = "post" | "tweet" | "user";

export interface INotification {
    recipient: Types.ObjectId;
    actor: Types.ObjectId;
    type: NotificationType;

    target: {
        contentType: NotificationTargetType;
        contentId: Types.ObjectId;
    };

    message: string;
    isRead: boolean;
    createdAt?: Date;
}

const notificationSchema = new Schema<INotification>(
    {
        recipient: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        actor: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        type: {
            type: String,
            enum: ["follow", "like", "comment"],
            required: true,
        },

        target: {
            type: new Schema(
                {
                    contentType: {
                        type: String,
                        enum: ["post", "tweet", "user"],
                        required: true,
                    },
                    contentId: {
                        type: Schema.Types.ObjectId,
                        required: true,
                    },
                },
                { _id: false }
            ),
            required: true,
        },

        message: {
            type: String,
            required: true,
            trim: true,
        },

        isRead: {
            type: Boolean,
            default: false,
        },
    },
    {
        timestamps: {
            createdAt: true,
            updatedAt: false,
        },
    }
);

// Newest-first notification pagination.
notificationSchema.index({
    recipient: 1,
    createdAt: -1,
    _id: -1,
});

// Efficient unread notification checks.
notificationSchema.index({
    recipient: 1,
    isRead: 1,
});

const Notification: Model<INotification> =
    mongoose.models.Notification ||
    mongoose.model<INotification>("Notification", notificationSchema);

export default Notification;
