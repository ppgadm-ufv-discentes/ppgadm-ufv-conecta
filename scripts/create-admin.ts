/**
 * Cria (ou redefine a senha de) uma conta administrativa.
 *
 *   npm run admin:create -- --email pessoa@ufv.br --name "Nome" [--role admin]
 *
 * A senha é gerada aleatoriamente e exibida UMA vez no terminal; a troca é exigida no primeiro acesso.
 * Para definir a senha você mesmo, use a variável de ambiente ADMIN_PASSWORD.
 */
import "./_env";
import crypto from "node:crypto";
import { closeDatabase, db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { ROLES } from "@/lib/catalog";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim() || email;
  const role = arg("role") ?? "admin";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Informe --email válido");
  if (!ROLES[role]) throw new Error(`Perfil inválido. Use: ${Object.keys(ROLES).join(", ")}`);
  const provided = process.env.ADMIN_PASSWORD;
  const password = provided || crypto.randomBytes(12).toString("base64url");
  const problem = validatePasswordStrength(password);
  if (problem) throw new Error(problem);
  const passwordHash = await hashPassword(password);
  await db
    .insert(users)
    .values({ email, name: name!, role, passwordHash, mustChangePassword: !provided })
    .onConflictDoUpdate({ target: users.email, set: { passwordHash, role, active: true, mustChangePassword: !provided, updatedAt: new Date() } });
  console.log(`Conta ${email} (${ROLES[role]}) pronta.`);
  if (!provided) console.log(`Senha provisória (anote agora; será pedida a troca no primeiro acesso): ${password}`);
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
