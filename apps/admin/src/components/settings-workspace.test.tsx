// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFormSafety } from "./form-safety";
import {
  type SettingsWorkspaceGroup,
  SettingsWorkspaceShell,
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./settings-workspace";

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => null,
}));

vi.mock("@workspace/ui/composed/icon", () => ({ Icon: () => null }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (_key: string, fallback: string) => fallback,
  }),
}));

function SitePanelMock() {
  const [open, setOpen] = useState(false);
  const form = useForm({ defaultValues: { site_name: "Initial Site" } });
  const safety = useFormSafety({ form, open, onOpenChange: setOpen });

  return (
    <Sheet onOpenChange={safety.requestOpenChange} open={open}>
      <SheetTrigger asChild>
        <button type="button">Open Site</button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Site Settings</SheetTitle>
        </SheetHeader>
        <input aria-label="Site Name" {...form.register("site_name")} />
        <SheetFooter>
          <button onClick={() => safety.requestOpenChange(false)} type="button">
            Cancel
          </button>
        </SheetFooter>
      </SheetContent>
      {safety.dialogs}
    </Sheet>
  );
}

function CurrencyPanelMock() {
  const [open, setOpen] = useState(false);
  const form = useForm({ defaultValues: { currency_unit: "USD" } });
  const safety = useFormSafety({ form, open, onOpenChange: setOpen });

  return (
    <Sheet onOpenChange={safety.requestOpenChange} open={open}>
      <SheetTrigger asChild>
        <button type="button">Open Currency</button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Currency Settings</SheetTitle>
        </SheetHeader>
        <input aria-label="Currency Unit" {...form.register("currency_unit")} />
      </SheetContent>
      {safety.dialogs}
    </Sheet>
  );
}

const groups: SettingsWorkspaceGroup[] = [
  {
    id: "basic",
    title: "Basic",
    items: [
      {
        id: "site",
        title: "Site",
        description: "Manage site metadata",
        icon: "mdi:web",
        component: SitePanelMock,
      },
      {
        id: "currency",
        title: "Currency",
        description: "Manage currency format",
        icon: "mdi:currency-usd",
        component: CurrencyPanelMock,
      },
    ],
  },
];

beforeEach(() => {
  window.history.replaceState({}, "", "/dashboard/system");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("SettingsWorkspaceShell dual-mode workspace", () => {
  it("renders settings inline without dialogs and switches tabs cleanly when clean", async () => {
    render(<SettingsWorkspaceShell defaultId="site" groups={groups} />);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByLabelText("Site Name")).toBeTruthy();
    expect(screen.getByText("Manage site metadata")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Currency" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Currency Unit")).toBeTruthy();
    });
    expect(window.location.search).toContain("tab=currency");
  });

  it("guards dirty edits when switching tabs and respects Keep editing vs Discard", async () => {
    render(<SettingsWorkspaceShell defaultId="site" groups={groups} />);

    const input = screen.getByLabelText("Site Name") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Edited Site" } });

    fireEvent.click(screen.getByRole("button", { name: "Currency" }));
    await screen.findByText("Discard unsaved changes?");

    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    await waitFor(() => {
      expect(screen.queryByText("Discard unsaved changes?")).toBeNull();
    });
    expect((screen.getByLabelText("Site Name") as HTMLInputElement).value).toBe(
      "Edited Site"
    );

    fireEvent.click(screen.getByRole("button", { name: "Currency" }));
    await screen.findByText("Discard unsaved changes?");
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Currency Unit")).toBeTruthy();
    });
  });

  it("switches to a target tab on admin:settings-tab event", async () => {
    render(<SettingsWorkspaceShell defaultId="site" groups={groups} />);
    expect(screen.getByLabelText("Site Name")).toBeTruthy();

    window.dispatchEvent(
      new CustomEvent("admin:settings-tab", {
        detail: { url: "/dashboard/system", tab: "currency" },
      })
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Currency Unit")).toBeTruthy();
    });
  });

  it("reads, switches, and syncs tab state under hash history URLs", async () => {
    window.history.replaceState({}, "", "/#/dashboard/system?tab=currency");
    render(<SettingsWorkspaceShell defaultId="site" groups={groups} />);

    // Initial mount honors ?tab= inside window.location.hash
    expect(screen.getByLabelText("Currency Unit")).toBeTruthy();

    // Same-route sidebar event matches hash pathname (not window.location.pathname)
    window.dispatchEvent(
      new CustomEvent("admin:settings-tab", {
        detail: { url: "/dashboard/system", tab: "site" },
      })
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Site Name")).toBeTruthy();
    });
    expect(window.location.hash).toBe("#/dashboard/system?tab=site");
    expect(window.location.search).toBe("");
  });

  it("preserves standalone dialog mode outside SettingsWorkspaceShell", async () => {
    render(<SitePanelMock />);

    expect(screen.queryByLabelText("Site Name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open Site" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText("Site Name")).toBeTruthy();
  });
});
