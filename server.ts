import { loadEnvConfig } from "@next/env";
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { getToken } from "next-auth/jwt";

loadEnvConfig(process.cwd());

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = Number(process.env.PORT) || 3000;

async function startServer() {
    const app = next({ dev, hostname, port });
    const handle = app.getRequestHandler();

    await app.prepare();

    const httpServer = createServer((req, res) => {
        handle(req, res);
    });

    const io = new Server(httpServer, {
        serveClient: false,
    });

    globalThis.socketIO = io;

    // Authenticate socket connections using the Auth.js JWT.
    io.use(async (socket, next) => {
        try {
            const token = await getToken({
                req: {
                    headers: new Headers({
                        cookie: socket.request.headers.cookie ?? "",
                    }),
                },
                secret: process.env.AUTH_SECRET,
                secureCookie: !dev,
            });

            if (
                !token ||
                typeof token.id !== "string" ||
                typeof token.exp !== "number" ||
                token.exp * 1000 <= Date.now()
            ) {
                return next(new Error("UNAUTHORIZED"));
            }

            socket.data.userId = token.id;
            socket.data.expiresAt = token.exp * 1000;

            next();
        } catch (error) {
            console.error("Socket authentication failed:", error);
            next(new Error("UNAUTHORIZED"));
        }
    });

    io.on("connection", (socket) => {
        const userId = socket.data.userId as string;
        const expiresAt = socket.data.expiresAt as number;

        socket.join(`user:${userId}`);

        console.log(`Socket connected: ${userId}`);

        let expiryTimer: ReturnType<typeof setTimeout>;

        const disconnectAtExpiry = () => {
            const remainingTime = expiresAt - Date.now();

            if (remainingTime <= 0) {
                console.log(`Socket session expired: ${userId}`);
                socket.disconnect(true);
                return;
            }

            // Node.js timers have a maximum delay of approximately 24.8 days.
            expiryTimer = setTimeout(
                disconnectAtExpiry,
                Math.min(remainingTime, 2_147_000_000)
            );
        };

        disconnectAtExpiry();

        socket.on("disconnect", () => {
            clearTimeout(expiryTimer);
            console.log(`Socket disconnected: ${userId}`);
        });
    });

    httpServer.listen(port, hostname, () => {
        console.log(`> Server ready at http://localhost:${port}`);
    });
}

if (!process.env.AUTH_SECRET) {
    throw new Error("AUTH_SECRET is required");
}

startServer().catch((error) => {

    console.error("Failed to start server:", error);
    process.exit(1);
});