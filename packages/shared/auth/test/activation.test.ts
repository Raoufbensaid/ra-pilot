import { describe, expect, it } from "vitest";
import { activateApp, lastAuthAt } from "../src/activation";

function fakeClient(error: unknown = null) {
  const calls: { schema: string; fn: string; args: unknown }[] = [];
  return {
    calls,
    schema(schema: string) {
      return {
        rpc: async (fn: string, args: unknown) => {
          calls.push({ schema, fn, args });
          return { error };
        },
      };
    },
  };
}

/** Jeton JWT factice (seule la charge utile compte ici). */
function token(payload: object): string {
  const b64 = (o: object) =>
    btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${b64({ alg: "HS256" })}.${b64(payload)}.signature`;
}

describe("activateApp", () => {
  it("appelle pilot.activate_app avec l'identifiant de l'app", async () => {
    const client = fakeClient();
    await expect(activateApp(client, "budget")).resolves.toBe("ok");
    expect(client.calls).toEqual([
      { schema: "pilot", fn: "activate_app", args: { p_app: "budget" } },
    ]);
  });

  it("signale qu'une authentification récente est demandée", async () => {
    const client = fakeClient({ message: "reauth_required", code: "P0001" });
    await expect(activateApp(client, "crm")).resolves.toBe("reauth");
  });

  it("renvoie « error » sans lever d'erreur pour un autre refus", async () => {
    const client = fakeClient({ message: "unknown_app" });
    await expect(activateApp(client, "budget")).resolves.toBe("error");
  });

  it("renvoie « error » si l'appel lui-même échoue (réseau)", async () => {
    const client = {
      schema: () => ({
        rpc: async () => {
          throw new Error("fetch failed");
        },
      }),
    };
    await expect(activateApp(client, "budget")).resolves.toBe("error");
  });
});

describe("lastAuthAt", () => {
  it("donne l'heure de la dernière authentification du jeton", () => {
    const jwt = token({
      amr: [
        { method: "password", timestamp: 1_700_000_000 },
        { method: "otp", timestamp: 1_700_000_500 },
      ],
    });
    expect(lastAuthAt(jwt)).toBe(1_700_000_500);
  });

  it("renvoie null sans « amr » ou pour un jeton illisible", () => {
    expect(lastAuthAt(token({ sub: "x" }))).toBeNull();
    expect(lastAuthAt("pas-un-jeton")).toBeNull();
    expect(lastAuthAt(undefined)).toBeNull();
  });
});
