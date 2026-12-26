import type { Metadata } from "next";

import { PaginationControls } from "@/components/PaginationControls";
import { ActivityLogList } from "@/features/activity-log/components/ActivityLogList";
import { requirePlatformOwner } from "@/features/auth/queries";
import { listRemoteActivity } from "@/lib/activity-log/remote";
import { paginationInputFromSearchParams } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Activity log",
};

export const dynamic = "force-dynamic";

const AREAS = [
  { id: "", label: "All parts" },
  { id: "login", label: "Login" },
  { id: "questionnaire", label: "Questionnaire" },
  { id: "module", label: "Modules" },
];

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, profile } = await requirePlatformOwner("/admin/activity");
  const params = (await searchParams) ?? {};
  const query = firstParam(params.q).trim();
  const area = firstParam(params.area).trim();
  const { events, pagination } = await listRemoteActivity({
    pagination: paginationInputFromSearchParams(params),
    query,
    area,
  });

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            User activity
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            {area === "login" ? "Audit login" : "Activity log"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed in as {user.email ?? profile.email}. Logins and the steps
            users complete are stored in the activity Postgres database, separate from
            the app database.
          </p>
        </div>

        <form className="flex flex-wrap items-end gap-3" method="get">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Brand or email</span>
            <input
              className="h-10 rounded-md border border-border bg-background px-3"
              defaultValue={query}
              name="q"
              placeholder="Search"
              type="search"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Part</span>
            <select
              className="h-10 rounded-md border border-border bg-background px-3"
              defaultValue={area}
              name="area"
            >
              {AREAS.map((item) => (
                <option key={item.id || "all"} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="h-10 rounded-md border border-border px-4 text-sm"
            type="submit"
          >
            Filter
          </button>
        </form>

        <ActivityLogList events={events} />
        <PaginationControls
          basePath="/admin/activity"
          pagination={pagination}
          params={{ q: query, area }}
        />
      </section>
    </main>
  );
}
