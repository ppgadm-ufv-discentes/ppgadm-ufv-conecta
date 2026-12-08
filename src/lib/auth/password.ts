/** Funções de senha sem dependência do Next.js (usadas também pelos scripts de linha de comando). */
import bcrypt from "bcryptjs";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 10) return "A senha deve ter pelo menos 10 caracteres.";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return "A senha deve combinar letras e números.";
  return null;
}
