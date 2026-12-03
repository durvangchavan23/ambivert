"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import SocketProvider from "@/components/SocketProvider";

function Provider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <SocketProvider>
        {children}
      </SocketProvider>
    </SessionProvider>
  );
}

export default Provider;