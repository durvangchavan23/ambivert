"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";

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
            <CardHeader className="space-y-1.5 text-center">
                <CardTitle className="text-2xl font-bold tracking-tight">
                    Login
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground font-bold">
                    Don&apos;t have an account with us?{" "}
                    <Link
                        href="/sign-up"
                        className="font-medium text-primary underline-offset-4 hover:underline text-blue-400"
                    >
                        Sign Up
                    </Link>
                </CardDescription>
            </CardHeader>

            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <Controller
                        control={form.control}
                        name="identifier"
                        render={({ field, fieldState }) => (
                            <div className="space-y-2">
                                <label
                                    htmlFor="identifier"
                                    className="text-lg font-bold leading-none "
                                >
                                    Identifier :
                                </label>
                                <Input
                                    {...field}
                                    id="identifier"
                                    placeholder="username or email"
                                    autoComplete="username"
                                    disabled={isSubmitting}
                                    aria-invalid={fieldState.invalid}
                                    className="h-10 sm:text-xl"
                                />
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
                                    className="text-lg font-bold leading-none"
                                >
                                    Password :
                                </label>
                                <Input
                                    {...field}
                                    id="password"
                                    type="password"
                                    placeholder="••••••••"
                                    autoComplete="current-password"
                                    disabled={isSubmitting}
                                    aria-invalid={fieldState.invalid}
                                    className="h-10 sm:text-xl"
                                />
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
                        className="w-full cursor-pointer bg-indigo-600 font-semibold uppercase tracking-wide text-white transition-colors duration-200 hover:bg-indigo-500"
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