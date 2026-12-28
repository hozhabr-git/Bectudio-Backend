import Link from "next/link";
import { NotebookPenIcon } from "lucide-react";
import { ROUTES } from "@/lib/routes";

export function BrandOwnerNoteLink() {
  return (
    <Link
      href={ROUTES.brandOwnerNote}
      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-muted"
    >
      <NotebookPenIcon className="size-4" aria-hidden="true" />
      ملاحظات صاحب برند در فرآیند
    </Link>
  );
}
