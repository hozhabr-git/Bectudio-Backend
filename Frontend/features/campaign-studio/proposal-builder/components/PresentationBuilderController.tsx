"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { PresentationBuilderWorkspace } from "@/features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace";
import { publishPresentationAction, savePresentationAction } from "@/features/campaign-studio/proposal-builder/presentation-actions";
import type { CanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-contract";
import type { PresentationTemplate } from "@/features/campaign-studio/proposal-builder/presentation-template-contract";
import type {
  LocalLogoPreviews,
  PresentationPreviewAsset,
  PresentationPreviewChecklistItem,
  PresentationPreviewReviewIssue,
} from "@/features/campaign-studio/proposal-builder/presentation-preview-types";

type LogoKind = keyof LocalLogoPreviews;

function withTemplate(
  presentation: CanonicalPresentation,
  templateKey: string,
  templates: PresentationTemplate[],
): CanonicalPresentation {
  const template = templates.find(
    (candidate) => candidate.templateKey === templateKey,
  );
  if (!template) return presentation;

  return {
    ...presentation,
    setup: {
      ...presentation.setup,
      template: {
        templateId: template.templateId,
        templateKey: template.templateKey,
        version: template.version,
      },
    },
    slides: presentation.slides.map((slide) => {
      const nextLayout = template.layouts.find(
        (layout) => layout.layoutKey === slide.layout.layoutKey,
      );
      if (!nextLayout) return slide;
      return {
        ...slide,
        layout: {
          layoutId: nextLayout.layoutId,
          layoutKey: nextLayout.layoutKey,
        },
      };
    }),
  };
}

export type PresentationBuilderControllerProps = {
  assets: PresentationPreviewAsset[];
  brandName?: string;
  developmentPreview?: boolean;
  initialChecklist: PresentationPreviewChecklistItem[];
  initialPresentation: CanonicalPresentation;
  initialSelectedAssetIds: string[];
  reviewIssues: PresentationPreviewReviewIssue[];
  templates: PresentationTemplate[];
};

export function PresentationBuilderController({
  assets,
  brandName = "Bextudio",
  developmentPreview = false,
  initialChecklist,
  initialPresentation,
  initialSelectedAssetIds,
  reviewIssues,
  templates,
}: PresentationBuilderControllerProps) {
  const [presentation, setPresentation] = useState<CanonicalPresentation>(() =>
    structuredClone(initialPresentation),
  );
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>(() => [
    ...initialSelectedAssetIds,
  ]);
  const [checklist, setChecklist] = useState<PresentationPreviewChecklistItem[]>(
    () => structuredClone(initialChecklist),
  );
  const [logoPreviews, setLogoPreviews] = useState<LocalLogoPreviews>({});
  const logoPreviewsRef = useRef<LocalLogoPreviews>({});
  const [persistenceMessage, setPersistenceMessage] = useState<string | null>(null);
  const [persistencePending, startPersistence] = useTransition();

  useEffect(() => {
    logoPreviewsRef.current = logoPreviews;
  }, [logoPreviews]);

  useEffect(
    () => () => {
      Object.values(logoPreviewsRef.current).forEach((preview) => {
        if (preview) URL.revokeObjectURL(preview.objectUrl);
      });
    },
    [],
  );

  const selectedTemplate = useMemo(
    () =>
      templates.find(
        (template) =>
          template.templateId === presentation.setup.template.templateId &&
          template.version === presentation.setup.template.version,
      ) ?? templates[0],
    [presentation.setup.template, templates],
  );

  const handleTemplateSelect = useCallback(
    (templateKey: string) => {
      setPresentation((current) => withTemplate(current, templateKey, templates));
    },
    [templates],
  );

  const handleAssetToggle = useCallback((assetId: string) => {
    setSelectedAssetIds((current) =>
      current.includes(assetId)
        ? current.filter((id) => id !== assetId)
        : [...current, assetId],
    );
  }, []);

  const handleChecklistToggle = useCallback((itemId: string) => {
    setChecklist((current) =>
      current.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item,
      ),
    );
  }, []);

  const handleLogoSelect = useCallback((kind: LogoKind, file: File | null) => {
    setLogoPreviews((current) => {
      const previous = current[kind];
      if (previous) URL.revokeObjectURL(previous.objectUrl);
      if (!file) {
        const next = { ...current };
        delete next[kind];
        return next;
      }
      return {
        ...current,
        [kind]: {
          name: file.name,
          objectUrl: URL.createObjectURL(file),
        },
      };
    });
  }, []);

  const handleReset = useCallback(() => {
    Object.values(logoPreviewsRef.current).forEach((preview) => {
      if (preview) URL.revokeObjectURL(preview.objectUrl);
    });
    setLogoPreviews({});
    setPresentation(structuredClone(initialPresentation));
    setSelectedAssetIds([...initialSelectedAssetIds]);
    setChecklist(structuredClone(initialChecklist));
  }, [initialChecklist, initialPresentation, initialSelectedAssetIds]);

  const handleResetSlide = useCallback(
    (slideId: string) => {
      setPresentation((current) => {
        const original = initialPresentation.slides.find(
          (slide) => slide.slideId === slideId,
        );
        const currentSlide = current.slides.find(
          (slide) => slide.slideId === slideId,
        );
        const template = templates.find(
          (candidate) =>
            candidate.templateId === current.setup.template.templateId &&
            candidate.version === current.setup.template.version,
        );
        if (!original || !currentSlide || !template) return current;
        const layout = template.layouts.find(
          (candidate) => candidate.layoutKey === original.layout.layoutKey,
        );
        if (!layout) return current;
        return {
          ...current,
          slides: current.slides.map((slide) =>
            slide.slideId === slideId
              ? {
                  ...original,
                  order: currentSlide.order,
                  layout: {
                    layoutId: layout.layoutId,
                    layoutKey: layout.layoutKey,
                  },
                }
              : slide,
          ),
        };
      });
    },
    [initialPresentation, templates],
  );

  const handleSave = useCallback(() => {
    startPersistence(async () => {
      const result = await savePresentationAction(presentation);
      setPersistenceMessage(result.ok ? `Saved presentation version ${result.version}.` : result.message);
    });
  }, [presentation]);

  const handlePublish = useCallback(() => {
    startPersistence(async () => {
      const result = await publishPresentationAction(presentation);
      setPersistenceMessage(result.ok ? `Public proposal created at ${result.publicPath}` : result.message);
    });
  }, [presentation]);

  if (!selectedTemplate) return null;

  return (
    <PresentationBuilderWorkspace
      assets={assets}
      brandName={brandName}
      checklist={checklist}
      developmentPreview={developmentPreview}
      localLogoPreviews={logoPreviews}
      onAssetToggle={handleAssetToggle}
      onChecklistToggle={handleChecklistToggle}
      onLogoSelect={handleLogoSelect}
      onPresentationChange={setPresentation}
      onPublish={handlePublish}
      onReset={handleReset}
      onResetSlide={handleResetSlide}
      onSave={handleSave}
      onTemplateSelect={handleTemplateSelect}
      persistenceMessage={persistenceMessage}
      persistencePending={persistencePending}
      presentation={presentation}
      reviewIssues={reviewIssues}
      selectedAssetIds={selectedAssetIds}
      selectedTemplate={selectedTemplate}
      templates={templates}
    />
  );
}
