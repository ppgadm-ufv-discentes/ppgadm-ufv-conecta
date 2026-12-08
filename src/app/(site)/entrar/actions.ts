"use server";

import { redirect } from "next/navigation";
import { login } from "@/lib/auth/session";
import { getCurrentUser } from "@/lib/auth/session";

export type LoginState = { error: string | null };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Informe e-mail e senha." };
  const res = await login(email, password);
  if (!res.ok) return { error: res.error };
  const user = await getCurrentUser();
  const next = String(form.get("next") ?? "");
  if (user?.mustChangePassword) redirect("/admin/conta?trocar=1");
  redirect(next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin");
}
