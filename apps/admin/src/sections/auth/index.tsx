"use client";

import { Link, useNavigate } from "@tanstack/react-router";
import { LanguageSwitch } from "@workspace/ui/composed/language-switch";
import { useEffect } from "react";
import { AdminThemeSwitch } from "@/components/theme-switch";
import { useGlobalStore } from "@/stores/global";
import EmailAuthForm from "./email/auth-form";

export default function Auth() {
  const { common, user } = useGlobalStore();
  const { site } = common;

  const navigate = useNavigate();
  useEffect(() => {
    if (user) {
      navigate({ to: "/dashboard" });
    }
  }, [navigate, user]);

  return (
    <main
      className="relative flex min-h-svh flex-col items-center justify-center bg-background px-4 py-10"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% -10%, color-mix(in srgb, var(--admin-brand) 12%, transparent), transparent 52%)",
      }}
    >
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <LanguageSwitch />
        <AdminThemeSwitch />
      </div>

      <div className="w-full max-w-[360px] space-y-5">
        <Link
          className="flex flex-col items-center gap-2 text-center outline-none"
          to="/"
        >
          <img
            alt="logo"
            className="rounded-lg"
            height={36}
            src={site.site_logo || "/favicon.svg"}
            width={36}
          />
          <span className="font-semibold text-[15px] tracking-[-0.02em]">
            {site.site_name}
          </span>
        </Link>

        <div className="rounded-[10px] border border-border bg-card p-6 shadow-xs">
          <EmailAuthForm />
        </div>

        {site.site_desc ? (
          <p className="text-center text-muted-foreground text-xs leading-relaxed">
            {site.site_desc}
          </p>
        ) : null}
      </div>
    </main>
  );
}
