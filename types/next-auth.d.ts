import { DefaultSession } from "next-auth";

type Role = "user" | "admin";

declare module "next-auth" {
  interface User {
    username: string;
    email: string;
    role: Role;
  }

  interface Session {
    user: {
      id: string;
      username: string;
      email: string;
      role: Role;
    } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    username: string;
    email: string;
    role: Role;
  }
}