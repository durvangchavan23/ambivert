"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { socket } from "@/lib/socket";

interface SocketProviderProps {
    children: React.ReactNode;
}

export default function SocketProvider({
    children,
}: SocketProviderProps) {
    const { status } = useSession();

    useEffect(() => {
        if (status === "authenticated") {
            socket.connect();
        } else {
            socket.disconnect();
        }
    }, [status]);

    useEffect(() => {
        return () => {
            socket.disconnect();
        };
    }, []);

    return <>{children}</>;
}