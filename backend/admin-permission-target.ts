export type AdminPermissionRpcTarget = {
  schema: "public" | "admin";
  functionName: string;
};

/** Keep Production on its narrow public wrapper; Preview keeps its isolated admin schema RPC. */
export function adminPermissionRpcTarget(production: boolean): AdminPermissionRpcTarget {
  return production
    ? { schema: "public", functionName: "production_admin_has_permission" }
    : { schema: "admin", functionName: "has_permission" };
}
