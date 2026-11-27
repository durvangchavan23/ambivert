"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Kaushan_Script } from "next/font/google";
import { SquarePlus, Feather, Search, Send, CircleUser, Menu } from "lucide-react";
import { cn } from "@/lib/utils";

// placeholder for the logo, replace it with your SVG when you have it
const logoFont = Kaushan_Script({ weight: "400", subsets: ["latin"] });

const navItems = [
  { label: "Post", href: "/all-posts", icon: SquarePlus },
  { label: "Tweets", href: "/all-tweets", icon: Feather },
  { label: "Search", href: "/search", icon: Search },
  { label: "DM", href: "/messages", icon: Send },
];

// icon + name always visible, the row only gets a soft background on hover
const itemClass =
  "flex w-full cursor-pointer items-center gap-4 rounded-xl px-3 py-3 text-base transition-colors hover:bg-accent hover:font-bold";

export default function SideNavbar() {
  const pathname = usePathname();
  const { status } = useSession();
  const isLoggedIn = status === "authenticated";

  return (
    // outer: always the full height of the screen and stays in place when the page scrolls
    <aside className="sticky top-0 flex h-dvh w-60 shrink-0 items-center bg-background">
      {/* inner: limited height, so on a very tall screen it stays centered vertically */}
      <div className="flex h-full max-h-190 w-full flex-col px-3 py-6">
        {/* 1. logo */}
        <div className="mb-8">
          <Link
            href="/all-posts"
            aria-label="Ambivert home"
            className={cn(
              logoFont.className,
              "inline-block rounded-xl px-3 py-2 text-4xl transition-transform duration-200 hover:scale-105"
            )}
          >
            Ambivert
          </Link>
        </div>

        {/* 2. links */}
        <div className="flex flex-1 flex-col gap-1">
          {navItems.map(({ label, href, icon: Icon }) => {
            const active = pathname.startsWith(href);

            return (
              <Link
                key={href}
                href={href}
                className={cn(itemClass, active && "font-bold")}
              >
                <Icon className="size-6 shrink-0" strokeWidth={active ? 2.75 : 2} />
                <span>{label}</span>
              </Link>
            );
          })}

          {/* profile is only shown when the user is logged in */}
          {isLoggedIn && (
            <Link
              href="/profile"
              className={cn(itemClass, pathname.startsWith("/profile") && "font-bold")}
            >
              <CircleUser
                className="size-6 shrink-0"
                strokeWidth={pathname.startsWith("/profile") ? 2.75 : 2}
              />
              <span>Profile</span>
            </Link>
          )}
        </div>

        {/* 3. more (the click action comes next) */}
        <div>
          <button type="button" className={itemClass}>
            <Menu className="size-6 shrink-0" />
            <span>More</span>
          </button>
        </div>
      </div>
    </aside>
  );
}