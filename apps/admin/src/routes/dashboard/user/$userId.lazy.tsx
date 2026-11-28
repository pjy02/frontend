import { createLazyFileRoute } from "@tanstack/react-router";
import { UserRouteEditor } from "@/sections/user/route-editor";

export const Route = createLazyFileRoute("/dashboard/user/$userId")({
  component: UserEditorRoute,
});

function UserEditorRoute() {
  const { userId } = Route.useParams();
  return <UserRouteEditor userId={Number(userId)} />;
}
