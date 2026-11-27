import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import dbConnect from "@/db/db";
import { loginSchema } from "@/schemas/login";
import User from "@/model/user.model";
import NextAuth, { CredentialsSignin } from "next-auth";


class AuthError extends CredentialsSignin {
    constructor(message: string) {
        super(message);
        this.code = message;
    }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
    session: {
        strategy: "jwt",
        maxAge: 30 * 24 * 60 * 60
    },

    pages: {
        signIn: "/sign-in",
    },

    providers: [
        Credentials({
            credentials: {
                identifier: {},
                password: {},
            },
            async authorize(credentials) {
                try {
                    const parsed = loginSchema.safeParse(credentials);
                    if (!parsed.success) return null;

                    const { identifier, password } = parsed.data;

                    await dbConnect();

                    const user = await User.findOne({
                        $or: [{ email: identifier }, { username: identifier }],
                    }).select("+password");

                    if (!user) {
                        throw new AuthError("User not found");
                    }

                    // 3. compare password
                    const isMatch = await bcrypt.compare(password, user.password);

                    if (!isMatch) {
                        throw new AuthError("Invalid credentials");
                    }

                    return {
                        id: user._id.toString(),
                        name: user.name,
                        email: user.email,
                        username: user.username,
                        role: user.role,
                    };
                } catch (error) {
                    if (error instanceof CredentialsSignin) {
                        throw error;
                    }
                    console.error("authorize error:", error);
                    return null;
                }
            },
        }),
    ],

    callbacks: {
        jwt({ token, user }) {
            if (user) {
                token.id = user.id as string;
                token.username = user.username;
                token.email = user.email;
                token.role = user.role;
            }
            return token;
        },

        session({ session, token }) {
            session.user.id = token.id;
            session.user.username = token.username;
            session.user.email = token.email;
            session.user.role = token.role;
            return session;
        },
    },
});