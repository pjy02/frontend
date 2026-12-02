// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { SidebarProvider } from "@workspace/ui/components/sidebar";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { NavItem } from "./navs";
import { SidebarLeft } from "./sidebar-left";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: () => "/dashboard/servers",
}));
vi.mock("@/stores/global", () => ({
  useGlobalStore: () => ({ common: { site: { site_name: "PPanel" } } }),
}));
const minimalNavs: NavItem[] = [
  {
    title: "Infrastructure",
    items: [
      { title: "Servers", url: "/dashboard/servers" },
      { title: "Nodes", url: "/dashboard/nodes" },
    ],
  },
];

const mockUseNavs = vi.fn<() => NavItem[]>(() => minimalNavs);

vi.mock("./navs", () => ({
  useNavs: () => mockUseNavs(),
}));
vi.mock("./timezone-switch", () => ({ default: () => null }));
vi.mock("./admin-search", () => ({ AdminSearch: () => null }));
vi.mock("@/components/theme-switch", () => ({ AdminThemeSwitch: () => null }));
vi.mock("@/components/theme-transition-provider", () => ({
  useAdminThemeTransition: () => null,
}));
vi.mock("@workspace/ui/integrations/theme", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));
vi.mock("@workspace/ui/composed/language-switch", () => ({
  LanguageSwitch: () => null,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));
beforeEach(() => {
  mockUseNavs.mockReturnValue(minimalNavs);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens collapsed navigation with the keyboard, moves through links and restores focus", async () => {
  render(
    <SidebarProvider defaultOpen={false}>
      <SidebarLeft />
    </SidebarProvider>
  );
  const trigger = screen.getByRole("button", { name: "Infrastructure" });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  await screen.findByRole("menu", { name: "Infrastructure" });
  const servers = screen.getByRole("menuitem", { name: "Servers" });
  await waitFor(() => expect(document.activeElement).toBe(servers));
  fireEvent.keyDown(servers, { key: "ArrowDown" });
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Nodes" })
    )
  );
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it("immediately removes collapsed group links from interactive navigation", async () => {
  render(
    <SidebarProvider defaultOpen>
      <SidebarLeft />
    </SidebarProvider>
  );
  const group = screen.getByRole("button", { name: "Infrastructure" });
  await waitFor(() => expect(group.getAttribute("aria-expanded")).toBe("true"));
  fireEvent.click(group);
  expect(group.getAttribute("aria-expanded")).toBe("false");
  const content = document.getElementById(group.getAttribute("aria-controls")!);
  expect(content?.querySelector("[inert]")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Nodes" })).toBeNull();
});

it("renders the prototype 2-group flat ops workbench with expanded collapsible secondary hubs and settings entry", async () => {
  mockUseNavs.mockReturnValue([
    { title: "Dashboard", url: "/dashboard" },
    {
      title: "Infrastructure",
      items: [
        { title: "Servers", url: "/dashboard/servers" },
        { title: "Nodes", url: "/dashboard/nodes" },
        { title: "Subscribe", url: "/dashboard/subscribe" },
      ],
    },
    {
      title: "Users",
      items: [
        { title: "Users", url: "/dashboard/user" },
        { title: "Tickets", url: "/dashboard/ticket" },
      ],
    },
    {
      title: "Commerce",
      items: [
        { title: "Products", url: "/dashboard/product" },
        { title: "Orders", url: "/dashboard/order" },
      ],
    },
  ]);

  render(
    <SidebarProvider defaultOpen>
      <SidebarLeft />
    </SidebarProvider>
  );

  // Group 1: 4 direct flat items
  expect(screen.getByRole("link", { name: "Overview" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Network" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Ticket Inbox" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Users 360°" })).toBeTruthy();

  // Group 2: 2 default-expanded collapsible hub buttons for 1-click access & vertical balance
  const commerceHub = screen.getByRole("button", {
    name: "Products & Orders",
  });
  const auditHub = screen.getByRole("button", { name: "Ops & Audit" });
  expect(commerceHub.getAttribute("aria-expanded")).toBe("true");
  expect(auditHub.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("link", { name: "Products" })).toBeTruthy();

  // Collapsing commerce hub hides sub-route links cleanly
  fireEvent.click(commerceHub);
  expect(commerceHub.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("link", { name: "Products" })).toBeNull();

  // Pinned Settings Center entry
  expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
});
