import { Link } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowLeft } from "lucide-react";
import type * as React from "react";

interface PageHeaderBackLink {
  label: React.ReactNode;
  onClick?: () => void;
  to?: string;
  search?: Record<string, unknown>;
}

interface PageHeaderProps
  extends Omit<React.ComponentProps<"header">, "title"> {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  back?: PageHeaderBackLink;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  back,
  actions,
  className,
  children,
  ...props
}: PageHeaderProps) {
  return (
    <header className={cn("admin-page-header", className)} {...props}>
      <div className="admin-page-header__copy">
        {back ? (
          <>
            {back.onClick ? (
              <button
                className="admin-page-header__back"
                onClick={back.onClick}
                type="button"
              >
                <ArrowLeft aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{back.label}</span>
              </button>
            ) : back.to ? (
              <Link
                className="admin-page-header__back"
                resetScroll={false}
                search={back.search as Record<string, never> | undefined}
                to={back.to as "/"}
              >
                <ArrowLeft aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{back.label}</span>
              </Link>
            ) : null}
            <span aria-hidden="true" className="admin-page-header__sep">
              /
            </span>
          </>
        ) : null}
        {eyebrow ? (
          <>
            <span className="admin-page-header__eyebrow">{eyebrow}</span>
            <span aria-hidden="true" className="admin-page-header__sep">
              /
            </span>
          </>
        ) : null}
        <h1 className="admin-page-header__title">{title}</h1>
        {description ? <p className="sr-only">{description}</p> : null}
        {children}
      </div>
      {actions ? (
        <div className="admin-page-header__actions">{actions}</div>
      ) : null}
    </header>
  );
}
