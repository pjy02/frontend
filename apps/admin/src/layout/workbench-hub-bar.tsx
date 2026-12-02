import { Link } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { useTranslation } from "react-i18next";

interface HubTab {
  key: string;
  to: string;
  label: string;
  match: (pathname: string) => boolean;
}

export function WorkbenchHubBar({ pathname }: { pathname: string }) {
  const { t } = useTranslation("menu");

  const isCommerce =
    pathname === "/dashboard/product" ||
    pathname === "/dashboard/order" ||
    pathname === "/dashboard/withdrawal" ||
    pathname === "/dashboard/coupon" ||
    pathname === "/dashboard/payment";

  const isOpsAudit =
    pathname.startsWith("/dashboard/log") ||
    pathname === "/dashboard/announcement" ||
    pathname === "/dashboard/marketing" ||
    pathname === "/dashboard/document" ||
    pathname === "/dashboard/ads";

  if (!(isCommerce || isOpsAudit)) {
    return null;
  }

  const title = isCommerce
    ? t("Products & Orders", "Products & Orders")
    : t("Ops & Audit", "Ops & Audit");

  const tabs: HubTab[] = isCommerce
    ? [
        {
          key: "product",
          to: "/dashboard/product",
          label: t("Product Management", "Products"),
          match: (p) => p === "/dashboard/product",
        },
        {
          key: "order",
          to: "/dashboard/order",
          label: t("Order Management", "Orders"),
          match: (p) => p === "/dashboard/order",
        },
        {
          key: "withdrawal",
          to: "/dashboard/withdrawal",
          label: t("Commission Management", "Commissions"),
          match: (p) => p === "/dashboard/withdrawal",
        },
        {
          key: "coupon",
          to: "/dashboard/coupon",
          label: t("Coupon Management", "Coupons"),
          match: (p) => p === "/dashboard/coupon",
        },
        {
          key: "payment",
          to: "/dashboard/payment",
          label: t("Payment Config", "Payments"),
          match: (p) => p === "/dashboard/payment",
        },
      ]
    : [
        {
          key: "log",
          to: "/dashboard/log/admin",
          label: t("Logs & Analytics", "Logs & Analytics"),
          match: (p) => p.startsWith("/dashboard/log"),
        },
        {
          key: "announcement",
          to: "/dashboard/announcement",
          label: t("Announcement Management", "Announcements"),
          match: (p) => p === "/dashboard/announcement",
        },
        {
          key: "marketing",
          to: "/dashboard/marketing",
          label: t("Marketing Management", "Marketing"),
          match: (p) => p === "/dashboard/marketing",
        },
        {
          key: "document",
          to: "/dashboard/document",
          label: t("Document Management", "Documents"),
          match: (p) => p === "/dashboard/document",
        },
        {
          key: "ads",
          to: "/dashboard/ads",
          label: t("ADS Config", "Ads"),
          match: (p) => p === "/dashboard/ads",
        },
      ];

  return (
    <header className="v2-viewbar">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="mr-1.5 font-semibold text-[12.5px] text-foreground tracking-[-0.015em]">
          {title}
        </span>
        <nav
          aria-label={title}
          className="inline-flex flex-wrap items-center gap-1"
        >
          {tabs.map((tab) => {
            const active = tab.match(pathname);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={cn("v2-subtab", active && "is-active")}
                key={tab.key}
                to={tab.to}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
