import { createLazyFileRoute, Outlet } from "@tanstack/react-router";
import { LogNavigation } from "@/sections/log/log-navigation";

export const Route = createLazyFileRoute("/dashboard/log")({
  component: LogLayout,
});

function LogLayout() {
  return (
    <div className="admin-log-layout flex flex-col gap-0">
      <LogNavigation />
      <Outlet />
    </div>
  );
}
