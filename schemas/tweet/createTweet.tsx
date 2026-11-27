import z from "zod";
const imageKitUrl = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");

const isImageKitUrl = (url: string) =>
    Boolean(imageKitUrl) && url.startsWith(`${imageKitUrl}/`);
export const createTweetSchema = z.object({
    content: z
        .string()
        .trim()
        .min(1, "Tweet cannot be empty")
        .max(280, "Tweet must be at most 280 characters"),
    media: z
        .object({
            type: z.enum(["image", "video"], {
                message: "Media type must be image or video",
            }).default("image"),
            url: z
                .string()
                .url("Invalid media url")
                .refine(isImageKitUrl, "Media must be uploaded to ImageKit"),
            fileId: z.string().min(1, "Media fileId is required"),
        })
        .optional(),
});