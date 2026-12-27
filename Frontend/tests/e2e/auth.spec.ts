import { expect, test, type Page } from "@playwright/test";

async function expectNoConsoleErrorsOn(page: Page, path: string) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.goto(path);

  await expect(
    page.locator(
      "[data-nextjs-dialog], .vite-error-overlay, #webpack-dev-server-client-overlay",
    ),
  ).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
}

test("login page renders in Persian by default", async ({ page }) => {
  await page.goto("/login");

  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
  await expect(page.getByLabel("ایمیل")).toBeVisible();
  await expect(page.getByLabel("رمز عبور")).toBeVisible();
});

test("register page renders", async ({ page }) => {
  await page.goto("/register");

  await expect(
    page.getByRole("heading", { name: "ایجاد حساب" }),
  ).toBeVisible();
  await expect(page.getByLabel("ایمیل")).toBeVisible();
  await expect(page.getByLabel("رمز عبور")).toBeVisible();
});

test("home redirects unauthenticated users to login", async ({ page }) => {
  await page.goto("/home");

  await expect(page).toHaveURL(/\/login\?next=%2Fhome$/);
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("admin login page renders with Google sign-in", async ({ page }) => {
  await page.goto("/admin/login");

  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
  await expect(page.getByLabel("ایمیل")).toBeVisible();
  await expect(page.getByLabel("رمز عبور")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /ادامه با گوگل/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /create an account/i })).toHaveCount(0);
});

test("admin redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin");

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin access keys redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/access-keys");

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin entitlements redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/entitlements");

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("create brand redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/create-brand");

  await expect(page).toHaveURL(/\/login\?next=%2Fcreate-brand$/);
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("questionnaire redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/integrated-brand-brain/roadmap/questionnaire");

  await expect(page).toHaveURL(
    /\/login\?next=%2Fintegrated-brand-brain%2Froadmap%2Fquestionnaire$/,
  );
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("change requests redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/change-requests");

  await expect(page).toHaveURL(
    /\/login\?next=%2Fchange-requests$/,
  );
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("invitations redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/invitations");

  await expect(page).toHaveURL(/\/login\?next=%2Finvitations$/);
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("documents redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/documents");

  await expect(page).toHaveURL(/\/login\?next=%2Fdocuments$/);
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("modules redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/modules");

  await expect(page).toHaveURL(/\/login\?next=%2Fmodules$/);
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("module detail redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/modules/module-1");

  await expect(page).toHaveURL(
    /\/login\?next=%2Fmodules%2Fmodule-1$/,
  );
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("agent detail redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/agents/story-teller");

  await expect(page).toHaveURL(
    /\/login\?next=%2Fagents%2Fstory-teller$/,
  );
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("brain redirects unauthenticated users to login", async ({
  page,
}) => {
  await page.goto("/integrated-brand-brain");

  await expect(page).toHaveURL(/\/login\?next=%2Fintegrated-brand-brain$/);
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("admin change requests redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/change-requests");

  await expect(page).toHaveURL(
    /\/admin\/login$/,
  );
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin modules redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/modules");

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin module detail redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/modules/module-1");

  await expect(page).toHaveURL(
    /\/admin\/login$/,
  );
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin RAG approval redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/rag");

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin audit logs redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/audit");

  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("admin intake builder redirects unauthenticated users to admin login", async ({
  page,
}) => {
  await page.goto("/admin/questionnaire-builder");

  await expect(page).toHaveURL(
    /\/admin\/login$/,
  );
  await expect(
    page.getByRole("heading", { name: "ورود مدیر" }),
  ).toBeVisible();
});

test("login page shows Google sign-in option", async ({ page }) => {
  await page.goto("/login");

  await expect(
    page.getByRole("button", { name: /ادامه با گوگل/ }),
  ).toBeVisible();
});

test("register page shows Google sign-in option", async ({ page }) => {
  await page.goto("/register");

  await expect(
    page.getByRole("button", { name: /ادامه با گوگل/ }),
  ).toBeVisible();
});

test("public invitation accept prompt renders when logged out", async ({
  page,
}) => {
  await page.goto("/invite/accept?key=bext_example");

  await expect(page.getByText("پذیرش دعوت")).toBeVisible();
  await expect(page.getByRole("link", { name: "ورود" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ایجاد حساب" })).toBeVisible();
});

test("public auth and invitation pages do not emit browser errors", async ({
  page,
}) => {
  await expectNoConsoleErrorsOn(page, "/login");
  await expectNoConsoleErrorsOn(page, "/register");
  await expectNoConsoleErrorsOn(page, "/admin/login");
  await expectNoConsoleErrorsOn(page, "/invite/accept?key=bext_example");
});
