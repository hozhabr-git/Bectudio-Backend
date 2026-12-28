import type { Metadata } from "next";
import Link from "next/link";

import { requirePlatformOwner } from "@/features/auth/queries";
import { ReopenSubmissionButton } from "@/features/questionnaire/components/ReopenSubmissionButton";
import { getIntakeSubmissionsForAdmin } from "@/features/questionnaire/queries";
import { filledSubmissionSections } from "@/features/questionnaire/submission-display";

export const metadata: Metadata = {
  title: "Answered Brain Questions",
};

export const dynamic = "force-dynamic";

type AdminSubmissionsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

export default async function AdminSubmissionsPage({
  searchParams,
}: AdminSubmissionsPageProps) {
  const { user, profile } = await requirePlatformOwner("/admin/submissions");
  const params = (await searchParams) ?? {};
  const requestedBrandId = params.brandId;
  const brandId =
    typeof requestedBrandId === "string" && requestedBrandId.trim()
      ? requestedBrandId.trim()
      : null;
  const allSubmissions = await getIntakeSubmissionsForAdmin();
  const submissions = brandId
    ? allSubmissions.filter((submission) => submission.brandId === brandId)
    : allSubmissions;
  const selectedBrandName = brandId
    ? allSubmissions.find((submission) => submission.brandId === brandId)?.brandName
    : null;
  const email = user.email ?? profile.email;

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            Brand research · Questionnaires
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            Answered Brain Questions
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed in as {email}. Showing answered questionnaire questions
            {selectedBrandName ? ` for ${selectedBrandName}` : ""}. Download any
            submission as a Word document.
          </p>
          {brandId ? (
            <Link
              className="mt-3 inline-block text-sm text-[var(--bv-accent)] hover:underline"
              href="/admin/submissions"
            >
              View all brands
            </Link>
          ) : null}
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Brand</th>
                <th className="px-4 py-2.5 text-left font-medium">Submitted</th>
                <th className="px-4 py-2.5 text-left font-medium">Export</th>
                <th className="px-4 py-2.5 text-left font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((submission) => {
                const sections = filledSubmissionSections(submission.snapshot);
                const answerCount = sections.reduce(
                  (count, section) => count + section.questions.length,
                  0,
                );

                return (
                  <tr className="border-t border-border" key={submission.snapshotId}>
                    <td className="p-0" colSpan={4}>
                      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-3">
                        <p className="font-medium">{submission.brandName}</p>
                        <p className="text-muted-foreground">
                          {formatDate(submission.submittedAt)}
                        </p>
                        <a
                          className="text-[var(--bv-accent)] hover:underline"
                          download
                          href={`/api/questionnaire/${submission.snapshotId}/docx`}
                        >
                          Download Word
                        </a>
                        <ReopenSubmissionButton snapshotId={submission.snapshotId} />
                      </div>

                      <details className="border-t border-border bg-muted/20" open>
                        <summary className="cursor-pointer px-4 py-3 font-medium">
                          Filled questions ({answerCount})
                        </summary>
                        <div className="space-y-6 border-t border-border px-4 py-5">
                          {sections.map((section) => (
                            <section className="space-y-3" key={section.id}>
                              <h2 className="text-base font-semibold">
                                {section.title}
                              </h2>
                              <div className="grid gap-3">
                                {section.questions.map((question) => (
                                  <article
                                    className="rounded-lg border border-border bg-background p-4"
                                    key={question.id}
                                  >
                                    <h3 className="text-sm font-medium leading-6">
                                      {question.questionText}
                                    </h3>
                                    <p
                                      className="mt-2 whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm leading-6"
                                      dir="auto"
                                    >
                                      {question.answer}
                                    </p>
                                  </article>
                                ))}
                              </div>
                            </section>
                          ))}
                          {answerCount === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              No filled answers were stored in this submission.
                            </p>
                          ) : null}
                        </div>
                      </details>
                    </td>
                  </tr>
                );
              })}
              {submissions.length === 0 ? (
                <tr className="border-t border-border">
                  <td
                    className="px-4 py-6 text-center text-muted-foreground"
                    colSpan={4}
                  >
                    {brandId
                      ? "No answered brain questions for this brand yet."
                      : "No answered brain questions yet."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
