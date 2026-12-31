import { getIdentity, requireIdentity, requireTeamRole, type IdentityRequest } from "../../cursor/identity";

export async function requireLearner(request: Request) {
  return requireIdentity(request);
}

export async function optionalLearner(request: IdentityRequest) {
  return getIdentity(request);
}

export async function requireContentAdmin(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.appVisibility === "team") {
    const admin = requireTeamRole(identity, ["admin"]);
    if (admin instanceof Response) return admin;
  }
  return identity;
}

export function learnerLabel(identity: { kind: string; name: string }): string {
  if (identity.kind === "key") return identity.name || "Dienstkonto";
  return identity.name || "Lernende Person";
}
