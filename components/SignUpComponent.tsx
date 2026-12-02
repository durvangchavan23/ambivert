"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";

import { z } from "zod";
import {
    Eye,
    EyeOff,
    User,
    AtSign,
    Mail,
    Lock,
    Loader2,
    CheckCircle2,
    AlertCircle,
} from "lucide-react";

import {
    Field,
    FieldLabel,
    FieldDescription,
    FieldError,
    FieldGroup,
} from "@/components/ui/field";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import {
    signupSchema,
    usernameSchema,
    SignupInput,
} from "@/schemas/signup";
import { toast } from "@/components/ui/toast"


interface SignupFormProps {
    signInHref?: string;
}


type UsernameCheckResponse = {
    success: boolean;
    message: string;
    data: {
        available: boolean;
    } | null;
};


type SignupResponse = {
    success: boolean;
    message: string;
    data?: {
        user: {
            id: string;
            name: string;
            email: string;
        };
    } | null;
};


type UsernameStatus =
    | "idle"
    | "checking"
    | "available"
    | "taken"
    | "error";


export default function SignUpComponent({
    signInHref = "/sign-in",
}: SignupFormProps) {

    const [showPassword, setShowPassword] = useState(false);

    const [usernameStatus, setUsernameStatus] =
        useState<UsernameStatus>("idle");

    const [usernameMessage, setUsernameMessage] =
        useState("");

    const [serverError, setServerError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    const router = useRouter();


    const {
        register,
        handleSubmit,
        watch,
        reset,
        formState: {
            errors,
            isSubmitting,
        },
    } = useForm<
        z.input<typeof signupSchema>,
        unknown,
        SignupInput
    >({
        resolver: zodResolver(signupSchema),

        defaultValues: {
            name: "",
            username: "",
            email: "",
            password: "",
        },

        mode: "onTouched",
    });


    // -----------------------------------------
    // USERNAME AVAILABILITY
    // -----------------------------------------

    const username = watch("username");


    useEffect(() => {

        const result = usernameSchema.safeParse(username);

        // Don't call API for invalid usernames
        if (!result.success) {
            setUsernameStatus("idle");
            setUsernameMessage("");
            return;
        }

        const normalizedUsername = result.data;

        // Show loading immediately, including debounce time
        setUsernameStatus("checking");
        setUsernameMessage("Checking username availability...");

        const controller = new AbortController();

        const timer = setTimeout(async () => {

            try {

                const response = await axios.get<UsernameCheckResponse>(
                    "/api/user/check-username",
                    {
                        params: {
                            username: normalizedUsername,
                        },
                        signal: controller.signal,
                    }
                );

                const result = response.data;

                if (!result.success || !result.data) {
                    setUsernameStatus("error");
                    setUsernameMessage(
                        result.message || "Unable to check username."
                    );
                    return;
                }

                if (result.data.available) {
                    setUsernameStatus("available");
                    setUsernameMessage("Username is available!");
                } else {
                    setUsernameStatus("taken");
                    setUsernameMessage("Username is already taken.");
                }

            } catch (error) {

                // Ignore requests cancelled by a newer username
                if (axios.isCancel(error) || controller.signal.aborted) {
                    return;
                }

                const message =
                    axios.isAxiosError<UsernameCheckResponse>(error)
                        ? error.response?.data?.message
                        : undefined;

                setUsernameStatus("error");
                setUsernameMessage(
                    message || "Unable to check username. Try again."
                );

            }

        }, 500);


        return () => {
            clearTimeout(timer);
            controller.abort();
        };

    }, [username]);


    // -----------------------------------------
    // SIGNUP
    // -----------------------------------------

    const onSubmit = async (data: SignupInput) => {

        setServerError("");
        setSuccessMessage("");

        try {

            const response = await axios.post<SignupResponse>(
                "/api/auth/sign-up",
                data
            );

            if (!response.data.success) {
                toast.add({
                    title: response.data.message,
                    type: "error",
                });
                return;
            }
            toast.add({
                title: response.data.message,
                type: "success",
            });

            reset();

            setUsernameStatus("idle");
            setUsernameMessage("");

            router.push("/");


        } catch (error) {

            const message = axios.isAxiosError<SignupResponse>(error)
                ? error.response?.data?.message
                : undefined;

            toast.add({
                title: message || "Please try again.",
                type: "error",
            });

            setServerError(
                message || "Something went wrong. Please try again."
            );

        }
    };


    // -----------------------------------------
    // UI
    // -----------------------------------------

    const inputClassName = `
        h-11
        sm:h-12
        bg-background
        border-input
        focus-visible:ring-2
        focus-visible:ring-primary/30
    `;


    return (

        <div className="
            w-full
            max-w-md
            mx-auto
            rounded-2xl
            border
            border-border
            bg-card
            p-5
            shadow-sm
            sm:p-7
            md:p-8
        ">

            {/* -------------------------------- */}
            {/* HEADER */}
            {/* -------------------------------- */}

            <div className="mb-5 text-center sm:mb-6">

                {/* Text-based logo */}
                <div className="
                    mb-5
                    font-[cursive]
                    text-4xl
                    font-bold
                    italic
                    tracking-wide
                    text-primary
                    sm:text-5xl
                ">
                    Ambivert
                </div>


                <h1 className="
                    text-2xl
                    font-bold
                    tracking-tight
                    text-foreground
                    sm:text-3xl
                ">
                    Welcome to Ambivert!
                </h1>


                <p className="
                    mx-auto
                    mt-2
                    max-w-sm
                    text-sm
                    leading-relaxed
                    text-muted-foreground
                    sm:text-base
                ">
                    Join our community, share your thoughts,
                    and connect with people.
                </p>

            </div>


            {/* -------------------------------- */}
            {/* FORM */}
            {/* -------------------------------- */}

            <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
            >

                <FieldGroup className="gap-4 sm:gap-5">


                    {/* NAME */}
                    <Field data-invalid={!!errors.name}>

                        <FieldLabel htmlFor="name">
                            Name
                        </FieldLabel>

                        <div className="relative">

                            <User className="
                                absolute
                                left-3
                                top-1/2
                                h-4
                                w-4
                                -translate-y-1/2
                                text-muted-foreground
                            " />

                            <Input
                                id="name"
                                placeholder="Enter your full name"
                                autoComplete="name"
                                className={`pl-10 ${inputClassName}`}
                                aria-invalid={!!errors.name}
                                {...register("name")}
                            />

                        </div>

                        <FieldError errors={[errors.name]} />

                    </Field>


                    {/* USERNAME */}
                    <Field data-invalid={!!errors.username}>

                        <FieldLabel htmlFor="username">
                            Username
                        </FieldLabel>

                        <div className="relative">

                            <AtSign className="
                                absolute
                                left-3
                                top-1/2
                                h-4
                                w-4
                                -translate-y-1/2
                                text-muted-foreground
                            " />

                            <Input
                                id="username"
                                placeholder="Choose a unique username"
                                autoComplete="username"
                                spellCheck={false}
                                autoCapitalize="none"
                                className={`pl-10 pr-10 ${inputClassName}`}
                                aria-invalid={!!errors.username}
                                {...register("username")}
                            />

                            {/* Loading indicator */}
                            {usernameStatus === "checking" && (

                                <Loader2 className="
                                    absolute
                                    right-3
                                    top-1/2
                                    h-4
                                    w-4
                                    -translate-y-1/2
                                    animate-spin
                                    text-muted-foreground
                                " />

                            )}

                        </div>


                        {/* Availability feedback */}
                        {!errors.username && usernameMessage && (

                            <FieldDescription
                                aria-live="polite"
                                className={`
                                    flex
                                    items-center
                                    gap-1.5
                                    ${usernameStatus === "available"
                                        ? "text-green-600 dark:text-green-400"
                                        : usernameStatus === "checking"
                                            ? "text-muted-foreground"
                                            : "text-destructive"
                                    }
                                `}
                            >

                                {usernameStatus === "available" && (
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                )}

                                {usernameStatus === "taken" ||
                                    usernameStatus === "error" ? (
                                    <AlertCircle className="h-4 w-4 shrink-0" />
                                ) : null}

                                {usernameMessage}

                            </FieldDescription>

                        )}


                        <FieldError errors={[errors.username]} />

                    </Field>


                    {/* EMAIL */}
                    <Field data-invalid={!!errors.email}>

                        <FieldLabel htmlFor="email">
                            Email
                        </FieldLabel>

                        <div className="relative">

                            <Mail className="
                                absolute
                                left-3
                                top-1/2
                                h-4
                                w-4
                                -translate-y-1/2
                                text-muted-foreground
                            " />

                            <Input
                                id="email"
                                type="email"
                                placeholder="Enter your email address"
                                autoComplete="email"
                                className={`pl-10 ${inputClassName}`}
                                aria-invalid={!!errors.email}
                                {...register("email")}
                            />

                        </div>

                        <FieldError errors={[errors.email]} />

                    </Field>


                    {/* PASSWORD */}
                    <Field data-invalid={!!errors.password}>

                        <FieldLabel htmlFor="password">
                            Password
                        </FieldLabel>

                        <div className="relative">

                            <Lock className="
                                absolute
                                left-3
                                top-1/2
                                h-4
                                w-4
                                -translate-y-1/2
                                text-muted-foreground
                            " />

                            <Input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                placeholder="Create a password"
                                autoComplete="new-password"
                                className={`pl-10 pr-12 ${inputClassName}`}
                                aria-invalid={!!errors.password}
                                {...register("password")}
                            />

                            <button
                                type="button"
                                onClick={() =>
                                    setShowPassword((prev) => !prev)
                                }
                                className="
                                    absolute
                                    right-3
                                    top-1/2
                                    -translate-y-1/2
                                    text-muted-foreground
                                    transition-colors
                                    hover:text-foreground
                                "
                                aria-label={
                                    showPassword
                                        ? "Hide password"
                                        : "Show password"
                                }
                            >

                                {showPassword ? (
                                    <EyeOff className="h-4 w-4" />
                                ) : (
                                    <Eye className="h-4 w-4" />
                                )}

                            </button>

                        </div>

                        <FieldError errors={[errors.password]} />

                    </Field>

                </FieldGroup>


                {/* -------------------------------- */}
                {/* SERVER FEEDBACK */}
                {/* -------------------------------- */}

                {serverError && (

                    <p
                        role="alert"
                        className="
                            mt-4
                            text-sm
                            text-destructive
                        "
                    >
                        {serverError}
                    </p>

                )}


                {successMessage && (

                    <p
                        role="status"
                        className="
                            mt-4
                            text-sm
                            text-green-600
                            dark:text-green-400
                        "
                    >
                        {successMessage}
                    </p>

                )}


                {/* -------------------------------- */}
                {/* SUBMIT BUTTON */}
                {/* -------------------------------- */}

                <Button
                    type="submit"
                    variant="default"
                    disabled={isSubmitting}
                    className="
                        mt-6
                        h-11
                        w-full
                        cursor-pointer
                        bg-black
                        text-white
                        dark:bg-white
                        dark:text-black
                        font-semibold
                        text-sm
                        shadow-sm
                        transition-all
                        hover:bg-gray-500
                        active:bg-gray-600
                        disabled:cursor-not-allowed
                        disabled:opacity-60
                        sm:mt-7
                        sm:h-12
                        sm:text-base
                    "
                >

                    {isSubmitting ? (

                        <>
                            <Loader2 className="
                                mr-2
                                h-4
                                w-4
                                animate-spin
                            " />

                            Creating account...

                        </>

                    ) : (
                        "Create Account"
                    )}

                </Button>

            </form>


            {/* -------------------------------- */}
            {/* SIGN IN */}
            {/* -------------------------------- */}

            <p className="
                mt-6
                text-center
                text-sm
                text-muted-foreground
                sm:mt-7
                sm:text-base
            ">

                Already have an account?{" "}

                <Link
                    href={signInHref}
                    className="
                        font-semibold
                        text-primary
                        text-blue-500
                        underline-offset-4
                        hover:underline
                    "
                >
                    Sign in
                </Link>

            </p>

        </div>

    );

}