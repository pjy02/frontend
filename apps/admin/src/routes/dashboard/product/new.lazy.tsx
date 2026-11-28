import { createLazyFileRoute } from "@tanstack/react-router";
import { ProductRouteEditor } from "@/sections/product/route-editor";

export const Route = createLazyFileRoute("/dashboard/product/new")({
  component: ProductRouteEditor,
});
