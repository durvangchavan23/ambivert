import { z } from "zod";

export const usernameSchema = z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(10, "Username must be at most 10 characters")
    .regex(/^[a-z0-9_]+$/, "Only letters, numbers and underscores allowed");

export const signupSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Name is required")
        .max(50, "Name must be at most 50 characters"),

    username: usernameSchema,

    email: z
        .string()
        .trim()
        .toLowerCase()
        .email("Invalid email address"),

    password: z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(72, "Password must be at most 72 characters"),
});

export type SignupInput = z.infer<typeof signupSchema>;