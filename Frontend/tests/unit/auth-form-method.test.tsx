import { render } from "@testing-library/react";
import { describe,it,expect,vi } from "vitest";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { AdminLoginForm } from "@/features/auth/components/AdminLoginForm";
import { RegisterForm } from "@/features/auth/components/RegisterForm";
vi.mock("@/lib/i18n/locale-provider",()=>({useI18n:()=>({t:(key:string)=>key,locale:"en"})}));
vi.mock("@/features/auth/components/GoogleSignInButton",()=>({GoogleSignInButton:()=>null}));
describe("Credential forms before hydration",()=>{
 it.each([LoginForm,AdminLoginForm,RegisterForm])("uses native POST so credentials cannot fall back to a URL query",Component=>{
  const {container}=render(<Component nextPath="/home"/>);
  const form=container.querySelector("form")!;
  expect(form.method).toBe("post");
  expect(form.querySelector('input[type="password"]')).not.toBeNull();
 });
});
