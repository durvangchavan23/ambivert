import { z } from "zod";

export const loginSchema = z.object({
    identifier: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, "Enter your username or email"),
    password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;