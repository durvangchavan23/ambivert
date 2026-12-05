"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import {
    Loader2,
    Eye,
    EyeOff,
    User,
    Lock,
} from "lucide-react";
import { loginSchema, type LoginInput } from "@/schemas/login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";

export function LoginComponent() {
    const router = useRouter();
    const [authError, setAuthError] = React.useState<string | null>(null);
    const [showPassword, setShowPassword] = React.useState(false);

    const form = useForm<LoginInput>({
        resolver: zodResolver(loginSchema),
        defaultValues: {
            identifier: "",
            password: "",
        },
    });

    const isSubmitting = form.formState.isSubmitting;

    async function onSubmit(values: LoginInput) {
        setAuthError(null);

        try {
            const result = await signIn("credentials", {
                identifier: values.identifier,
                password: values.password,
                redirect: false,
            });

            if (result?.error) {
                const err = result as typeof result & { code?: string };
                setAuthError(err.code || err.error || "Login failed");
                return;
            }

            router.push("/");
            router.refresh();
        } catch {
            setAuthError("Something went wrong. Please try again.");
        }
    }

    return (
        <Card className="w-full max-w-md border-border bg-card text-card-foreground shadow-sm">
            <CardHeader className="space-y-3 text-center">

                <div className="font-[cursive] text-4xl font-bold italic tracking-wide text-primary sm:text-5xl">
                    Ambivert
                </div>

                <CardTitle className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Welcome Back!
                </CardTitle>

                <CardDescription className="text-sm text-muted-foreground sm:text-base">
                    Sign in to continue sharing your thoughts and connecting with people.
                </CardDescription>

                <p className="text-sm font-medium text-muted-foreground">
                    Don&apos;t have an account with us?{" "}
                    <Link
                        href="/sign-up"
                        className="font-semibold text-blue-500 underline-offset-4 hover:underline"
                    >
                        Sign Up
                    </Link>
                </p>

            </CardHeader>

            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <Controller
                        control={form.control}
                        name="identifier"
                        render={({ field, fieldState }) => (
                            <div className="space-y-2">
                                <label
                                    htmlFor="identifier"
                                    className="text-sm font-medium leading-none"
                                >
                                    Identifier :
                                </label>
                                <div className="relative">
                                    <User className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                                    <Input
                                        {...field}
                                        id="identifier"
                                        placeholder="Enter your username or email"
                                        autoComplete="username"
                                        disabled={isSubmitting}
                                        aria-invalid={fieldState.invalid}
                                        className="h-11 pl-10"
                                    />
                                </div>
                                {fieldState.error && (
                                    <p className="text-sm font-medium text-destructive">
                                        {fieldState.error.message}
                                    </p>
                                )}
                            </div>
                        )}
                    />

                    <Controller
                        control={form.control}
                        name="password"
                        render={({ field, fieldState }) => (
                            <div className="h-auto space-y-2">
                                <label
                                    htmlFor="password"
                                    className="text-sm font-medium leading-none"
                                >
                                    Password :
                                </label>
                                <div className="relative">

                                    <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                                    <Input
                                        {...field}
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Enter your password"
                                        autoComplete="current-password"
                                        disabled={isSubmitting}
                                        aria-invalid={fieldState.invalid}
                                        className="h-11 pl-10 pr-11"
                                    />

                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        disabled={isSubmitting}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        {showPassword ? (
                                            <EyeOff className="size-4" />
                                        ) : (
                                            <Eye className="size-4" />
                                        )}
                                    </button>

                                </div>
                                {fieldState.error && (
                                    <p className="text-sm font-medium text-destructive">
                                        {fieldState.error.message}
                                    </p>
                                )}
                            </div>
                        )}
                    />

                    {authError && (
                        <p className="text-sm font-medium text-destructive text-red-400 text-center">
                            {authError}
                        </p>
                    )}

                    <Button
                        type="submit"
                        className="mt-2 h-11 w-full cursor-pointer bg-black text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gray-700 dark:bg-white dark:text-black dark:hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                LOGGING IN...
                            </>
                        ) : (
                            "LOGIN"
                        )}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}

export default LoginComponent;