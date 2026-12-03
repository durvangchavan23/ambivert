import { Types } from "mongoose";
import Notification, {
    NotificationType,
    NotificationTargetType,
} from "@/model/notification.model";

interface CreateNotificationParams {
    recipientId: Types.ObjectId | string;
    actorId: Types.ObjectId | string;
    type: NotificationType;
    target: {
        contentType: NotificationTargetType;
        contentId: Types.ObjectId | string;
    };
    message: string;
}

interface PopulatedActor {
    username: string;
    avatar?: {
        url?: string;
    };
}

export async function createNotification({
    recipientId,
    actorId,
    type,
    target,
    message,
}: CreateNotificationParams) {
    const recipient = new Types.ObjectId(recipientId);
    const actor = new Types.ObjectId(actorId);

    // Never create notifications for the user's own actions.
    if (recipient.equals(actor)) {
        return null;
    }

    // Save notification first.
    const notification = await Notification.create({
        recipient,
        actor,
        type,
        target: {
            contentType: target.contentType,
            contentId: new Types.ObjectId(target.contentId),
        },
        message,
    });

    // Realtime delivery is best-effort.
    try {
        const populated = await notification.populate<{
            actor: PopulatedActor | null;
        }>("actor", "username avatar.url");

        const io = globalThis.socketIO;

        if (io) {
            io.to(`user:${recipient.toString()}`).emit(
                "notification:new",
                {
                    id: populated._id.toString(),
                    actor: populated.actor
                        ? {
                            username: populated.actor.username,
                            avatar: populated.actor.avatar?.url ?? null,
                        }
                        : null,
                    type: populated.type,
                    target: {
                        contentType: populated.target.contentType,
                        contentId: populated.target.contentId.toString(),
                    },
                    message: populated.message,
                    isRead: populated.isRead,
                    createdAt: populated.createdAt,
                }
            );
        }
    } catch (error) {
        // Don't fail the original action if realtime delivery fails.
        console.error("notification socket emission error:", error);
    }

    return notification;
}