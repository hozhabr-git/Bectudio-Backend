/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";

import { getPublicCampaignPresentation } from "@/features/campaign-studio/proposal-builder/presentation-persistence";
import { getPublicProposalWorkflow } from "@/features/campaign-studio/proposal-builder/proposal-workflow";
import { presentationTextDirection } from "@/features/campaign-studio/proposal-builder/presentation-workflow";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

function ProposalLogo({
  alignment,
  alt,
  src,
}: {
  alignment: "left" | "right";
  alt: string;
  src: string | null;
}) {
  return (
    <span className="flex h-8 w-[42%] items-center sm:h-10">
      {src ? (
        <img
          alt={alt}
          className={`block h-full w-full object-contain ${alignment === "left" ? "object-left" : "object-right"}`}
          src={src}
        />
      ) : null}
    </span>
  );
}

export default async function PublicPresentationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const proposal = await getPublicProposalWorkflow(token);
  const presentation = proposal ? null : await getPublicCampaignPresentation(token);
  if (!proposal && !presentation) notFound();

  if (proposal) {
    return (
      <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8" dir={proposal.textDirection} lang={proposal.outputLocale}>
        <div className="mx-auto max-w-6xl space-y-6">
          {proposal.slides.map((slide) => {
            const direction = presentationTextDirection(`${slide.title}\n${slide.body}`);
            const rtl = direction === "rtl";
            return (
              <article
                className="overflow-hidden rounded-lg bg-slate-900 shadow-2xl"
                key={slide.id}
              >
                <div className={`relative isolate w-full overflow-hidden ${slide.visualUrl ? "" : "aspect-video"}`}>
                  {slide.visualUrl ? (
                    <img
                      alt=""
                      className="block h-auto w-full opacity-75"
                      src={slide.visualUrl}
                    />
                  ) : null}
                  <div className={`absolute inset-0 ${rtl ? "bg-gradient-to-l" : "bg-gradient-to-r"} from-slate-950/90 via-slate-950/45 to-slate-950/20`} />
                  <div
                    className={`absolute inset-0 flex h-full max-w-[72%] flex-col justify-center p-[6%] ${rtl ? "ml-auto items-end text-right" : "mr-auto items-start text-left"}`}
                    dir={direction}
                  >
                    <p className="text-xs font-semibold uppercase tracking-widest text-cyan-200">{slide.narrativeRole}</p>
                    <h1 className="mt-4 text-3xl font-semibold leading-tight sm:text-5xl">{slide.title}</h1>
                    <p className="mt-5 whitespace-pre-wrap text-base leading-7 text-slate-100 sm:text-lg">{slide.body}</p>
                  </div>
                </div>
                <footer className="flex min-h-16 items-center justify-between border-t border-slate-200 bg-white px-[5%] py-3 sm:min-h-20" dir="ltr">
                  <ProposalLogo alignment="left" alt="Kanoon Iran Novin" src={proposal.kanoonLogoUrl} />
                  <ProposalLogo alignment="right" alt={`${proposal.brandName} logo`} src={proposal.brandLogoUrl} />
                </footer>
              </article>
            );
          })}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-4 text-slate-950 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {presentation!.slides.map((slide) => (
          <article className="aspect-video overflow-hidden rounded-lg bg-white p-[7%] shadow-sm" key={slide.slideId}>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">{slide.narrativeRole}</p>
            <h1 className="mt-5 max-w-3xl text-3xl font-semibold leading-tight sm:text-5xl" dir="auto">{slide.title}</h1>
            {slide.subtitle ? <p className="mt-5 max-w-2xl text-lg text-slate-600" dir="auto">{slide.subtitle}</p> : null}
            {slide.body ? <p className="mt-6 max-w-2xl whitespace-pre-wrap text-base leading-7 text-slate-700" dir="auto">{slide.body}</p> : null}
            {slide.bullets?.length ? <ul className="mt-6 max-w-2xl list-disc space-y-2 pl-5 text-slate-700">{slide.bullets.map((bullet) => <li dir="auto" key={bullet}>{bullet}</li>)}</ul> : null}
          </article>
        ))}
      </div>
    </main>
  );
}
