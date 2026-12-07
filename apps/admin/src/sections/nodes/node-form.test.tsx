// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { getListenerChoices } from "@/utils/listeners";
import NodeForm from "./node-form";

const first = "6681a48f-6d42-4b71-93bf-1d2637db9874";
const second = "d6c98765-a28b-4708-8d40-d86a1c40d916";
const protocols = [
  {
    listener_id: first,
    type: "vless",
    transport: "tcp",
    port: 443,
    enable: true,
  },
  {
    listener_id: second,
    type: "vless",
    transport: "xhttp",
    path: "/x",
    port: 443,
    enable: true,
  },
] as API.Protocol[];
vi.mock("@/stores/node", () => ({ useNode: () => ({ tags: [] }) }));
vi.mock("@/stores/server", () => ({
  refreshServerInventory: vi.fn(),
  useServer: () => ({
    servers: [
      { id: 7, name: "Shared", address: "node.example", listener_mode: true },
    ],
    fetchServers: vi.fn(),
    getAvailableProtocols: (id?: number) =>
      id === 7 ? getListenerChoices(protocols) : [],
  }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));
afterEach(cleanup);

async function save() {
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await screen.findByRole("alertdialog");
  fireEvent.click(screen.getByRole("button", { name: "Confirm save" }));
}

it("binds the second same-port VLESS by ID and keeps a manually configured public port", async () => {
  const submit = vi.fn().mockResolvedValue(true);
  render(
    <NodeForm
      initialValues={{
        name: "Edge",
        address: "public.example",
        port: 9443,
        protocol: "vless",
        server_id: 7,
        listener_id: first,
        tags: [],
      }}
      onSubmit={submit}
      title="Entry"
      trigger="Edit node"
    />
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit node" }));
  const choice = screen.getByLabelText("Protocol");
  expect(choice.textContent).toContain("vless · tcp");
  fireEvent.click(choice);
  fireEvent.click(screen.getByRole("button", { name: /vless · xhttp/ }));
  await save();
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0]?.[0]).toMatchObject({
    server_id: 7,
    listener_id: second,
    protocol: "vless",
    port: 9443,
    address: "public.example",
  });
});

it("requires an explicit choice when the selected server has several instances", async () => {
  const submit = vi.fn().mockResolvedValue(true);
  render(<NodeForm onSubmit={submit} title="Node" trigger="New entry" />);
  fireEvent.click(screen.getByText("New entry", { selector: "button" }));
  expect(
    (screen.getByLabelText("Protocol") as HTMLButtonElement).disabled
  ).toBe(true);
  fireEvent.click(screen.getByLabelText("Server"));
  fireEvent.click(screen.getByRole("button", { name: /Shared node.example/ }));
  const protocol = screen.getByLabelText("Protocol");
  expect(protocol.textContent).toContain("Select protocol…");
  fireEvent.click(protocol);
  fireEvent.click(screen.getByRole("button", { name: /vless · xhttp/ }));
  await save();
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0]?.[0]).toMatchObject({
    listener_id: second,
    protocol: "vless",
    server_id: 7,
    port: 443,
  });
});
