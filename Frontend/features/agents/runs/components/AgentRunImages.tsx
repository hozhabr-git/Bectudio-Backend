import { SizedImage } from "@/features/agents/runs/components/SizedImage";
import { createAgentImageSignedUrls } from "@/features/agents/runs/image-storage";

export async function AgentRunImages({
  imagePaths,
}: {
  imagePaths: string[];
}) {
  if (imagePaths.length === 0) return null;
  const urls = await createAgentImageSignedUrls(imagePaths);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {urls.map((url, i) => (
        <div
          className="overflow-hidden rounded-[14px] border"
          key={imagePaths[i]}
          style={{ borderColor: "var(--bv-line)" }}
        >
          <SizedImage
            alt={`Generated image ${i + 1}`}
            className="h-auto w-full"
            src={url}
          />
        </div>
      ))}
    </div>
  );
}
