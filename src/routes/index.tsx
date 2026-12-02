import { createFileRoute } from "@tanstack/react-router";
import { FlowCheck } from "@/components/flowcheck";
import { getConfig } from "@/flowcheck/gemini";

export const Route = createFileRoute("/")({
  loader: () => getConfig(),
  component: Home,
});

function Home() {
  const config = Route.useLoaderData();
  return <FlowCheck config={config} />;
}
