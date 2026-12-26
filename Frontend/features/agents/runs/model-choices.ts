import {
  IMAGE_MODELS,
  TEXT_MODELS,
  VIDEO_MODELS,
  isOpenRouterImageModel,
  type ImageModelId,
  type TextModelId,
  type VideoModelId,
} from "@/lib/openrouter/models";

export type ModelChoice<TId extends string = string> = {
  id: TId;
  label: string;
};

export function textModelChoices(): ModelChoice<TextModelId>[] {
  return TEXT_MODELS.map((model) => ({ id: model.id, label: model.name }));
}

const HIGGSFIELD_SEEDREAM_MODEL = "bytedance/seedream/v5/pro";
const OPENROUTER_SEEDREAM_MODEL = "bytedance-seed/seedream-5-5";

export function imageModelChoices(): ModelChoice<ImageModelId>[] {
  return IMAGE_MODELS.filter((model) => model.id !== HIGGSFIELD_SEEDREAM_MODEL).map(
    (model) => ({
      id: model.id,
      label: `${isOpenRouterImageModel(model.id) ? "OpenRouter" : "Higgsfield"} · ${model.name}`,
    }),
  );
}

/** The image picker shows OpenRouter Seedream. A saved Higgsfield Seedream choice follows it. */
export function selectableImageModel(model: ImageModelId): ImageModelId {
  return model === HIGGSFIELD_SEEDREAM_MODEL ? OPENROUTER_SEEDREAM_MODEL : model;
}

export function videoModelChoices(): ModelChoice<VideoModelId>[] {
  return VIDEO_MODELS.map((model) => ({
    id: model.id,
    label: `Higgsfield · ${model.name}`,
  }));
}
