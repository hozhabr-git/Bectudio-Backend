import { PageShell } from "@/components/ds/PageShell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function CampaignStudioLoading() {
  const inlineSkeleton = (className: string) => (
    <span
      aria-hidden="true"
      className={`block animate-pulse rounded-md bg-muted ${className}`}
    />
  );

  return (
    <PageShell
      actions={<Skeleton className="h-9 w-36" />}
      eyebrow={inlineSkeleton("h-3 w-40")}
      maxWidth="6xl"
      subtitle={inlineSkeleton("h-4 w-full max-w-xl")}
      title={inlineSkeleton("h-10 w-72")}
    >
      <div
        aria-label="Loading Campaign Studio"
        className="grid gap-4 lg:grid-cols-2"
      >
        {[0, 1].map((item) => (
          <Card key={item}>
            <CardHeader className="space-y-3">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-4 w-36" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-2 w-full" />
              <Skeleton className="h-8 w-48" />
            </CardContent>
          </Card>
        ))}
      </div>
    </PageShell>
  );
}
