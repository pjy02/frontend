import { createLazyFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createLazyFileRoute("/dashboard/user")({
  component: UserRouteLayout,
});

function UserRouteLayout() {
  return <Outlet />;
}
