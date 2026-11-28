import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(
  fileURLToPath(new URL("../../../", import.meta.url))
);
const readProjectFile = (relativePath: string) =>
  readFileSync(path.join(repoRoot, relativePath), "utf8");

describe("protected Admin UI contract", () => {
  it("keeps the Admin theme and motion provider at the application root", () => {
    const main = readProjectFile("apps/admin/src/main.tsx");
    const theme = readProjectFile("apps/admin/src/styles/admin-theme.css");
    const motionProvider = readProjectFile(
      "apps/admin/src/components/motion-provider.tsx"
    );

    expect(main).toContain('import "./styles/admin-theme.css"');
    expect(main).toContain("<MotionProvider>");
    expect(main).toContain('classList.add("admin-console")');
    expect(theme).toContain("--admin-surface:");
    expect(theme).toContain("--admin-motion-easing:");
    expect(theme).toContain("@media (prefers-reduced-motion: reduce)");
    const sharedMotionProvider = readProjectFile(
      "packages/ui/src/components/motion-profile.tsx"
    );
    expect(motionProvider).toContain(
      "<MotionProfileProvider profile={profile}>"
    );
    expect(motionProvider).toContain("motionCssVariables(");
    expect(sharedMotionProvider).toContain("useReducedMotion()");
    expect(sharedMotionProvider).toContain("<MotionConfig");
    expect(sharedMotionProvider).toContain(
      "createContext<MotionSettings | null>(null)"
    );
  });

  it("keeps the flat Linear Sidebar, mobile bar, page container, and content-only route transition", () => {
    const layout = readProjectFile("apps/admin/src/layout/index.tsx");
    const sidebar = readProjectFile("apps/admin/src/layout/sidebar-left.tsx");

    expect(layout).toContain("<SidebarLeft />");
    expect(layout).not.toContain("<Header />");
    expect(layout).toContain("admin-mobile-bar");
    expect(layout).toContain('className="admin-shell"');
    expect(layout).toMatch(
      /<AdminPageTransition\b[^>]*transitionKey=\{pageTransitionKey\}[^>]*>/
    );
    expect(layout).toContain("waitForContent");
    expect(layout).not.toContain("key={pageTransitionKey}");
    const transition = readProjectFile(
      "apps/admin/src/components/page-transition.tsx"
    );
    expect(transition).toContain(
      'className="admin-content__inner admin-page-transition"'
    );
    expect(sidebar).toContain('className="admin-sidebar"');
    expect(sidebar).toContain('className="admin-sidebar-active-indicator"');
    expect(sidebar).toContain('className="admin-sidebar-group-motion"');
    expect(sidebar).toContain("admin-sidebar-footer-tools");
    // asChild HoverCard/Tooltip triggers replace data-slot on collapsed items.
    expect(sidebar).toContain(
      '[data-sidebar="menu-button"][data-active="true"]'
    );
  });

  it("keeps the customized Dashboard layout, ranking, and motion", () => {
    const dashboard = readProjectFile(
      "apps/admin/src/sections/dashboard/components/statistics.tsx"
    );
    const trafficRankingPosition = dashboard.indexOf("<TrafficRanking");
    const businessTrendsPosition = dashboard.indexOf("<BusinessTrends");

    expect(dashboard).toContain("import { PageHeader }");
    expect(dashboard).toContain("import { StatusChip");
    expect(dashboard).toContain(
      "DashboardFadeThrough transitionKey={trafficType}"
    );
    expect(dashboard).toContain("getTrafficRankWidth(item.total, leaderTotal)");
    expect(dashboard).toContain("function TrafficRanking(");
    expect(trafficRankingPosition).toBeGreaterThan(-1);
    expect(businessTrendsPosition).toBeGreaterThan(trafficRankingPosition);
  });

  it("keeps responsive ProTable cards and the viewport-fixed batch toolbar", () => {
    const proTable = readProjectFile(
      "packages/ui/src/composed/pro-table/pro-table.tsx"
    );

    expect(proTable).toContain("<DefaultMobileCard");
    expect(proTable).toContain("<SortableMobileCard");
    expect(proTable).toContain('className="admin-pro-table-mobile');
    expect(proTable).toContain("createPortal(");
    expect(proTable).toContain("pointer-events-none fixed inset-x-3 bottom-");
    expect(proTable).toContain('className="admin-batch-actions');
    expect(proTable).toContain("env(safe-area-inset-bottom)");
  });

  it("keeps complex user and server workspaces out of the raw side Sheet", () => {
    const workspaceAdapter = readProjectFile(
      "apps/admin/src/components/settings-workspace.tsx"
    );
    const workspaceDialog = readProjectFile(
      "apps/admin/src/components/workspace-dialog.tsx"
    );
    const protectedWorkspaces = [
      "apps/admin/src/sections/user/user-form.tsx",
      "apps/admin/src/sections/user/user-subscription/subscription-detail.tsx",
      "apps/admin/src/sections/user/user-subscription/subscription-form.tsx",
      "apps/admin/src/sections/servers/server-form.tsx",
      "apps/admin/src/sections/servers/server-config.tsx",
      "apps/admin/src/sections/servers/server-node-config.tsx",
      "apps/admin/src/sections/servers/server-install.tsx",
      "apps/admin/src/sections/servers/dynamic-multiplier.tsx",
    ].map(readProjectFile);
    const userIndex = readProjectFile("apps/admin/src/sections/user/index.tsx");
    const userRouteEditor = readProjectFile(
      "apps/admin/src/sections/user/route-editor.tsx"
    );
    const serverRouteEditor = readProjectFile(
      "apps/admin/src/sections/servers/route-editor.tsx"
    );
    const productRouteEditor = readProjectFile(
      "apps/admin/src/sections/product/route-editor.tsx"
    );

    expect(workspaceAdapter).toContain("@/components/workspace-dialog");
    expect(workspaceAdapter).toContain("<WorkspaceDialog");
    expect(workspaceAdapter).not.toContain("@workspace/ui/components/sheet");
    expect(workspaceDialog).toContain(
      'className={cn(\n        "admin-workspace-dialog'
    );
    for (const source of protectedWorkspaces) {
      expect(source).not.toContain("@workspace/ui/components/sheet");
      expect(source).toMatch(
        /@\/components\/(?:settings-workspace|workspace-dialog)/
      );
    }
    expect(userIndex).not.toContain("@workspace/ui/components/sheet");
    expect(userRouteEditor).not.toContain("@workspace/ui/components/sheet");
    expect(userIndex).toContain('"/dashboard/user/$userId"');
    expect(serverRouteEditor).toContain('presentation="page"');
    expect(productRouteEditor).toContain('presentation="page"');
  });

  it("lands upstream Admin features in the local page, status, and dialog system", () => {
    const withdrawal = readProjectFile(
      "apps/admin/src/sections/withdrawal/index.tsx"
    );
    const logPage = readProjectFile(
      "apps/admin/src/sections/log/components/log-page.tsx"
    );
    const requestSource = readProjectFile(
      "apps/admin/src/sections/log/request-source.tsx"
    );

    expect(withdrawal).toContain('from "@/components/page-header"');
    expect(withdrawal).toContain('from "@/components/commerce-display"');
    expect(withdrawal).toContain("CommissionStatusChip");
    expect(logPage).toContain('from "@/components/page-header"');
    expect(requestSource).toContain('from "@/components/workspace-dialog"');
    expect(requestSource).not.toContain("@workspace/ui/components/sheet");
  });
});
