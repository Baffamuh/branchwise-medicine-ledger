import { useState } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { BadgeCheck, Boxes, Building2, ReceiptText } from "lucide-react";

import logo from "@/assets/uas-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import { readParam } from "@/lib/search";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview.
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { error?: string; error_description?: string } => {
    const error = readParam(search, "error", 60);
    const description = readParam(search, "error_description", 300);
    return { ...(error ? { error } : {}), ...(description ? { error_description: description } : {}) };
  },
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "U.A.S RAHAMAH PHARMACEUTICALS · Staff sign in" },
      {
        name: "description",
        content: "Sign in to manage products, stock, sales and receipts for U.A.S Rahamah Pharmaceuticals Nig. Ltd.",
      },
      { property: "og:title", content: "U.A.S RAHAMAH PHARMACEUTICALS · Staff sign in" },
      {
        property: "og:description",
        content: "Sign in to manage products, stock, sales and receipts for U.A.S Rahamah Pharmaceuticals Nig. Ltd.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: Boxes, title: "Stock by branch and batch", text: "Every batch tracked with its expiry date." },
  { icon: BadgeCheck, title: "First expiry, first out", text: "Expired stock can never be sold." },
  { icon: ReceiptText, title: "Branded receipts", text: "Print or download every sale." },
  { icon: Building2, title: "All your branches", text: "One place for every outlet." },
];

function Index() {
  const router = useRouter();
  const search = Route.useSearch();
  const [pending, setPending] = useState<"signIn" | "signUp" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const start = (kind: "signIn" | "signUp") => {
    setPending(kind);
    setMessage(null);
    const options = { callbackURL: "/dashboard", errorCallbackURL: "/", locale: "en" };
    const attempt = kind === "signIn" ? lovable.auth.signIn(options) : lovable.auth.signUp(options);
    void attempt
      .then(async ({ error }) => {
        if (error) {
          setMessage(error.message || "Sign-in did not complete. Please try again.");
          return;
        }
        await router.invalidate();
      })
      .catch(() => setMessage("Sign-in did not complete. Please try again."))
      .finally(() => setPending(null));
  };

  const failed = Boolean(search.error) || Boolean(message);
  const detail =
    message ??
    search.error_description ??
    (search.error === "access_denied"
      ? "Access to this software is limited to staff. Ask your administrator to invite you."
      : null);

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="bg-brand-gradient relative hidden flex-col justify-between overflow-hidden p-12 text-primary-foreground lg:flex">
        <div className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full border-[3rem] border-primary-foreground/5" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full border-[3rem] border-warning/10" />
        <p className="relative text-sm font-semibold uppercase tracking-[0.2em] text-warning">Management Software</p>
        <div className="relative">
          <h2 className="max-w-md text-4xl font-extrabold leading-tight tracking-tight">
            Every medicine, every batch, every sale — accounted for.
          </h2>
          <ul className="mt-10 grid max-w-lg gap-5 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <Icon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-primary-foreground/70">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/60">U.A.S Rahamah Pharmaceuticals Nig. Ltd.</p>
      </section>

      <section className="flex items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm text-center">
          <img
            src={logo.url}
            alt="U.A.S Rahamah Pharmaceuticals Nig. Ltd. logo"
            width={176}
            height={176}
            fetchPriority="high"
            className="mx-auto size-44"
          />
          <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-primary">U.A.S RAHAMAH PHARMACEUTICALS</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Staff sign in for products, stock, sales and receipts.
          </p>

          {failed ? (
            <div role="alert" className="mt-6 rounded-lg border border-destructive/30 bg-destructive/8 p-3 text-left text-sm">
              <p className="font-semibold text-destructive">Sign-in did not complete.</p>
              {detail ? <p className="mt-1 text-foreground/80">{detail}</p> : null}
            </div>
          ) : null}

          <div className="mt-8 grid gap-3">
            <Button size="lg" className="h-12 text-base" disabled={pending !== null} onClick={() => start("signIn")}>
              {pending === "signIn" ? "Opening sign in…" : failed ? "Try signing in again" : "Sign in"}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 text-base"
              disabled={pending !== null}
              onClick={() => start("signUp")}
            >
              {pending === "signUp" ? "Opening…" : "Create account"}
            </Button>
          </div>
          <p className="mt-6 text-xs text-muted-foreground">
            New staff: create an account with the email your administrator invited.
          </p>
        </div>
      </section>
    </main>
  );
}
