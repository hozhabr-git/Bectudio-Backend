import type { Metadata } from "next";

import { PaginationControls } from "@/components/PaginationControls";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requirePlatformOwner } from "@/features/auth/queries";
import { AddBrandMemberForm } from "@/features/admin/brands/components/AddBrandMemberForm";
import { BrandCard } from "@/features/admin/brands/components/BrandCard";
import { CreateBrandForm } from "@/features/admin/brands/components/CreateBrandForm";
import { getAdminBrandsWithMembers } from "@/features/admin/brands/queries";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { ensureDevelopmentUserBrand } from "@/features/development/brand";
import { paginationInputFromSearchParams } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Brands & Members",
};

export const dynamic = "force-dynamic";

export default async function AdminBrandsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, profile } = await requirePlatformOwner("/admin/brands");
  await ensureDevelopmentUserBrand(profile.id).catch(() => null);

  const { brands, brains, pagination } = await getAdminBrandsWithMembers(
    paginationInputFromSearchParams((await searchParams) ?? {}),
  );
  const email = user.email ?? profile.email;
  const assignmentBrains = [...brains].sort((left, right) => {
    if (isDevelopmentUserBrand(left.name)) return -1;
    if (isDevelopmentUserBrand(right.name)) return 1;
    return left.name.localeCompare(right.name);
  });

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            Platform owner
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            Brands &amp; Members
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create brands, add members with an email, password, and display
            name, then promote, demote, or remove them. Signed in as {email}.
          </p>
        </div>

        <CreateBrandForm />

        <Card className="my-6">
          <CardHeader>
            <CardTitle>Add member</CardTitle>
            <CardDescription>
              Create an account and assign it to a brand, or to development-user.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AddBrandMemberForm
              brains={assignmentBrains}
              defaultBrainId={assignmentBrains[0]?.id ?? ""}
            />
          </CardContent>
        </Card>

        {brands.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            No brands yet. Create the first one above.
          </p>
        ) : (
          <div className="space-y-4">
            {brands.map((brand) => (
              <BrandCard brains={assignmentBrains} brand={brand} key={brand.id} />
            ))}
          </div>
        )}

        <PaginationControls basePath="/admin/brands" pagination={pagination} />
      </section>
    </main>
  );
}
