export type UserRole = "vista" | "operacao" | "lideranca";

export type UserProfile = {
  role: UserRole;
  name: string;
};

export const DEFAULT_USER_PROFILE: UserProfile = {
  role: "operacao",
  name: "Operacao OD",
};

export function canMoveKanban(role: UserRole) {
  return role === "operacao";
}

export function canEditDueDate(role: UserRole) {
  return role === "operacao";
}

export function canManageBlock(role: UserRole) {
  return role === "operacao";
}

export function canManageCriticalitySettings(role: UserRole) {
  return role === "operacao" || role === "lideranca";
}

export function profileLabel(role: UserRole) {
  if (role === "vista") return "Time VISTA";
  if (role === "lideranca") return "Lideranca";
  return "Operacao / OD";
}
