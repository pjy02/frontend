import { createLazyFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createLazyFileRoute("/dashboard/product")({
  component: ProductRouteLayout,
});

function ProductRouteLayout() {
  return <Outlet />;
}
