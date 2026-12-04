"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import SocketProvider from "@/components/SocketProvider";
import { ImageKitProvider } from '@imagekit/next';
function Provider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <SocketProvider>
        <ImageKitProvider
          urlEndpoint={process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || ""}
        >
          {children}
        </ImageKitProvider>
      </SocketProvider>
    </SessionProvider>
  );
}

export default Provider;