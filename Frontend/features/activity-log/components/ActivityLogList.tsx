import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ActivityEventRecord } from "@/lib/activity-log/store";

const AREA_LABELS: Record<string, string> = {
  login: "Login",
  questionnaire: "Questionnaire",
  module: "Module",
};

function areaLabel(area: string) {
  return AREA_LABELS[area] ?? area;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ActivityLogList({ events }: { events: ActivityEventRecord[] }) {
  if (events.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No activity yet</CardTitle>
          <CardDescription>
            Logins and completed steps will appear here.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>User activity</CardTitle>
        <CardDescription>
          Each sign-in and each step a user completes, with their brand.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="pb-2 pr-4 font-medium">When</th>
              <th className="pb-2 pr-4 font-medium">User</th>
              <th className="pb-2 pr-4 font-medium">Brand</th>
              <th className="pb-2 pr-4 font-medium">Part</th>
              <th className="pb-2 font-medium">Step</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr className="border-t border-border" key={event.id}>
                <td className="py-3 pr-4 align-top text-muted-foreground">
                  {formatWhen(event.createdAt)}
                </td>
                <td className="py-3 pr-4 align-top">
                  {event.userEmail ?? "Unknown user"}
                </td>
                <td className="py-3 pr-4 align-top">
                  {event.brandName ?? "No brand"}
                </td>
                <td className="py-3 pr-4 align-top">{areaLabel(event.area)}</td>
                <td className="py-3 align-top">{event.stepLabel ?? event.event}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
